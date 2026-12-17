// Server-side pieces every record module's actions and queries share: one
// page of rows, the usual failure results, and a delete that says what went
// wrong. They do not check the role: every caller runs requireRole() first
// (CLAUDE.md §6).
import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type * as z from "zod";
import { Prisma } from "@/generated/prisma/client";
import { fieldErrorsOf, type ActionResult } from "@/lib/action-result";
import { logActionError } from "@/lib/errors";
import {
  pageCount,
  pageHref,
  parsePageRequest,
  toSearchParams,
  type ListPage,
  type SearchParams,
} from "@/lib/pagination";
import {
  recordIdSchema,
  recordIdsSchema,
  type RecordMessages,
  type RecordNouns,
} from "@/lib/record";

/** The Prisma error code (P2002 unique, P2003 foreign key, P2025 missing). */
export function prismaCode(error: unknown): string | undefined {
  return error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code
    : undefined;
}

/** `value[path[0]][path[1]]…`, or undefined where a step is missing. */
function dig(value: unknown, path: readonly string[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null || !(key in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * The unique index a P2002 names, or null. With the MariaDB driver adapter
 * Prisma gives it as meta.driverAdapterError.cause.constraint.index (seen
 * with Prisma 7.10.1); meta.target is read too, as other setups give it.
 */
export function uniqueIndexOf(error: unknown): string | null {
  if (prismaCode(error) !== "P2002") return null;
  const meta: unknown = (error as { meta?: unknown }).meta;
  const index = dig(meta, [
    "driverAdapterError",
    "cause",
    "constraint",
    "index",
  ]);
  if (typeof index === "string") return index;
  const target = dig(meta, ["target"]);
  return typeof target === "string" ? target : null;
}

/**
 * One page of rows, as ?page= and ?perPage= ask. A page past the end (the
 * last row of the last page was deleted, or an old link) redirects to the
 * last page, so the URL says which page is shown.
 */
export async function listPage<Row>(
  path: string,
  searchParams: SearchParams,
  count: () => PromiseLike<number>,
  rows: (range: { skip: number; take: number }) => PromiseLike<Row[]>,
): Promise<ListPage<Row>> {
  const request = parsePageRequest(searchParams);
  const total = await count();
  const pages = pageCount(total, request.perPage);
  if (request.page > pages) {
    redirect(
      pageHref(path, toSearchParams(searchParams), { ...request, page: pages }),
    );
  }
  const found = await rows({
    skip: (request.page - 1) * request.perPage,
    take: request.perPage,
  });
  return { rows: found, total, ...request, pageCount: pages };
}

/** The form's input failed the schema: each field gets its message. */
export function invalid(
  m: RecordMessages,
  error: z.ZodError,
): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors: fieldErrorsOf(error) };
}

/** One field is refused by a rule the schema can't check (a duplicate…). */
export function fieldRefused(
  m: RecordMessages,
  field: string,
  message: string,
): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors: { [field]: message } };
}

/** The record was deleted meanwhile (another tab, another admin). */
export function gone(m: RecordMessages, path: string): ActionResult<never> {
  revalidatePath(path);
  return { ok: false, error: m.notFound, code: "NOT_FOUND" };
}

/**
 * What blocks a delete (BR-G3): other records that use this one. `find`
 * returns the ids that are in use; the message says what uses them.
 */
export type InUse = {
  find: (ids: number[]) => PromiseLike<number[]>;
  one: string;
  many: string;
};

/**
 * One check, or several in the order their messages should be given (a
 * class with students says so before it says it is in Class Setup).
 */
export type InUseChecks = InUse | readonly InUse[];

type DeleteTarget = {
  nouns: RecordNouns;
  messages: RecordMessages;
  /** The list page, refreshed after the delete. */
  path: string;
  /** Deletes the given rows and says how many there were. */
  remove: (ids: number[]) => PromiseLike<{ count: number }>;
  inUse?: InUseChecks;
};

function checksOf(inUse: InUseChecks | undefined): readonly InUse[] {
  if (inUse === undefined) return [];
  // An array has find() too: only a single check has a message.
  return "one" in inUse ? [inUse] : inUse;
}

/** The first check that finds any of the ids in use, or null. */
async function firstInUse(
  checks: readonly InUse[],
  ids: number[],
): Promise<InUse | null> {
  for (const check of checks) {
    if ((await check.find(ids)).length > 0) return check;
  }
  return null;
}

/**
 * The foreign key refused the delete (P2003): something started using the
 * record after the checks ran. Check again to say what; the first check's
 * message if none finds it (a user the checks don't know yet).
 */
async function refusedInUse(
  checks: readonly InUse[],
  ids: number[],
): Promise<InUse | null> {
  const first = checks[0];
  if (!first) return null;
  try {
    return (await firstInUse(checks, ids)) ?? first;
  } catch {
    return first;
  }
}

/**
 * Deletes one record. Gone already → NOT_FOUND. In use → refused with the
 * message that says why; the foreign key (onDelete: Restrict, P2003) refuses
 * it too if a row starts using it between the check and the delete.
 */
export async function deleteRecord(
  { nouns, messages: m, path, remove, inUse }: DeleteTarget,
  id: unknown,
): Promise<ActionResult> {
  const recordId = recordIdSchema.safeParse(id);
  if (!recordId.success) return { ok: false, error: m.deleteFailed };

  const checks = checksOf(inUse);
  let count: number;
  try {
    const used = await firstInUse(checks, [recordId.data]);
    if (used) return { ok: false, error: used.one, code: "IN_USE" };
    ({ count } = await remove([recordId.data]));
  } catch (error) {
    if (prismaCode(error) === "P2003") {
      const used = await refusedInUse(checks, [recordId.data]);
      if (used) return { ok: false, error: used.one, code: "IN_USE" };
    }
    logActionError(`delete ${nouns.singular}`, error);
    return { ok: false, error: m.deleteFailed };
  }
  if (count === 0) return gone(m, path);
  revalidatePath(path);
  return { ok: true };
}

/**
 * Deletes the ticked rows in one statement: all of them or none. If any is
 * in use, none is deleted and the message says so.
 */
export async function deleteRecords(
  { nouns, messages: m, path, remove, inUse }: DeleteTarget,
  ids: unknown,
): Promise<ActionResult<{ count: number }>> {
  const recordIds = recordIdsSchema.safeParse(ids);
  if (!recordIds.success) return { ok: false, error: m.deleteManyFailed };

  const checks = checksOf(inUse);
  let count: number;
  try {
    const used = await firstInUse(checks, recordIds.data);
    if (used) return { ok: false, error: used.many, code: "IN_USE" };
    ({ count } = await remove(recordIds.data));
  } catch (error) {
    if (prismaCode(error) === "P2003") {
      const used = await refusedInUse(checks, recordIds.data);
      if (used) return { ok: false, error: used.many, code: "IN_USE" };
    }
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
