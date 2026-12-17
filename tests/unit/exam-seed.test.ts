// The examination defaults the seed writes (prisma/seed-exam.ts), against
// in-memory tables: everything goes into an empty database, nothing the
// second time, and nothing next to what the admin has already changed
// (CLAUDE.md §2: insert-only). The integration test runs it on school_test.
import { beforeEach, describe, expect, it } from "vitest";
import {
  BASE_EXAM_TYPES,
  BASE_MARKS_GRADES,
  seedExamSetup,
  type ExamSeedClient,
} from "../../prisma/seed-exam";

type Grade = {
  name: string;
  point: string;
  percentFrom: number;
  percentUpto: number;
  remarks: string | null;
};

let examTypes: string[] = [];
let grades: Grade[] = [];
let settings = new Map<string, string>();

// Names compare ignoring case, as the utf8mb4_unicode_ci columns do.
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const db = {
  examType: {
    count: async () => examTypes.length,
    upsert: async ({
      where,
      create,
    }: {
      where: { name: string };
      create: { name: string };
    }) => {
      if (!examTypes.some((name) => same(name, where.name))) {
        examTypes.push(create.name);
      }
    },
  },
  marksGrade: {
    count: async () => grades.length,
    createMany: async ({ data }: { data: Grade[] }) => {
      grades.push(...data);
      return { count: data.length };
    },
  },
  setting: {
    count: async () => settings.size,
    upsert: async ({
      where,
      create,
    }: {
      where: { key: string };
      create: { key: string; value: string };
    }) => {
      if (!settings.has(where.key)) settings.set(create.key, create.value);
    },
  },
} as unknown as ExamSeedClient;

beforeEach(() => {
  examTypes = [];
  grades = [];
  settings = new Map();
});

describe("the examination seed", () => {
  it("fills an empty database: 3 exam types, the 7-grade scale, pass mark 33", async () => {
    expect(await seedExamSetup(db)).toEqual({
      examTypes: 3,
      marksGrades: 7,
      settings: 1,
    });
    expect(examTypes).toEqual([...BASE_EXAM_TYPES]);
    expect(
      grades.map((g) => [g.name, g.point, g.percentFrom, g.percentUpto]),
    ).toEqual([
      ["A+", "5.00", 80, 100],
      ["A", "4.50", 70, 79],
      ["A-", "4.00", 60, 69],
      ["B", "3.00", 50, 59],
      ["C", "2.00", 40, 49],
      ["D", "1.00", 33, 39],
      ["F", "0.00", 0, 32],
    ]);
    // Remarks repeat the name, as Marks Grade 2.png shows.
    expect(grades.every((g) => g.remarks === g.name)).toBe(true);
    expect(settings.get("exam_pass_mark")).toBe("33");
  });

  it("inserts nothing the second time", async () => {
    await seedExamSetup(db);
    expect(await seedExamSetup(db)).toEqual({
      examTypes: 0,
      marksGrades: 0,
      settings: 0,
    });
    expect(examTypes).toHaveLength(3);
    expect(grades).toHaveLength(BASE_MARKS_GRADES.length);
  });

  it("leaves an existing exam type in another case, a changed scale and a changed pass mark alone", async () => {
    examTypes = ["final exam"];
    grades = [
      {
        name: "Pass",
        point: "1.00",
        percentFrom: 40,
        percentUpto: 100,
        remarks: null,
      },
    ];
    settings.set("exam_pass_mark", "40");

    expect(await seedExamSetup(db)).toEqual({
      examTypes: 2,
      marksGrades: 0,
      settings: 0,
    });
    expect(examTypes).toEqual([
      "final exam",
      "First Term Exam",
      "Mid Term Exam",
    ]);
    expect(grades.map((g) => g.name)).toEqual(["Pass"]);
    expect(settings.get("exam_pass_mark")).toBe("40");
  });
});
