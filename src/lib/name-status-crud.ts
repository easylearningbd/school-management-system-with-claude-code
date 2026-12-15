// List, create, update and delete for every name + status table (Class,
// Section, Shift, …), so each table's server actions are one line each.
// These helpers do not check the role: every server action and page that
// calls them runs requireRole() first (CLAUDE.md §6).
import "server-only";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import {
  deleteRecord,
  deleteRecords,
  fieldRefused,
  gone,
  invalid,
  listPage,
  prismaCode,
  type InUseChecks,
} from "@/lib/crud";
import { logActionError } from "@/lib/errors";
import {
  findDuplicateName,
  nameStatusMessages,
  nameStatusSchema,
  type NameStatusMessages,
  type NameStatusRow,
  type NameStatusValues,
} from "@/lib/name-status";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { recordIdSchema, type RecordNouns } from "@/lib/record";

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
    where: { id: { in: number[] } };
  }): PromiseLike<{ count: number }>;
};

export type NameStatusResource = {
  table: NameStatusTable;
  nouns: RecordNouns;
  /** The list page, refreshed after every change. */
  path: string;
  /**
   * Records that use these (BR-G3): a class with students, or in Class
   * Setup, can't be deleted. Several checks give their messages in order.
   */
  inUse?: InUseChecks;
};

export type NameStatusList = ListPage<NameStatusRow>;

/** One page of rows, oldest first (by id), as ?page= and ?perPage= ask. */
export function listNameStatus(
  { table, path }: NameStatusResource,
  searchParams: SearchParams,
): Promise<NameStatusList> {
  return listPage(
    path,
    searchParams,
    () => table.count(),
    ({ skip, take }) =>
      table.findMany({ select: ROW, orderBy: { id: "asc" }, skip, take }),
  );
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
    // Deleted meanwhile: refresh the list so the row disappears.
    if (code === "P2025") return gone(m, path);
    logActionError(`update ${nouns.singular}`, error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(path);
  return { ok: true, data: { id: recordId.data } };
}

// Delete is a real delete. Tables that point here (class_setup, and later
// enrollment, routines…) use onDelete: Restrict, and the resource's inUse
// check says what uses a record before the database has to refuse (BR-G3).

export function deleteNameStatus(
  resource: NameStatusResource,
  id: unknown,
): Promise<ActionResult> {
  return deleteRecord(deleteTarget(resource), id);
}

/** Deletes the ticked rows in one statement: all of them or, on error, none. */
export function deleteManyNameStatus(
  resource: NameStatusResource,
  ids: unknown,
): Promise<ActionResult<{ count: number }>> {
  return deleteRecords(deleteTarget(resource), ids);
}

function deleteTarget({ table, nouns, path, inUse }: NameStatusResource) {
  return {
    nouns,
    messages: nameStatusMessages(nouns),
    path,
    inUse,
    remove: (ids: number[]) => table.deleteMany({ where: { id: { in: ids } } }),
  };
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

function duplicate(m: NameStatusMessages): ActionResult<never> {
  return fieldRefused(m, "name", m.duplicate);
}
