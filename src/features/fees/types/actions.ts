"use server";

// A-44 Fees Type: admin only (PRD §2.2). Each action checks the role first,
// validates with the form's schema, then applies what the schema can't: the
// name (BR-G1) and the code, when given, are each unique ignoring case. The
// checks say so first, for both fields at once; the unique indexes (P2002)
// have the last word.
import { revalidatePath } from "next/cache";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import {
  deleteRecord,
  fieldRefused,
  gone,
  invalid,
  prismaCode,
  uniqueIndexOf,
  type InUse,
} from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { findDuplicateName, nameStatusMessages } from "@/lib/name-status";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { FEES_PATH, FEES_TYPE_NOUNS } from "../entities";
import { feesTypesWithMasters } from "../masters/in-use";
import { FEES_TYPE_MESSAGES } from "./rules";
import { feesTypeSchema, type FeesTypeValues } from "./schemas";

const m = nameStatusMessages(FEES_TYPE_NOUNS);
const PATH = FEES_PATH.types;

type Saved = ActionResult<{ id: number }>;

export async function createFeesType(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = feesTypeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let id: number;
  try {
    const taken = await duplicates(values);
    if (taken) return refused(taken);
    ({ id } = await prisma.feesType.create({
      data: values,
      select: { id: true },
    }));
  } catch (error) {
    if (prismaCode(error) === "P2002") return refusedByIndex(error);
    logActionError("create fees type", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id } };
}

export async function updateFeesType(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const typeId = recordIdSchema.safeParse(id);
  if (!typeId.success) return { ok: false, error: m.saveFailed };
  const parsed = feesTypeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const taken = await duplicates(values, typeId.data);
    if (taken) return refused(taken);
    await prisma.feesType.update({
      where: { id: typeId.data },
      data: values,
      select: { id: true },
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return refusedByIndex(error);
    // Deleted meanwhile: refresh the list so the row disappears.
    if (code === "P2025") return gone(m, PATH);
    logActionError("update fees type", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id: typeId.data } };
}

// BR-G3: a fees type that a fees master (any session) uses can't be
// deleted. This check says why first; the foreign key
// (fees_master.fees_type_id, onDelete: Restrict) refuses it too, and
// deleteRecord then gives the same message.
const FEES_TYPE_IN_USE: readonly InUse[] = [
  {
    find: feesTypesWithMasters,
    one: FEES_TYPE_MESSAGES.inUse,
    many: FEES_TYPE_MESSAGES.inUse,
  },
];

/** A real delete, once nothing uses the type. */
export async function deleteFeesType(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: FEES_TYPE_NOUNS,
      messages: m,
      path: PATH,
      inUse: FEES_TYPE_IN_USE,
      remove: (ids) =>
        prisma.feesType.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/**
 * The name and the code another fees type already has, as field messages,
 * or null. The columns' collation ignores case (the code is saved in upper
 * case anyway); the edited type's own name and code don't count.
 */
async function duplicates(
  values: FeesTypeValues,
  exceptId?: number,
): Promise<FieldErrors | null> {
  const [sameName, sameCode] = await Promise.all([
    prisma.feesType.findMany({
      where: { name: values.name },
      select: { id: true, name: true },
    }),
    values.code === null
      ? Promise.resolve([])
      : prisma.feesType.findMany({
          where: { code: values.code },
          select: { id: true },
        }),
  ]);
  const errors: FieldErrors = {};
  if (findDuplicateName(values.name, sameName, exceptId)) {
    errors.name = m.duplicate;
  }
  if (sameCode.some((type) => type.id !== exceptId)) {
    errors.code = FEES_TYPE_MESSAGES.duplicateCode;
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

function refused(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/** A save another one beat to the name or the code: the index names which. */
function refusedByIndex(error: unknown): ActionResult<never> {
  return uniqueIndexOf(error) === "fees_type_code_key"
    ? fieldRefused(m, "code", FEES_TYPE_MESSAGES.duplicateCode)
    : fieldRefused(m, "name", m.duplicate);
}
