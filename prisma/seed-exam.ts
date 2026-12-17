// The examination defaults (PRD A-18, A-19, A-25): the three exam types, the
// grading scale and the pass mark. They are base data, seeded on every run
// and not only with SEED_DEMO: results can't be graded without a scale and a
// pass mark, and the PRD gives these as the school's starting values.
// Insert-only (CLAUDE.md §2): a row that exists is never changed, and the
// scale goes only into an empty table.
import type { Prisma } from "@/generated/prisma/client";
import {
  DEFAULT_EXAM_PASS_MARK,
  EXAM_PASS_MARK_KEY,
} from "@/features/examination/settings/rules";

export const BASE_EXAM_TYPES = [
  "First Term Exam",
  "Mid Term Exam",
  "Final Exam",
] as const;

/** Marks Grade 2.png's scale; each grade's remarks repeat its name. */
export const BASE_MARKS_GRADES = [
  { name: "A+", point: "5.00", percentFrom: 80, percentUpto: 100 },
  { name: "A", point: "4.50", percentFrom: 70, percentUpto: 79 },
  { name: "A-", point: "4.00", percentFrom: 60, percentUpto: 69 },
  { name: "B", point: "3.00", percentFrom: 50, percentUpto: 59 },
  { name: "C", point: "2.00", percentFrom: 40, percentUpto: 49 },
  { name: "D", point: "1.00", percentFrom: 33, percentUpto: 39 },
  { name: "F", point: "0.00", percentFrom: 0, percentUpto: 32 },
] as const;

/** The seed's client, or a transaction's (the integration test rolls back). */
export type ExamSeedClient = Pick<
  Prisma.TransactionClient,
  "examType" | "marksGrade" | "setting"
>;

export type ExamSeedCounts = {
  examTypes: number;
  marksGrades: number;
  settings: number;
};

/** Inserts the missing defaults; returns how many rows each table gained. */
export async function seedExamSetup(
  db: ExamSeedClient,
): Promise<ExamSeedCounts> {
  const before = await countRows(db);
  // update: {} leaves an existing type as it is; the unique index ignores
  // case, so an existing "final exam" counts as "Final Exam".
  for (const name of BASE_EXAM_TYPES) {
    await db.examType.upsert({ where: { name }, update: {}, create: { name } });
  }
  // Only into an empty table: next to grades the admin has added or changed,
  // the default bands would overlap them (BR-E1).
  if ((await db.marksGrade.count()) === 0) {
    await db.marksGrade.createMany({
      data: BASE_MARKS_GRADES.map((grade) => ({
        ...grade,
        remarks: grade.name,
      })),
    });
  }
  await db.setting.upsert({
    where: { key: EXAM_PASS_MARK_KEY },
    update: {},
    create: { key: EXAM_PASS_MARK_KEY, value: String(DEFAULT_EXAM_PASS_MARK) },
  });
  const after = await countRows(db);
  return {
    examTypes: after.examTypes - before.examTypes,
    marksGrades: after.marksGrades - before.marksGrades,
    settings: after.settings - before.settings,
  };
}

async function countRows(db: ExamSeedClient): Promise<ExamSeedCounts> {
  const [examTypes, marksGrades, settings] = await Promise.all([
    db.examType.count(),
    db.marksGrade.count(),
    db.setting.count(),
  ]);
  return { examTypes, marksGrades, settings };
}
