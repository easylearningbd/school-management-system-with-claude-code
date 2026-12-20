"use server";

// A-43 Fees Group: admin only (PRD §2.2). Each action checks the role first,
// validates with the form's schema, then applies what the schema can't: the
// name is unique ignoring case (BR-G1); the check says so first and the
// unique index (P2002) has the last word.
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
import { feesAssignInUse } from "../assign/in-use";
import { FEES_GROUP_NOUNS, FEES_PATH } from "../entities";
import { feesGroupsWithMasters } from "../masters/in-use";
import { FEES_GROUP_MESSAGES } from "./rules";
import { feesGroupSchema } from "./schemas";

const m = nameStatusMessages(FEES_GROUP_NOUNS);
const PATH = FEES_PATH.groups;

type Saved = ActionResult<{ id: number }>;

export async function createFeesGroup(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = feesGroupSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let id: number;
  try {
    if (await nameTaken(values.name)) return duplicateName();
    ({ id } = await prisma.feesGroup.create({
      data: values,
      select: { id: true },
    }));
  } catch (error) {
    if (prismaCode(error) === "P2002") return duplicateName();
    logActionError("create fees group", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id } };
}

export async function updateFeesGroup(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const groupId = recordIdSchema.safeParse(id);
  if (!groupId.success) return { ok: false, error: m.saveFailed };
  const parsed = feesGroupSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await nameTaken(values.name, groupId.data)) return duplicateName();
    await prisma.feesGroup.update({
      where: { id: groupId.data },
      data: values,
      select: { id: true },
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002") return duplicateName();
    // Deleted meanwhile: refresh the list so the row disappears.
    if (code === "P2025") return gone(m, PATH);
    logActionError("update fees group", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id: groupId.data } };
}

// BR-G3: a fees group that a fees master or a fees assign (any session)
// uses can't be deleted. These checks say why first; the foreign keys
// (fees_master.fees_group_id, fees_assign.fees_group_id, onDelete:
// Restrict) refuse it too, and deleteRecord then gives the same message.
const FEES_GROUP_IN_USE: readonly InUse[] = [
  {
    find: feesGroupsWithMasters,
    one: FEES_GROUP_MESSAGES.inUse,
    many: FEES_GROUP_MESSAGES.inUse,
  },
  feesAssignInUse("feesGroupId", "fees group", "fees groups"),
];

/** A real delete, once nothing uses the group. */
export async function deleteFeesGroup(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: FEES_GROUP_NOUNS,
      messages: m,
      path: PATH,
      inUse: FEES_GROUP_IN_USE,
      remove: (ids) =>
        prisma.feesGroup.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/**
 * Whether another fees group has the name (the column's collation ignores
 * case; the edited group's own name doesn't count).
 */
async function nameTaken(name: string, exceptId?: number): Promise<boolean> {
  const sameName = await prisma.feesGroup.findMany({
    where: { name },
    select: { id: true, name: true },
  });
  return findDuplicateName(name, sameName, exceptId) !== undefined;
}

function duplicateName(): ActionResult<never> {
  return fieldRefused(m, "name", m.duplicate);
}
