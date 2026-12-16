"use server";

// A-49 Department: admin only (PRD §2.2). Each action checks the role first,
// validates with the form's schema, then applies the rules the schema
// can't: the name is unique ignoring case (BR-G1) and the manager must be a
// teacher account that isn't inactive staff, unless the department already
// has them (BR-P6). The checks say so first; the unique index (P2002) and
// the manager's foreign key (P2003) have the last word.
// The design has no row checkboxes, so there is no bulk delete.
import { revalidatePath } from "next/cache";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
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
import { DEPARTMENT_NOUNS, STAFF_PATH } from "../entities";
import { DEPARTMENT_MESSAGES, managerProblem } from "./rules";
import { departmentSchema, type DepartmentValues } from "./schemas";

const m = nameStatusMessages(DEPARTMENT_NOUNS);
const M = DEPARTMENT_MESSAGES;
const PATH = STAFF_PATH.departments;

type Saved = ActionResult<{ id: number }>;

export async function createDepartment(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let id: number;
  try {
    const refused = await refusedValues(values);
    if (refused) return checkFields(refused);
    ({ id } = await prisma.department.create({
      data: values,
      select: { id: true },
    }));
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return duplicateName();
    // The manager's account went away between the check and the write.
    if (code === "P2003") return managerGone();
    logActionError("create department", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id } };
}

export async function updateDepartment(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const departmentId = recordIdSchema.safeParse(id);
  if (!departmentId.success) return { ok: false, error: m.saveFailed };
  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const refused = await refusedValues(values, departmentId.data);
    if (refused) return checkFields(refused);
    await prisma.department.update({
      where: { id: departmentId.data },
      data: values,
      select: { id: true },
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return duplicateName();
    if (code === "P2003") return managerGone();
    // Deleted meanwhile: refresh the list so the row disappears.
    if (code === "P2025") return gone(m, PATH);
    logActionError("update department", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id: departmentId.data } };
}

// BR-G3: a department that staff or students have can't be deleted. This
// check says why first; the foreign keys (staff.department_id,
// student.department_id, onDelete: Restrict) refuse it too, and
// deleteRecord then gives the same message (P2003).
const DEPARTMENT_IN_USE: InUse = {
  find: async (ids) => {
    const [students, staff] = await Promise.all([
      prisma.student.findMany({
        where: { departmentId: { in: ids } },
        select: { departmentId: true },
        distinct: ["departmentId"],
      }),
      prisma.staff.findMany({
        where: { departmentId: { in: ids } },
        select: { departmentId: true },
        distinct: ["departmentId"],
      }),
    ]);
    return [
      ...students.flatMap((row) =>
        row.departmentId === null ? [] : [row.departmentId],
      ),
      ...staff.map((row) => row.departmentId),
    ];
  },
  one: M.inUse,
  many: M.inUse,
};

/** A real delete, once nothing uses the department. */
export async function deleteDepartment(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: DEPARTMENT_NOUNS,
      messages: m,
      path: PATH,
      inUse: DEPARTMENT_IN_USE,
      remove: (ids) =>
        prisma.department.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/**
 * What the database says against these values: another department with
 * the name (its collation ignores case; the edited one's own name doesn't
 * count), or a manager that isn't a teacher account or is inactive staff
 * (the edited department may keep its own). null when none.
 */
async function refusedValues(
  values: DepartmentValues,
  exceptId?: number,
): Promise<FieldErrors | null> {
  const [sameName, manager, saved] = await Promise.all([
    prisma.department.findMany({
      where: { name: values.name },
      select: { id: true, name: true },
    }),
    values.managerUserId === null
      ? null
      : prisma.user.findUnique({
          where: { id: values.managerUserId },
          select: { role: true, staff: { select: { status: true } } },
        }),
    exceptId === undefined
      ? null
      : prisma.department.findUnique({
          where: { id: exceptId },
          select: { managerUserId: true },
        }),
  ]);
  const errors: FieldErrors = {};
  if (findDuplicateName(values.name, sameName, exceptId)) {
    errors.name = m.duplicate;
  }
  const managerError = managerProblem(
    values.managerUserId,
    manager && {
      role: manager.role,
      staffStatus: manager.staff?.status ?? null,
    },
    saved?.managerUserId ?? null,
  );
  if (managerError) errors.managerUserId = managerError;
  return Object.keys(errors).length > 0 ? errors : null;
}

function checkFields(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

function duplicateName(): ActionResult<never> {
  return fieldRefused(m, "name", m.duplicate);
}

function managerGone(): ActionResult<never> {
  return fieldRefused(m, "managerUserId", M.managerGone);
}
