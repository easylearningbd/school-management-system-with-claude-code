// List, create, update and delete for every name + status table (Class,
// Section, Shift, …), so each table's server actions are one line each.
// These helpers do not check the role: every server action and page that
// calls them runs requireRole() first (CLAUDE.md §6).
import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { fieldErrorsOf, type ActionResult } from "@/lib/action-result";
import { logActionError } from "@/lib/errors";
import {
  findDuplicateName,
  nameStatusMessages,
  nameStatusSchema,
  recordIdSchema,
  recordIdsSchema,
  type NameStatusMessages,
  type NameStatusNouns,
  type NameStatusRow,
  type NameStatusValues,
} from "@/lib/name-status";
import {
  pageCount,
  pageHref,
  parsePageRequest,
  toSearchParams,
  type ListPage,
  type SearchParams,
} from "@/lib/pagination";

const ROW = { id: true, name: true, status: true } as const;
const ID = { id: true } as const;

/**
 * The Prisma calls a name + status table needs. prisma.schoolClass,
 * prisma.section and prisma.shift fit it as they are.
 */
export type NameStatusTable = {
  count(): PromiseLike<number>;
  findMany(args: {
    where?: { name: string };
    select: typeof ROW;
    orderBy?: { id: "asc" };
    skip?: number;
    take?: number;
  }): PromiseLike<NameStatusRow[]>;
  create(args: {
    data: NameStatusValues;
    select: typeof ID;
  }): PromiseLike<{ id: number }>;
  update(args: {
    where: { id: number };
    data: NameStatusValues;
    select: typeof ID;
  }): PromiseLike<{ id: number }>;
  deleteMany(args: {
    where: { id: number | { in: number[] } };
  }): PromiseLike<{ count: number }>;
};

export type NameStatusResource = {
  table: NameStatusTable;
  nouns: NameStatusNouns;
  /** The list page, refreshed after every change. */
  path: string;
};

export type NameStatusList = ListPage<NameStatusRow>;

/** One page of rows, oldest first (by id), as ?page= and ?perPage= ask. */
export async function listNameStatus(
  { table, path }: NameStatusResource,
  searchParams: SearchParams,
): Promise<NameStatusList> {
  const request = parsePageRequest(searchParams);
  const total = await table.count();
  const pages = pageCount(total, request.perPage);
  // Past the end (the last row of the last page was deleted, or an old link):
  // show the last page, with the URL saying so.
  if (request.page > pages) {
    redirect(
      pageHref(path, toSearchParams(searchParams), { ...request, page: pages }),
    );
  }
  const rows = await table.findMany({
    select: ROW,
    orderBy: { id: "asc" },
    skip: (request.page - 1) * request.perPage,
    take: request.perPage,
  });
  return { rows, total, ...request, pageCount: pages };
}

export async function createNameStatus(
  { table, nouns, path }: NameStatusResource,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  const m = nameStatusMessages(nouns);
  const parsed = nameStatusSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);

  let id: number;
  try {
    if (await nameTaken(table, parsed.data.name)) return duplicate(m);
    ({ id } = await table.create({ data: parsed.data, select: ID }));
  } catch (error) {
    if (prismaCode(error) === "P2002") return duplicate(m);
    logActionError(`create ${nouns.singular}`, error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(path);
  return { ok: true, data: { id } };
}

export async function updateNameStatus(
  { table, nouns, path }: NameStatusResource,
  id: unknown,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  const m = nameStatusMessages(nouns);
  const recordId = recordIdSchema.safeParse(id);
  if (!recordId.success) return { ok: false, error: m.saveFailed };
  const parsed = nameStatusSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);

  try {
    if (await nameTaken(table, parsed.data.name, recordId.data)) {
      return duplicate(m);
    }
    await table.update({
      where: { id: recordId.data },
      data: parsed.data,
      select: ID,
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return duplicate(m);
    if (code === "P2025") {
      // Deleted meanwhile: refresh the list so the row disappears.
      revalidatePath(path);
      return { ok: false, error: m.notFound, code: "NOT_FOUND" };
    }
    logActionError(`update ${nouns.singular}`, error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(path);
  return { ok: true, data: { id: recordId.data } };
}

// Nothing references these tables yet, so delete is a real delete. Tables
// that point here later (class setup, enrollment, routines) must use
// onDelete: Restrict, so deleting a record in use fails (Prisma P2003) instead
// of losing data. BR-G3 then wants a message that says what uses it ("This
// class has 32 enrolled students"): check for that here before deleting.

export async function deleteNameStatus(
  { table, nouns, path }: NameStatusResource,
  id: unknown,
): Promise<ActionResult> {
  const m = nameStatusMessages(nouns);
  const recordId = recordIdSchema.safeParse(id);
  if (!recordId.success) return { ok: false, error: m.deleteFailed };

  let count: number;
  try {
    ({ count } = await table.deleteMany({ where: { id: recordId.data } }));
  } catch (error) {
    logActionError(`delete ${nouns.singular}`, error);
    return { ok: false, error: m.deleteFailed };
  }
  revalidatePath(path);
  if (count === 0) return { ok: false, error: m.notFound, code: "NOT_FOUND" };
  return { ok: true };
}

/** Deletes the ticked rows in one statement: all of them or, on error, none. */
export async function deleteManyNameStatus(
  { table, nouns, path }: NameStatusResource,
  ids: unknown,
): Promise<ActionResult<{ count: number }>> {
  const m = nameStatusMessages(nouns);
  const recordIds = recordIdsSchema.safeParse(ids);
  if (!recordIds.success) return { ok: false, error: m.deleteManyFailed };

  let count: number;
  try {
    ({ count } = await table.deleteMany({
      where: { id: { in: recordIds.data } },
    }));
  } catch (error) {
    logActionError(`delete ${nouns.plural}`, error);
    return { ok: false, error: m.deleteManyFailed };
  }
  revalidatePath(path);
  if (count === 0) {
    const error = recordIds.data.length === 1 ? m.notFound : m.notFoundMany;
    return { ok: false, error, code: "NOT_FOUND" };
  }
  // Fewer than asked: some were deleted meanwhile. The rest are gone now.
  return { ok: true, data: { count } };
}

/**
 * Whether another record already has `name`. The column's collation ignores
 * case, so the query finds "ONE" for "one"; findDuplicateName then leaves out
 * the record being saved. The unique index still has the last word (P2002),
 * for two admins saving the same name at once.
 */
async function nameTaken(
  table: NameStatusTable,
  name: string,
  exceptId?: number,
): Promise<boolean> {
  const candidates = await table.findMany({ where: { name }, select: ROW });
  return findDuplicateName(name, candidates, exceptId) !== undefined;
}

function invalid(
  m: NameStatusMessages,
  error: Parameters<typeof fieldErrorsOf>[0],
): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors: fieldErrorsOf(error) };
}

function duplicate(m: NameStatusMessages): ActionResult<never> {
  return {
    ok: false,
    error: m.checkFields,
    fieldErrors: { name: m.duplicate },
  };
}

function prismaCode(error: unknown): string | undefined {
  return error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code
    : undefined;
}
