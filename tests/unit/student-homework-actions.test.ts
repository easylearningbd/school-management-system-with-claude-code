// S-06 submitHomework against an in-memory stand-in for the database: an
// editor is refused before anything is read; the homework is looked up in
// the student's own class-section (never the form's); a closed homework,
// a second submission (seen by the query, or refused by the unique index)
// and a page that is out of date write nothing and keep no file; a quiz's
// choice answers are marked when submitted, and its evaluated marks are
// set only when no answer waits for a teacher.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/browser";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type QuestionState = {
  id: number;
  type:
    | "SINGLE_CHOICE"
    | "MULTIPLE_CHOICE"
    | "TRUE_FALSE"
    | "DESCRIPTIVE"
    | "FILE_SUBMISSION";
  mark: string;
  options: { id: number; isCorrect: boolean }[];
};

const state = vi.hoisted(() => ({
  role: "student" as "admin" | "teacher" | "student",
  /** The student's enrollment this session, or null. */
  enrolled: { classId: 3, sectionId: 4 } as {
    classId: number;
    sectionId: number;
  } | null,
  today: "2026-12-10",
  homework: null as null | {
    classId: number;
    sectionId: number;
    type: "DOCUMENTS" | "QUIZ";
    submissionDate: string;
    questions: QuestionState[];
  },
  /** The student submitted already (the query sees it). */
  existing: false,
  /** A submission from another tab wins the race: the index refuses. */
  race: false,
  wheres: [] as unknown[],
  writes: [] as { op: string; data: Record<string, unknown> }[],
}));

vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(state.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: "u-student", role: state.role } };
  }),
}));

vi.mock("@/features/students/enrollment", () => ({
  getHomeworkClassSection: vi.fn(async () => state.enrolled),
}));

vi.mock("@/lib/format", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/format")>()),
  todayAtSchool: () => state.today,
}));

vi.mock("@/lib/uploads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/uploads")>()),
  storeFiles: vi.fn(async (files: { originalName: string }[]) =>
    files.map((file, index) => ({
      storageKey: `stored-${index}.pdf`,
      mimeType: "application/pdf",
      originalName: file.originalName,
      sizeBytes: 10,
    })),
  ),
  createFileRow: vi.fn(async () => 900),
  removeStoredFiles: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => {
  const D = (value: string) => new Prisma.Decimal(value);
  const prisma = {
    homework: {
      findFirst: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) => {
          state.wheres.push(where);
          const h = state.homework;
          if (
            !h ||
            where.classId !== h.classId ||
            where.sectionId !== h.sectionId ||
            where.status !== "ACTIVE"
          ) {
            return null;
          }
          return {
            type: h.type,
            submissionDate: new Date(`${h.submissionDate}T00:00:00.000Z`),
            questions: h.questions.map((question) => ({
              question: { ...question, mark: D(question.mark) },
            })),
          };
        },
      ),
    },
    homeworkSubmission: {
      findFirst: vi.fn(async () => (state.existing ? { id: 5 } : null)),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (state.race) {
          const { Prisma: P } = await import("@/generated/prisma/client");
          throw new P.PrismaClientKnownRequestError("Unique", {
            code: "P2002",
            clientVersion: "7.10.1",
          });
        }
        state.writes.push({ op: "submission", data });
        return { id: 70 };
      }),
    },
    homeworkAnswer: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.writes.push({ op: "answer", data });
        return { id: 80 };
      }),
    },
    student: { findUnique: vi.fn(async () => ({ id: 9 })) },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) =>
      work(prisma),
    ),
  };
  return { prisma };
});

const { submitHomework } =
  await import("@/features/homework/student-homework/actions");
const { STUDENT_HOMEWORK_MESSAGES: M } =
  await import("@/features/homework/student-homework/rules");
const { prisma } = await import("@/lib/db");
const uploads = await import("@/lib/uploads");

const QUIZ: QuestionState[] = [
  {
    id: 1,
    type: "SINGLE_CHOICE",
    mark: "2",
    options: [
      { id: 11, isCorrect: false },
      { id: 12, isCorrect: true },
    ],
  },
  {
    id: 2,
    type: "MULTIPLE_CHOICE",
    mark: "2",
    options: [
      { id: 21, isCorrect: true },
      { id: 22, isCorrect: true },
      { id: 23, isCorrect: false },
    ],
  },
  {
    id: 3,
    type: "TRUE_FALSE",
    mark: "1",
    options: [
      { id: 31, isCorrect: true },
      { id: 32, isCorrect: false },
    ],
  },
];
const DESCRIPTIVE: QuestionState = {
  id: 4,
  type: "DESCRIPTIVE",
  mark: "5",
  options: [],
};

function pdf(name = "answer.pdf"): File {
  const body = new Uint8Array(2048);
  body.set(new TextEncoder().encode("%PDF-1.4\n"));
  return new File([body], name, { type: "application/pdf" });
}

/** The form as the student's page sends it. */
function form(
  type: "DOCUMENTS" | "QUIZ",
  questionIds: number[],
  answers: Record<string, string | string[] | File> = {},
): FormData {
  const data = new FormData();
  data.append("homeworkType", type);
  for (const id of questionIds) data.append("questionIds", String(id));
  for (const [key, value] of Object.entries(answers)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      data.append(key, item);
    }
  }
  return data;
}

/** A homework of Three (A), open until 15 Dec. */
function homework(type: "DOCUMENTS" | "QUIZ", questions: QuestionState[] = []) {
  return {
    classId: 3,
    sectionId: 4,
    type,
    submissionDate: "2026-12-15",
    questions,
  };
}

const ops = () => state.writes.map((write) => write.op);
const submissionData = () =>
  state.writes.find((write) => write.op === "submission")?.data;

beforeEach(() => {
  state.role = "student";
  state.enrolled = { classId: 3, sectionId: 4 };
  state.today = "2026-12-10";
  state.homework = homework("DOCUMENTS");
  state.existing = false;
  state.race = false;
  state.wheres = [];
  state.writes = [];
  vi.clearAllMocks();
});

describe("submitHomework: who and which homework", () => {
  it("refuses admins and teachers before anything is read", async () => {
    for (const role of ["admin", "teacher"] as const) {
      state.role = role;
      await expect(
        submitHomework(77, form("DOCUMENTS", [], { file: pdf() })),
      ).rejects.toThrow("NEXT_REDIRECT");
    }
    expect(prisma.homework.findFirst).not.toHaveBeenCalled();
    expect(ops()).toEqual([]);
  });

  it("looks in the student's own class-section, never the form's", async () => {
    // The homework is Three (A); the student is in Three (B).
    state.enrolled = { classId: 3, sectionId: 5 };
    const data = form("DOCUMENTS", [], { file: pdf() });
    data.append("classId", "3");
    data.append("sectionId", "4");
    expect(await submitHomework(77, data)).toEqual({
      ok: false,
      error: M.gone,
      code: "NOT_FOUND",
    });
    expect(state.wheres[0]).toMatchObject({
      id: 77,
      sessionId: 1,
      classId: 3,
      sectionId: 5,
      status: "ACTIVE",
    });
    expect(ops()).toEqual([]);
  });

  it("a student without an active enrollment gets nothing", async () => {
    state.enrolled = null;
    expect(
      (await submitHomework(77, form("DOCUMENTS", [], { file: pdf() }))).ok,
    ).toBe(false);
    expect(prisma.homework.findFirst).not.toHaveBeenCalled();
  });
});

describe("submitHomework: once, while open", () => {
  it("saves a Documents homework's file, not yet evaluated", async () => {
    const result = await submitHomework(
      77,
      form("DOCUMENTS", [], { file: pdf() }),
    );
    expect(result).toEqual({ ok: true, data: { id: 70 } });
    expect(submissionData()).toMatchObject({
      homeworkId: 77,
      studentId: 9,
      fileId: 900,
      evaluatedMark: null,
      evaluatedAt: null,
    });
    // The row is locked (shared) before it is read again.
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("is open all of the Submission Date, closed the day after", async () => {
    state.today = "2026-12-15";
    expect(
      (await submitHomework(77, form("DOCUMENTS", [], { file: pdf() }))).ok,
    ).toBe(true);
    state.writes = [];
    state.today = "2026-12-16";
    expect(
      await submitHomework(77, form("DOCUMENTS", [], { file: pdf() })),
    ).toEqual({ ok: false, error: M.deadlinePassed, code: "STALE" });
    expect(ops()).toEqual([]);
  });

  it("refuses a second submission the query sees, storing nothing", async () => {
    state.existing = true;
    expect(
      await submitHomework(77, form("DOCUMENTS", [], { file: pdf() })),
    ).toEqual({ ok: false, error: M.alreadySubmitted, code: "EXISTS" });
    expect(uploads.storeFiles).not.toHaveBeenCalled();
    expect(ops()).toEqual([]);
  });

  it("refuses one the unique index stops, and removes its file", async () => {
    state.race = true;
    expect(
      await submitHomework(77, form("DOCUMENTS", [], { file: pdf() })),
    ).toEqual({ ok: false, error: M.alreadySubmitted, code: "EXISTS" });
    expect(uploads.removeStoredFiles).toHaveBeenCalledWith([
      expect.objectContaining({ storageKey: "stored-0.pdf" }),
    ]);
  });

  it("needs the file; a fake PDF is refused by its content", async () => {
    const missing = await submitHomework(77, form("DOCUMENTS", []));
    expect(missing).toMatchObject({
      ok: false,
      fieldErrors: { file: M.fileRequired },
    });
    const fake = new File([new Uint8Array(64)], "virus.pdf");
    const refused = await submitHomework(
      77,
      form("DOCUMENTS", [], { file: fake }),
    );
    expect(refused.ok).toBe(false);
    expect(uploads.storeFiles).not.toHaveBeenCalled();
  });
});

describe("submitHomework: a quiz", () => {
  const ids = [1, 2, 3];

  it("marks the choice answers; all choice → evaluated now", async () => {
    state.homework = homework("QUIZ", QUIZ);
    const result = await submitHomework(
      77,
      form("QUIZ", ids, {
        "q1-option": "12", // right
        "q2-option": ["21"], // partly right: 0
        "q3-option": "31", // right
      }),
    );
    expect(result.ok).toBe(true);
    const answers = state.writes.filter((write) => write.op === "answer");
    expect(answers.map((a) => String(a.data.mark))).toEqual(["2", "0", "1"]);
    expect(answers[0]?.data.options).toEqual({
      create: [{ questionOptionId: 12 }],
    });
    expect(String(submissionData()?.evaluatedMark)).toBe("3");
    expect(submissionData()?.evaluatedAt).toBeInstanceOf(Date);
  });

  it("with a descriptive question it waits for a teacher", async () => {
    state.homework = homework("QUIZ", [...QUIZ, DESCRIPTIVE]);
    const result = await submitHomework(
      77,
      form("QUIZ", [...ids, 4], {
        "q1-option": "12",
        "q2-option": ["21", "22"],
        "q3-option": "32",
        "q4-text": "  Photosynthesis.  ",
      }),
    );
    expect(result.ok).toBe(true);
    expect(submissionData()).toMatchObject({
      evaluatedMark: null,
      evaluatedAt: null,
    });
    const descriptive = state.writes.filter((w) => w.op === "answer")[3];
    expect(descriptive?.data).toMatchObject({
      answerText: "Photosynthesis.",
      mark: null,
    });
  });

  it("names each unanswered question, writing nothing", async () => {
    state.homework = homework("QUIZ", QUIZ);
    const result = await submitHomework(
      77,
      form("QUIZ", ids, { "q2-option": ["21"] }),
    );
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        "answers.0.optionIds": M.answerEvery,
        "answers.2.optionIds": M.answerEvery,
      },
    });
    expect(ops()).toEqual([]);
  });

  it("refuses answers from a page that is out of date", async () => {
    state.homework = homework("QUIZ", QUIZ);
    // The page showed questions 1 and 2; question 3 was added since.
    const stale = await submitHomework(
      77,
      form("QUIZ", [1, 2], { "q1-option": "12", "q2-option": "21" }),
    );
    expect(stale).toEqual({ ok: false, error: M.changed, code: "STALE" });
    // An option of another question.
    const tampered = await submitHomework(
      77,
      form("QUIZ", ids, {
        "q1-option": "31",
        "q2-option": "21",
        "q3-option": "31",
      }),
    );
    expect(tampered).toMatchObject({
      ok: false,
      fieldErrors: { "answers.0.optionIds": M.changed },
    });
    expect(ops()).toEqual([]);
  });
});
