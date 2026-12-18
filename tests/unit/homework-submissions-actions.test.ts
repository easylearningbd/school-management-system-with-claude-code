// The Submissions page's actions against an in-memory stand-in for the
// database: a student is refused before anything is read; only the working
// session's homework of the right type is marked; marks are checked
// against the database's maximums; a save from an outdated page, or one
// whose later row fails, writes nothing; a quiz's evaluated marks are its
// total once every answer is marked, and empty before.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/browser";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

const LOADED = new Date("2026-12-18T10:00:00.000Z");
const D = (value: string) => new Prisma.Decimal(value);

type Answer = {
  id: number;
  questionId: number;
  mark: string | null;
  type: "SINGLE_CHOICE" | "DESCRIPTIVE" | "FILE_SUBMISSION";
  questionMark: string;
};

const state = vi.hoisted(() => ({
  role: "teacher" as "admin" | "teacher" | "student",
  homework: null as null | {
    id: number;
    type: "DOCUMENTS" | "QUIZ";
    marks: string;
  },
  /** Submissions of the homework: their ids and loaded updated_at. */
  submissions: [] as { id: number; updatedAt: Date }[],
  answers: [] as {
    id: number;
    questionId: number;
    mark: string | null;
    type: "SINGLE_CHOICE" | "DESCRIPTIVE" | "FILE_SUBMISSION";
    questionMark: string;
  }[],
  wheres: [] as unknown[],
  /** Writes of committed transactions only. */
  committed: [] as { op: string; args: unknown }[],
  answersView: null as unknown,
  queryArgs: [] as unknown[],
}));

vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(state.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: `u-${state.role}`, role: state.role } };
  }),
  teacherHomeworkScope: () => ({}),
}));

vi.mock("@/features/homework/submissions/queries", () => ({
  getSubmissionAnswers: vi.fn(async (...args: unknown[]) => {
    state.queryArgs.push(args);
    return state.answersView;
  }),
}));

vi.mock("@/lib/db", () => {
  type Where = Record<string, unknown>;
  function homeworkMatches(where: Where): boolean {
    const h = state.homework;
    return (
      h !== null &&
      where.id === h.id &&
      where.sessionId === 1 &&
      where.type === h.type
    );
  }
  function tx(pending: { op: string; args: unknown }[]) {
    return {
      homeworkSubmission: {
        updateMany: vi.fn(
          async (args: { where: Where & { updatedAt: Date } }) => {
            const { where } = args;
            const found = state.submissions.find(
              (s) =>
                s.id === where.id &&
                (where.homeworkId === undefined ||
                  where.homeworkId === state.homework?.id) &&
                s.updatedAt.getTime() === where.updatedAt.getTime(),
            );
            if (!found) return { count: 0 };
            pending.push({ op: "submission.updateMany", args });
            return { count: 1 };
          },
        ),
        findFirst: vi.fn(async ({ where }: { where: Where }) => {
          state.wheres.push(where);
          const submission = state.submissions.find((s) => s.id === where.id);
          if (!submission || !homeworkMatches(where.homework as Where)) {
            return null;
          }
          return {
            id: submission.id,
            updatedAt: submission.updatedAt,
            homework: {
              questions: state.answers.map((a) => ({
                questionId: a.questionId,
              })),
            },
            answers: state.answers.map((a) => ({
              id: a.id,
              questionId: a.questionId,
              mark: a.mark === null ? null : D(a.mark),
              question: { type: a.type, mark: D(a.questionMark) },
            })),
          };
        }),
        update: vi.fn(async (args: unknown) => {
          pending.push({ op: "submission.update", args });
          return {};
        }),
      },
      homeworkAnswer: {
        update: vi.fn(async (args: unknown) => {
          pending.push({ op: "answer.update", args });
          return {};
        }),
      },
    };
  }
  const prisma = {
    homework: {
      findFirst: vi.fn(async ({ where }: { where: Where }) => {
        state.wheres.push(where);
        return homeworkMatches(where) && state.homework
          ? { marks: D(state.homework.marks) }
          : null;
      }),
    },
    $transaction: vi.fn(
      async (fn: (client: ReturnType<typeof tx>) => Promise<unknown>) => {
        const pending: { op: string; args: unknown }[] = [];
        const result = await fn(tx(pending));
        state.committed.push(...pending);
        return result;
      },
    ),
  };
  return { prisma };
});

const { saveDocumentMarks, saveAnswerMarks, loadSubmissionAnswers } =
  await import("@/features/homework/submissions/actions");

const ops = () => state.committed.map((write) => write.op);
const row = (submissionId: number, mark: string) => ({
  submissionId,
  updatedAt: LOADED.toISOString(),
  mark,
});

function quiz(answers: Answer[]): void {
  state.homework = { id: 7, type: "QUIZ", marks: "12" };
  state.submissions = [{ id: 31, updatedAt: LOADED }];
  state.answers = answers;
}

const QUIZ_ANSWERS: Answer[] = [
  {
    id: 1,
    questionId: 11,
    mark: "2",
    type: "SINGLE_CHOICE",
    questionMark: "2",
  },
  { id: 2, questionId: 14, mark: null, type: "DESCRIPTIVE", questionMark: "5" },
  {
    id: 3,
    questionId: 15,
    mark: null,
    type: "FILE_SUBMISSION",
    questionMark: "5",
  },
];

beforeEach(() => {
  state.role = "teacher";
  state.homework = { id: 7, type: "DOCUMENTS", marks: "100" };
  state.submissions = [
    { id: 21, updatedAt: LOADED },
    { id: 22, updatedAt: LOADED },
  ];
  state.answers = [];
  state.wheres = [];
  state.committed = [];
  state.answersView = null;
  state.queryArgs = [];
});

describe("who may mark", () => {
  it("refuses a student before reading anything", async () => {
    state.role = "student";
    await expect(
      saveDocumentMarks(7, { rows: [row(21, "66")] }),
    ).rejects.toThrow("NEXT_REDIRECT");
    await expect(saveAnswerMarks(7, 31, {})).rejects.toThrow("NEXT_REDIRECT");
    await expect(loadSubmissionAnswers(7, 31)).rejects.toThrow("NEXT_REDIRECT");
    expect(state.wheres).toEqual([]);
    expect(state.queryArgs).toEqual([]);
  });

  it("lets admins mark as teachers do", async () => {
    state.role = "admin";
    const result = await saveDocumentMarks(7, { rows: [row(21, "66")] });
    expect(result).toEqual({ ok: true });
  });
});

describe("saveDocumentMarks", () => {
  it("saves the evaluated mark, who marked it and when", async () => {
    const result = await saveDocumentMarks(7, { rows: [row(21, "66")] });
    expect(result).toEqual({ ok: true });
    expect(state.wheres[0]).toMatchObject({
      id: 7,
      sessionId: 1,
      type: "DOCUMENTS",
    });
    const [write] = state.committed;
    expect(write?.op).toBe("submission.updateMany");
    const args = write?.args as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(args.where).toEqual({ id: 21, homeworkId: 7, updatedAt: LOADED });
    expect(String(args.data.evaluatedMark)).toBe("66");
    expect(args.data.evaluatedById).toBe("u-teacher");
    expect(args.data.evaluatedAt).toBeInstanceOf(Date);
    expect((args.data.updatedAt as Date).getTime()).toBeGreaterThan(
      LOADED.getTime(),
    );
  });

  it("clears a mark left blank", async () => {
    await saveDocumentMarks(7, { rows: [row(21, "")] });
    const args = state.committed[0]?.args as { data: Record<string, unknown> };
    expect(args.data).toMatchObject({
      evaluatedMark: null,
      evaluatedById: null,
      evaluatedAt: null,
    });
  });

  it("checks the marks against the homework's marks in the database", async () => {
    state.homework = { id: 7, type: "DOCUMENTS", marks: "50" };
    const result = await saveDocumentMarks(7, {
      rows: [row(21, "40"), row(22, "66")],
    });
    expect(result).toMatchObject({
      ok: false,
      error: "Marks can't be more than 50",
      fieldErrors: { "rows.1.mark": "Marks can't be more than 50" },
    });
    expect(ops()).toEqual([]);
  });

  it("refuses another session's, a quiz or an unknown homework", async () => {
    state.homework = { id: 7, type: "QUIZ", marks: "12" };
    expect(await saveDocumentMarks(7, { rows: [row(21, "5")] })).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(await saveDocumentMarks(8, { rows: [row(21, "5")] })).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(ops()).toEqual([]);
  });

  it("writes nothing when one row was saved by someone else meanwhile", async () => {
    state.submissions = [
      { id: 21, updatedAt: LOADED },
      { id: 22, updatedAt: new Date(LOADED.getTime() + 5) },
    ];
    const result = await saveDocumentMarks(7, {
      rows: [row(21, "66"), row(22, "70")],
    });
    expect(result).toMatchObject({ ok: false, code: "STALE" });
    expect(ops()).toEqual([]);
  });

  it("refuses a submission of another homework", async () => {
    state.submissions = [{ id: 21, updatedAt: LOADED }];
    const result = await saveDocumentMarks(7, { rows: [row(99, "66")] });
    expect(result).toMatchObject({ ok: false, code: "STALE" });
    expect(ops()).toEqual([]);
  });
});

describe("saveAnswerMarks", () => {
  const input = (q14: string, q15: string, at = LOADED.toISOString()) => ({
    updatedAt: at,
    marks: [
      { questionId: 14, mark: q14 },
      { questionId: 15, mark: q15 },
    ],
  });

  it("marks the hand-marked answers and sets the total", async () => {
    quiz(QUIZ_ANSWERS);
    const result = await saveAnswerMarks(7, 31, input("4", "5"));
    expect(result).toEqual({ ok: true });
    expect(state.wheres[0]).toMatchObject({
      id: 31,
      homework: { id: 7, sessionId: 1, type: "QUIZ" },
    });
    expect(ops()).toEqual([
      "submission.updateMany",
      "answer.update",
      "answer.update",
      "submission.update",
    ]);
    const answerMarks = state.committed
      .filter((write) => write.op === "answer.update")
      .map((write) => {
        const args = write.args as {
          where: { id: number };
          data: { mark: unknown };
        };
        return [args.where.id, String(args.data.mark)];
      });
    expect(answerMarks).toEqual([
      [2, "4"],
      [3, "5"],
    ]);
    const last = state.committed.at(-1)?.args as {
      data: Record<string, unknown>;
    };
    expect(String(last.data.evaluatedMark)).toBe("11");
    expect(last.data.evaluatedById).toBe("u-teacher");
  });

  it("leaves the evaluated marks empty while an answer is not marked", async () => {
    quiz(QUIZ_ANSWERS);
    await saveAnswerMarks(7, 31, input("4", ""));
    const last = state.committed.at(-1)?.args as {
      data: Record<string, unknown>;
    };
    expect(last.data).toMatchObject({
      evaluatedMark: null,
      evaluatedById: null,
      evaluatedAt: null,
    });
  });

  it("re-evaluates a marked quiz", async () => {
    quiz(QUIZ_ANSWERS.map((a) => ({ ...a, mark: a.mark ?? "5" })));
    await saveAnswerMarks(7, 31, input("3", "5"));
    const last = state.committed.at(-1)?.args as {
      data: Record<string, unknown>;
    };
    expect(String(last.data.evaluatedMark)).toBe("10");
  });

  it("checks each mark against its question's mark", async () => {
    quiz(QUIZ_ANSWERS);
    const result = await saveAnswerMarks(7, 31, input("6", "5"));
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { "marks.0.mark": "Marks can't be more than 5" },
    });
    expect(ops()).toEqual([]);
  });

  it("refuses an outdated page and a form that marks a choice answer", async () => {
    quiz(QUIZ_ANSWERS);
    const older = new Date(LOADED.getTime() - 1).toISOString();
    expect(await saveAnswerMarks(7, 31, input("4", "5", older))).toMatchObject({
      ok: false,
      code: "STALE",
    });
    expect(
      await saveAnswerMarks(7, 31, {
        updatedAt: LOADED.toISOString(),
        marks: [
          { questionId: 11, mark: "0" },
          { questionId: 14, mark: "4" },
        ],
      }),
    ).toMatchObject({ ok: false, code: "STALE" });
    expect(ops()).toEqual([]);
  });

  it("refuses a Documents homework and an unknown submission", async () => {
    quiz(QUIZ_ANSWERS);
    expect(await saveAnswerMarks(7, 99, input("4", "5"))).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    state.homework = { id: 7, type: "DOCUMENTS", marks: "100" };
    expect(await saveAnswerMarks(7, 31, input("4", "5"))).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(ops()).toEqual([]);
  });
});

describe("loadSubmissionAnswers", () => {
  it("reads in the working session, as the editor's role", async () => {
    state.answersView = { submissionId: 31, questions: [] };
    const result = await loadSubmissionAnswers(7, 31);
    expect(result).toEqual({ ok: true, data: state.answersView });
    expect(state.queryArgs).toEqual([["teacher", 7, 31, 1]]);
  });

  it("says when the submission is not there", async () => {
    expect(await loadSubmissionAnswers(7, 31)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(await loadSubmissionAnswers("x", 31)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});
