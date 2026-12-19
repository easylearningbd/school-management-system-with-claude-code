"use server";

// A-40 Leave Type: admin only (PRD §2.2). Each action checks the role first,
// validates with the form's schema, then applies what the schema can't: the
// name is unique ignoring case (BR-G1); the check says so first and the
// unique index (P2002) has the last word. New types are for students
// (OQ-22: the form has no Role); an edit keeps the saved role.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import {
  deleteRecord,
  fieldRefused,
  gone,
  invalid,
  prismaCode,
  type InUse,
} from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { findDuplicateName, nameStatusMessages } from "@/lib/name-status";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { LEAVE_PATH, LEAVE_TYPE_NOUNS } from "../entities";
import { LEAVE_TYPE_MESSAGES } from "./rules";
import { leaveTypeSchema } from "./schemas";

const m = nameStatusMessages(LEAVE_TYPE_NOUNS);
const PATH = LEAVE_PATH.admin.types;

type Saved = ActionResult<{ id: number }>;

export async function createLeaveType(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = leaveTypeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let id: number;
  try {
    if (await nameTaken(values.name)) return duplicateName();
    ({ id } = await prisma.leaveType.create({
      data: { ...values, role: "STUDENT" },
      select: { id: true },
    }));
  } catch (error) {
    if (prismaCode(error) === "P2002") return duplicateName();
    logActionError("create leave type", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidateLeaveTypes();
  return { ok: true, data: { id } };
}

export async function updateLeaveType(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const typeId = recordIdSchema.safeParse(id);
  if (!typeId.success) return { ok: false, error: m.saveFailed };
  const parsed = leaveTypeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await nameTaken(values.name, typeId.data)) return duplicateName();
    await prisma.leaveType.update({
      where: { id: typeId.data },
      data: values,
      select: { id: true },
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return duplicateName();
    // Deleted meanwhile: refresh the list so the row disappears.
    if (code === "P2025") return gone(m, PATH);
    logActionError("update leave type", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidateLeaveTypes();
  return { ok: true, data: { id: typeId.data } };
}

// BR-G3: a leave type that leave requests use can't be deleted. This check
// says why first; the foreign key (leave_request.leave_type_id, onDelete:
// Restrict) refuses it too, and deleteRecord then gives the same message.
const LEAVE_TYPE_IN_USE: InUse = {
  find: async (ids) => {
    const used = await prisma.leaveRequest.findMany({
      where: { leaveTypeId: { in: ids } },
      select: { leaveTypeId: true },
      distinct: ["leaveTypeId"],
    });
    return used.map((row) => row.leaveTypeId);
  },
  one: LEAVE_TYPE_MESSAGES.inUse,
  many: LEAVE_TYPE_MESSAGES.inUse,
};

/** A real delete, once no leave request uses the type. */
export async function deleteLeaveType(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const result = await deleteRecord(
    {
      nouns: LEAVE_TYPE_NOUNS,
      messages: m,
      path: PATH,
      inUse: LEAVE_TYPE_IN_USE,
      remove: (ids) =>
        prisma.leaveType.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
  // The request forms list the types too.
  if (result.ok) revalidateRequestForms();
  return result;
}

/**
 * Whether another leave type has the name (the column's collation ignores
 * case; the edited type's own name doesn't count).
 */
async function nameTaken(name: string, exceptId?: number): Promise<boolean> {
  const sameName = await prisma.leaveType.findMany({
    where: { name },
    select: { id: true, name: true },
  });
  return findDuplicateName(name, sameName, exceptId) !== undefined;
}

function duplicateName(): ActionResult<never> {
  return fieldRefused(m, "name", m.duplicate);
}

function revalidateLeaveTypes(): void {
  revalidatePath(PATH);
  revalidateRequestForms();
}

/** A type's name or status shows in the request lists and forms. */
function revalidateRequestForms(): void {
  revalidatePath(LEAVE_PATH.admin.requests, "layout");
  revalidatePath(LEAVE_PATH.student.list, "layout");
}
