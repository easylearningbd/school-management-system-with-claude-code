// A-25 Examination Settings: server-only reads.
import "server-only";
import { prisma } from "@/lib/db";
import { EXAM_PASS_MARK_KEY, passMarkOf } from "./rules";

/**
 * The pass mark in percent (BR-E4): the exam_pass_mark row, or 33 when it
 * is missing. Results will compare each percentage with it.
 */
export async function getExamPassMark(): Promise<number> {
  const row = await prisma.setting.findUnique({
    where: { key: EXAM_PASS_MARK_KEY },
    select: { value: true },
  });
  return passMarkOf(row?.value);
}
