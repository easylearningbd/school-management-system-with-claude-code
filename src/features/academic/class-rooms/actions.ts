"use server";

// A-13 Class Room: admin only (PRD §2.2). Each action checks the role first,
// validates with the form's schema, then applies BR-A6: Room No is unique
// (the check says so first; the unique index, P2002, has the last word).
import { revalidatePath } from "next/cache";
import { routineInUse } from "@/features/routines/class-routine/in-use";
import { examRoutineInUse } from "@/features/routines/exam-routine/in-use";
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
import { ACADEMIC_PATH, CLASS_ROOM_NOUNS } from "../entities";
import { CLASS_ROOM_MESSAGES } from "./rules";
import { classRoomSchema } from "./schemas";

const m = recordMessages(CLASS_ROOM_NOUNS);
const PATH = ACADEMIC_PATH.classRooms;

type Saved = ActionResult<{ id: number }>;

export async function createClassRoom(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = classRoomSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await roomNoTaken(values.roomNo)) return duplicateRoomNo();
    const room = await prisma.classRoom.create({
      data: values,
      select: { id: true },
    });
    revalidatePath(PATH);
    return { ok: true, data: { id: room.id } };
  } catch (error) {
    if (prismaCode(error) === "P2002") return duplicateRoomNo();
    logActionError("create class room", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateClassRoom(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const roomId = recordIdSchema.safeParse(id);
  if (!roomId.success) return { ok: false, error: m.saveFailed };
  const parsed = classRoomSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await roomNoTaken(values.roomNo, roomId.data)) return duplicateRoomNo();
    await prisma.classRoom.update({ where: { id: roomId.data }, data: values });
    revalidatePath(PATH);
    return { ok: true, data: { id: roomId.data } };
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") return duplicateRoomNo();
    logActionError("update class room", error);
    return { ok: false, error: m.saveFailed };
  }
}

// A real delete. Nothing points at a room yet. Class Routine and Exam
// Routine will: they must use onDelete: Restrict, and add an `inUse` check
// here that names them (BR-G3).
export async function deleteClassRoom(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: CLASS_ROOM_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.classRoom.deleteMany({ where: { id: { in: ids } } }),
      // BR-G3: a room of the class or exam routine stays (the foreign
      // keys too).
      inUse: [
        routineInUse("classRoomId", "room", "rooms"),
        examRoutineInUse("classRoomId", "room", "rooms"),
      ],
    },
    id,
  );
}

/**
 * Whether another room has this Room No. The column's collation ignores
 * case; the edited room's own Room No doesn't count.
 */
async function roomNoTaken(
  roomNo: string,
  exceptId?: number,
): Promise<boolean> {
  const other = await prisma.classRoom.findFirst({
    where: {
      roomNo,
      ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  return other !== null;
}

function duplicateRoomNo(): ActionResult<never> {
  return fieldRefused(m, "roomNo", CLASS_ROOM_MESSAGES.duplicateRoomNo);
}
