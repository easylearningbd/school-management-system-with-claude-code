"use server";

// A-12 Time Schedule: admin only (PRD §2.2). Each action checks the role
// first, validates with the form's schema, then applies BR-A5: a slot must
// not overlap another slot of its type. The unique index (type, start, end)
// has the last word on an exact copy (P2002).
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import {
  deleteRecord,
  fieldRefused,
  gone,
  invalid,
  prismaCode,
} from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { ACADEMIC_PATH, TIME_SCHEDULE_NOUNS } from "../entities";
import { slotClash, TIME_SCHEDULE_MESSAGES, type SlotTimes } from "./rules";
import { timeScheduleSchema } from "./schemas";

const m = recordMessages(TIME_SCHEDULE_NOUNS);
const PATH = ACADEMIC_PATH.timeSchedules;

type Saved = ActionResult<{ id: number }>;

export async function createTimeSchedule(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = timeScheduleSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const clash = await clashWithSaved(values);
    if (clash) return clashed(clash);
    const slot = await prisma.timeSchedule.create({
      data: values,
      select: { id: true },
    });
    revalidatePath(PATH);
    return { ok: true, data: { id: slot.id } };
  } catch (error) {
    if (prismaCode(error) === "P2002") {
      return clashed(TIME_SCHEDULE_MESSAGES.duplicate);
    }
    logActionError("create time schedule", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateTimeSchedule(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const slotId = recordIdSchema.safeParse(id);
  if (!slotId.success) return { ok: false, error: m.saveFailed };
  const parsed = timeScheduleSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const clash = await clashWithSaved(values, slotId.data);
    if (clash) return clashed(clash);
    await prisma.timeSchedule.update({
      where: { id: slotId.data },
      data: values,
    });
    revalidatePath(PATH);
    return { ok: true, data: { id: slotId.data } };
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") return clashed(TIME_SCHEDULE_MESSAGES.duplicate);
    logActionError("update time schedule", error);
    return { ok: false, error: m.saveFailed };
  }
}

// A real delete. Nothing points at a slot yet. Class Routine and Exam Routine
// will, with onDelete: Restrict: then this needs an `inUse` check that names
// them (BR-G3), and update must refuse to change a used slot's type.
export async function deleteTimeSchedule(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: TIME_SCHEDULE_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.timeSchedule.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/**
 * BR-A5 against every saved slot of the same type, active or not. Two admins
 * saving overlapping slots at the same moment could both pass; the unique
 * index still stops an exact copy, and a school has few slots and admins.
 */
async function clashWithSaved(
  wanted: SlotTimes,
  editingId?: number,
): Promise<string | null> {
  const saved = await prisma.timeSchedule.findMany({
    where: { type: wanted.type },
    select: { id: true, type: true, startTime: true, endTime: true },
  });
  return slotClash(wanted, saved, editingId);
}

// Under Start Time: the slot as a whole is refused, and focus goes to its
// first time field.
function clashed(message: string): ActionResult<never> {
  return fieldRefused(m, "startTime", message);
}
