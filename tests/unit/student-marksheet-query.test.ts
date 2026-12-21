// S-09 loadStudentMarksheet: the student is the signed-in user, the class
// and section are their enrollment in the session; a class, section or
// student id in the URL changes nothing (CLAUDE.md §6). Only ?type= is read,
// and only an active exam type counts. The marksheet is built from the
// enrollment's own class-section assigns, with the student's own entries,
// or, without marks there, from a class-section they left through a
// promotion within the session (A-34 SAME).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/browser";

vi.mock("server-only", () => ({}));
vi.mock("@/features/routines/exam-routine/queries", () => ({
  activeExamTypeChoices: vi.fn(async () => [
    { id: 1, label: "First Term Exam" },
    { id: 3, label: "Final Exam" },
  ]),
}));
vi.mock("@/features/examination/settings/queries", () => ({
  getExamPassMark: vi.fn(async () => 33),
}));

const D = (value: string) => new Prisma.Decimal(value);

const db = vi.hoisted(() => ({
  student: { findUnique: vi.fn() },
  studentEnrollment: { findFirst: vi.fn(), findUnique: vi.fn() },
  studentPromotion: { findMany: vi.fn() },
  examAssign: { findMany: vi.fn() },
  marksGrade: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const { loadStudentMarksheet } =
  await import("@/features/examination/results/queries");

const STUDENT = {
  id: 7,
  firstName: "Ann",
  lastName: "Able",
  admissionNo: "2023316",
};

const ENROLLMENT = {
  classId: 30,
  sectionId: 40,
  rollNo: 12,
  class: { name: "Three" },
  section: { name: "B" },
};

const LEFT_TWO_A_PLACE = { classId: 20, sectionId: 21 };

/** Ann's SAME promotion out of Two (A), where her roll was 5. */
const LEFT_TWO_A = {
  fromClassId: 20,
  fromSectionId: 21,
  fromRollNo: 5,
  fromClass: { name: "Two" },
  fromSection: { name: "A" },
};

function assign(
  code: string,
  entry: { isAbsent: boolean; obtainedTotal: string } | null,
  place = { classId: 30, sectionId: 40 },
) {
  return {
    ...place,
    examTypeId: 3,
    examType: { name: "Final Exam" },
    totalMark: D("100"),
    subject: { code, name: `Subject ${code}`, type: "THEORY" },
    marksRegister: {
      entries: entry
        ? [
            {
              studentId: 7,
              isAbsent: entry.isAbsent,
              obtainedTotal: D(entry.obtainedTotal),
            },
          ]
        : [],
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.student.findUnique.mockResolvedValue(STUDENT);
  db.studentEnrollment.findUnique.mockResolvedValue(ENROLLMENT);
  db.studentEnrollment.findFirst.mockResolvedValue(ENROLLMENT);
  db.studentPromotion.findMany.mockResolvedValue([]);
  db.marksGrade.findMany.mockResolvedValue([
    { name: "A+", point: D("5"), percentFrom: 80, percentUpto: 100 },
    { name: "A", point: D("4.5"), percentFrom: 70, percentUpto: 79 },
    { name: "F", point: D("0"), percentFrom: 0, percentUpto: 32 },
  ]);
  db.examAssign.findMany.mockResolvedValue([
    assign("101", { isAbsent: false, obtainedTotal: "85" }),
    assign("102", { isAbsent: false, obtainedTotal: "79.5" }),
  ]);
});

describe("loadStudentMarksheet", () => {
  it("reads only the signed-in student's enrollment and its class-section", async () => {
    const page = await loadStudentMarksheet("u-ann", 2, {
      type: "3",
      classId: "99",
      sectionId: "98",
      studentId: "97",
      class: "99",
      section: "98",
      student: "97",
    });
    expect(db.student.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u-ann" } }),
    );
    expect(db.studentEnrollment.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId_sessionId: { studentId: 7, sessionId: 2 } },
      }),
    );
    expect(db.examAssign.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sessionId: 2,
          OR: [{ classId: 30, sectionId: 40 }],
          examTypeId: 3,
        },
      }),
    );
    const [args] = db.examAssign.findMany.mock.calls[0] ?? [];
    expect(args.select.marksRegister.select.entries.where).toEqual({
      studentId: { in: [7] },
    });
    expect(page).toMatchObject({
      enrolled: true,
      typeId: 3,
      marksheet: {
        studentName: "Ann Able",
        admissionNo: "2023316",
        roll: 12,
        classSection: "Three (B)",
        examTypeName: "Final Exam",
        sheet: {
          status: "complete",
          total: "164.50 / 200",
          percentage: "82.25%",
          gpa: "4.75",
          result: "Pass",
        },
      },
    });
  });

  it("is not enrolled without an enrollment, and reads nothing else", async () => {
    db.studentEnrollment.findUnique.mockResolvedValue(null);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toEqual({ enrolled: false });
    expect(db.examAssign.findMany).not.toHaveBeenCalled();
  });

  it("is not enrolled without a student record (a self-registered student)", async () => {
    db.student.findUnique.mockResolvedValue(null);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toEqual({ enrolled: false });
    expect(db.studentEnrollment.findUnique).not.toHaveBeenCalled();
    expect(db.examAssign.findMany).not.toHaveBeenCalled();
  });

  it("after a SAME promotion: the class-section left, with its roll, when only it has marks", async () => {
    db.studentPromotion.findMany.mockResolvedValue([LEFT_TWO_A]);
    db.examAssign.findMany.mockResolvedValue([
      assign("101", null),
      assign("101", { isAbsent: false, obtainedTotal: "85" }, LEFT_TWO_A_PLACE),
      assign(
        "102",
        { isAbsent: false, obtainedTotal: "79.5" },
        LEFT_TWO_A_PLACE,
      ),
    ]);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(db.studentPromotion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId: 7, fromSessionId: 2, toSessionId: 2 },
      }),
    );
    expect(db.examAssign.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sessionId: 2,
          OR: [
            { classId: 30, sectionId: 40 },
            { classId: 20, sectionId: 21 },
          ],
          examTypeId: 3,
        },
      }),
    );
    expect(page).toMatchObject({
      marksheet: {
        roll: 5,
        classSection: "Two (A)",
        sheet: { status: "complete", total: "164.50 / 200", result: "Pass" },
      },
    });
  });

  it("after a SAME promotion: the current class-section when it has marks", async () => {
    db.studentPromotion.findMany.mockResolvedValue([LEFT_TWO_A]);
    db.examAssign.findMany.mockResolvedValue([
      assign("101", { isAbsent: false, obtainedTotal: "40" }),
      assign("101", { isAbsent: false, obtainedTotal: "85" }, LEFT_TWO_A_PLACE),
    ]);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toMatchObject({
      marksheet: {
        roll: 12,
        classSection: "Three (B)",
        sheet: { status: "complete", total: "40 / 100" },
      },
    });
  });

  it("after a SAME promotion: the current class-section when none has marks", async () => {
    db.studentPromotion.findMany.mockResolvedValue([LEFT_TWO_A]);
    db.examAssign.findMany.mockResolvedValue([
      assign("101", null),
      assign("101", null, LEFT_TWO_A_PLACE),
    ]);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toMatchObject({
      marksheet: {
        roll: 12,
        classSection: "Three (B)",
        sheet: { status: "none" },
      },
    });
  });

  it("shows only the filter until an active exam type is chosen", async () => {
    for (const type of [undefined, "", "2", "abc", ["9", "3"]]) {
      const page = await loadStudentMarksheet("u-ann", 2, { type });
      expect(page).toMatchObject({
        enrolled: true,
        typeId: null,
        marksheet: null,
      });
    }
    expect(db.examAssign.findMany).not.toHaveBeenCalled();
  });

  it("is incomplete while a subject has no marks (not published)", async () => {
    db.examAssign.findMany.mockResolvedValue([
      assign("101", { isAbsent: false, obtainedTotal: "85" }),
      assign("102", null),
    ]);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toMatchObject({
      marksheet: {
        sheet: { status: "incomplete", gpa: "-", result: "Incomplete" },
      },
    });
  });

  it("fails with GPA 0.00 when the student was absent", async () => {
    db.examAssign.findMany.mockResolvedValue([
      assign("101", { isAbsent: false, obtainedTotal: "85" }),
      assign("102", { isAbsent: true, obtainedTotal: "0" }),
    ]);
    const page = await loadStudentMarksheet("u-ann", 2, { type: "3" });
    expect(page).toMatchObject({
      marksheet: {
        sheet: {
          status: "complete",
          gpa: "0.00",
          result: "Fail",
          lines: [
            { code: "101", obtained: "85", grade: "A+", absent: false },
            {
              code: "102",
              obtained: "Absent",
              grade: "F",
              point: "0.00",
              absent: true,
            },
          ],
        },
      },
    });
  });
});

describe("the Student Details tabs", () => {
  it("Result: the class-sections left come after, titled with their class", async () => {
    const { studentResults } =
      await import("@/features/examination/results/queries");
    db.studentPromotion.findMany.mockResolvedValue([LEFT_TWO_A]);
    db.examAssign.findMany.mockResolvedValue([
      assign("101", { isAbsent: false, obtainedTotal: "85" }, LEFT_TWO_A_PLACE),
      assign("101", { isAbsent: false, obtainedTotal: "60" }),
    ]);
    const results = await studentResults(7, 2);
    expect(results).toMatchObject([
      {
        key: "30-40-3",
        examTypeName: "Final Exam",
        leftClassSection: null,
        sheet: { total: "60 / 100" },
      },
      {
        key: "20-21-3",
        examTypeName: "Final Exam",
        leftClassSection: "Two (A)",
        sheet: { total: "85 / 100" },
      },
    ]);
  });

  it("Result: a class-section left twice, or the one they came back to, is listed once", async () => {
    const { studentResults } =
      await import("@/features/examination/results/queries");
    db.studentPromotion.findMany.mockResolvedValue([
      // Newest first: back to Three (B) from Two (A), then Two (A) again.
      { ...LEFT_TWO_A, fromRollNo: 8 },
      {
        fromClassId: 30,
        fromSectionId: 40,
        fromRollNo: 3,
        fromClass: { name: "Three" },
        fromSection: { name: "B" },
      },
      LEFT_TWO_A,
    ]);
    db.examAssign.findMany.mockResolvedValue([
      assign("101", { isAbsent: false, obtainedTotal: "85" }, LEFT_TWO_A_PLACE),
    ]);
    const results = await studentResults(7, 2);
    const [args] = db.examAssign.findMany.mock.calls[0] ?? [];
    expect(args.where.OR).toEqual([
      { classId: 30, sectionId: 40 },
      { classId: 20, sectionId: 21 },
    ]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ leftClassSection: "Two (A)" });
  });

  it("Result: one result per exam type with an entry, in the student's class-section", async () => {
    const { studentResults } =
      await import("@/features/examination/results/queries");
    db.examAssign.findMany.mockResolvedValue([
      {
        ...assign("101", null),
        examTypeId: 1,
        examType: { name: "First Term Exam" },
      },
      assign("101", { isAbsent: false, obtainedTotal: "85" }),
      assign("102", null),
    ]);
    const results = await studentResults(7, 2);
    expect(db.studentEnrollment.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId_sessionId: { studentId: 7, sessionId: 2 } },
      }),
    );
    expect(db.examAssign.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 2, OR: [{ classId: 30, sectionId: 40 }] },
      }),
    );
    expect(results).toMatchObject([
      {
        examTypeId: 3,
        examTypeName: "Final Exam",
        leftClassSection: null,
        sheet: {
          status: "incomplete",
          result: "Incomplete",
          gpa: "-",
          lines: [{ mark: "85 / 100" }, { mark: "-" }],
        },
      },
    ]);
  });

  it("nothing without a session or an enrollment", async () => {
    const { studentResults, studentExamAssigns } =
      await import("@/features/examination/results/queries");
    expect(await studentResults(7, null)).toEqual([]);
    expect(await studentExamAssigns(7, null)).toEqual([]);
    db.studentEnrollment.findFirst.mockResolvedValue(null);
    db.studentEnrollment.findUnique.mockResolvedValue(null);
    expect(await studentResults(7, 2)).toEqual([]);
    expect(await studentExamAssigns(7, 2)).toEqual([]);
    expect(db.examAssign.findMany).not.toHaveBeenCalled();
  });

  it("Exam: the class-section's assigns with their distribution", async () => {
    const { studentExamAssigns } =
      await import("@/features/examination/results/queries");
    db.examAssign.findMany.mockResolvedValue([
      {
        id: 9,
        totalMark: D("100"),
        examType: { name: "Final Exam" },
        subject: { name: "English" },
        parts: [
          { title: "Written", mark: D("70") },
          { title: "MCQ", mark: D("30") },
        ],
      },
    ]);
    expect(await studentExamAssigns(7, 2)).toEqual([
      {
        id: 9,
        examTypeName: "Final Exam",
        classSection: "Three (B)",
        subjectName: "English",
        totalMark: "100",
        parts: [
          { title: "Written", mark: "70" },
          { title: "MCQ", mark: "30" },
        ],
      },
    ]);
  });
});
