"use server";

// A-07/A-08 Subject: admin only (PRD §2.2). Each action checks the role
// first, validates with the form's schema, then applies BR-A2: the code is
// unique (the check says so first; the unique index, P2002, has the last word).
import { revalidatePath } from "next/cache";
import { routineInUse } from "@/features/routines/class-routine/in-use";
import { examAssignInUse } from "@/features/examination/exam-assign/in-use";
import { attendanceInUse } from "@/features/attendance/in-use";
import { homeworkInUse } from "@/features/homework/homework/in-use";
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
import { ACADEMIC_PATH, SUBJECT_NOUNS } from "../entities";
import { SUBJECT_MESSAGES, subjectSchema } from "./schemas";

const m = recordMessages(SUBJECT_NOUNS);
const PATH = ACADEMIC_PATH.subjects;

type Saved = ActionResult<{ id: number }>;

export async function createSubject(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await codeTaken(values.code)) return duplicateCode();
    const subject = await prisma.subject.create({
      data: values,
      select: { id: true },
    });
    revalidatePath(PATH);
    return { ok: true, data: { id: subject.id } };
  } catch (error) {
    if (prismaCode(error) === "P2002") return duplicateCode();
    logActionError("create subject", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateSubject(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const subjectId = recordIdSchema.safeParse(id);
  if (!subjectId.success) return { ok: false, error: m.saveFailed };
  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    if (await codeTaken(values.code, subjectId.data)) return duplicateCode();
    await prisma.subject.update({
      where: { id: subjectId.data },
      data: values,
    });
    revalidatePath(PATH);
    return { ok: true, data: { id: subjectId.data } };
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") return duplicateCode();
    logActionError("update subject", error);
    return { ok: false, error: m.saveFailed };
  }
}

// A real delete, refused while Subject Assign uses the subject in any
// session (BR-G3): the check says so first, and the foreign key
// (onDelete: Restrict, P2003) refuses it too. Optional Subject, routines,
// exam assign and marks will add their own checks here.
export async function deleteSubject(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: SUBJECT_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.subject.deleteMany({ where: { id: { in: ids } } }),
      // A subject in the class routine is in Subject Assign too, unless
      // its row was removed meanwhile: the routine's check says so then.
      inUse: [
        {
          find: async (ids) => {
            const items = await prisma.subjectAssignItem.findMany({
              where: { subjectId: { in: ids } },
              select: { subjectId: true },
              distinct: ["subjectId"],
            });
            return items.map((item) => item.subjectId);
          },
          one: SUBJECT_MESSAGES.inUse,
          many: SUBJECT_MESSAGES.someInUse,
        },
        routineInUse("subjectId", "subject", "subjects"),
        examRoutineInUse("subjectId", "subject", "subjects"),
        examAssignInUse("subjectId", "subject", "subjects"),
        homeworkInUse("subjectId", "subject", "subjects"),
        attendanceInUse("subjectId", "subject", "subjects"),
      ],
    },
    id,
  );
}

/**
 * Whether another subject has this code. The column's collation ignores
 * case, and codes are saved in upper case anyway; the edited subject's own
 * code doesn't count.
 */
async function codeTaken(code: string, exceptId?: number): Promise<boolean> {
  const other = await prisma.subject.findFirst({
    where: {
      code,
      ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  return other !== null;
}

function duplicateCode(): ActionResult<never> {
  return fieldRefused(m, "code", SUBJECT_MESSAGES.duplicateCode);
}
