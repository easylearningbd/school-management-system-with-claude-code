// A-26/A-27 Homework actions against an in-memory stand-in for the
// database: a student is refused before anything is read; a Documents
// homework saves its typed marks, a quiz the sum of its questions (whatever
// the form sends); a subject outside the active Subject Assign, an inactive
// question or a bad file is refused with nothing written and the stored
// file removed; a homework with submissions keeps its class, subject, type,
// marks and questions but its dates, description, document and status can
// change; a delete with submissions is refused, also by the foreign key.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/browser";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type Role = "admin" | "teacher" | "student";
type HomeworkState = {
  classId: number;
  sectionId: number;
  subjectId: number;
  type: "DOCUMENTS" | "QUIZ";
  marks: string;
  questionIds: number[];
  documentFile: { id: number; storageKey: string } | null;
  submissions: number;
};

const state = vi.hoisted(() => ({
  role: "admin" as Role,
  assigned: true,
  questions: [
    { id: 1, mark: "2", status: "ACTIVE", groupStatus: "ACTIVE" },
    { id: 2, mark: "2", status: "ACTIVE", groupStatus: "ACTIVE" },
    { id: 3, mark: "1", status: "ACTIVE", groupStatus: "ACTIVE" },
    { id: 4, mark: "5", status: "ACTIVE", groupStatus: "ACTIVE" },
    { id: 5, mark: "5", status: "ACTIVE", groupStatus: "ACTIVE" },
    { id: 6, mark: "5", status: "INACTIVE", groupStatus: "ACTIVE" },
  ],
  homework: null as HomeworkState | null,
  /** The delete's foreign key refuses it (a submission made meanwhile). */
  deleteRefused: false,
  writes: [] as { op: string; args: unknown }[],
}));

vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(state.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: "u-editor", role: state.role } };
  }),
  teacherHomeworkScope: vi.fn(() => ({})),
}));

vi.mock("@/lib/uploads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/uploads")>()),
  storeFiles: vi.fn(
    async (
      files: { mimeType: string; originalName: string; bytes: Uint8Array }[],
    ) =>
      files.map((file, index) => ({
        storageKey: `stored-${index}.pdf`,
        mimeType: file.mimeType,
        originalName: file.originalName,
        sizeBytes: file.bytes.byteLength,
      })),
  ),
  createFileRow: vi.fn(async () => 900),
  removeStoredFiles: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => {
  const D = (value: string) => new Prisma.Decimal(value);
  const write = (op: string) => async (args: unknown) => {
    state.writes.push({ op, args });
    return { id: 77, count: 1 };
  };
  const prisma = {
    schoolClass: {
      findUnique: vi.fn(async () => ({
        name: "Three",
        status: "ACTIVE",
        classSetup: { status: "ACTIVE", sections: [{ sectionId: 4 }] },
      })),
    },
    section: { findUnique: vi.fn(async () => ({ name: "A" })) },
    subject: { findUnique: vi.fn(async () => ({ name: "English" })) },
    subjectAssign: {
      findFirst: vi.fn(async () => (state.assigned ? { id: 1 } : null)),
    },
    question: {
      findMany: vi.fn(async ({ where }: { where: { id: { in: number[] } } }) =>
        state.questions
          .filter((q) => where.id.in.includes(q.id))
          .map((q) => ({
            id: q.id,
            mark: D(q.mark),
            status: q.status,
            questionGroup: { status: q.groupStatus },
          })),
      ),
    },
    homework: {
      create: write("homework.create"),
      update: write("homework.update"),
      delete: vi.fn(async (args: unknown) => {
        if (state.deleteRefused) {
          const { Prisma: P } = await import("@/generated/prisma/client");
          throw new P.PrismaClientKnownRequestError("Foreign key", {
            code: "P2003",
            clientVersion: "7.10.1",
          });
        }
        state.writes.push({ op: "homework.delete", args });
        return { id: 77 };
      }),
      // What update and delete select, together.
      findFirst: vi.fn(async () => {
        const h = state.homework;
        if (!h) return null;
        return {
          classId: h.classId,
          sectionId: h.sectionId,
          subjectId: h.subjectId,
          type: h.type,
          marks: D(h.marks),
          documentFile: h.documentFile,
          questions: h.questionIds.map((questionId) => ({ questionId })),
          _count: { submissions: h.submissions },
        };
      }),
    },
    // The update's row lock (SELECT … FOR UPDATE): reads, writes nothing.
    $queryRaw: vi.fn(async () => []),
    homeworkQuestion: {
      deleteMany: write("homeworkQuestion.deleteMany"),
      createMany: write("homeworkQuestion.createMany"),
    },
    uploadedFile: { delete: write("uploadedFile.delete") },
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) =>
      work(prisma),
    ),
  };
  return { prisma };
});

const { createHomework, updateHomework, deleteHomework } =
  await import("@/features/homework/homework/actions");
const { prisma } = await import("@/lib/db");
const uploads = await import("@/lib/uploads");
const { HOMEWORK_MESSAGES: H } = await import("@/features/homework/rules");

const DOCUMENTS = {
  classId: "3",
  sectionId: "4",
  subjectId: "8",
  type: "DOCUMENTS",
  marks: "100",
  status: "ACTIVE",
  date: "2026-12-08",
  submissionDate: "2026-12-15",
  description: "  Read chapter 2.  ",
};

function form(
  values: Record<string, string>,
  extra: { questionIds?: number[]; document?: File } = {},
): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  for (const id of extra.questionIds ?? []) {
    data.append("questionIds", String(id));
  }
  if (extra.document) data.append("document", extra.document);
  return data;
}

function pdf(bytes: number, name = "notes.pdf"): File {
  const body = new Uint8Array(bytes);
  body.set(new TextEncoder().encode("%PDF-1.4\n"));
  return new File([body], name, { type: "application/pdf" });
}

const ops = () => state.writes.map((write) => write.op);
const argsOf = (op: string) =>
  state.writes.find((write) => write.op === op)?.args as {
    data: Record<string, unknown>;
  };

beforeEach(() => {
  state.role = "admin";
  state.assigned = true;
  state.homework = null;
  state.deleteRefused = false;
  state.writes = [];
  vi.clearAllMocks();
});

describe("editor actions refuse a student", () => {
  it("before anything is read or written", async () => {
    state.role = "student";
    state.homework = {
      classId: 3,
      sectionId: 4,
      subjectId: 8,
      type: "DOCUMENTS",
      marks: "100",
      questionIds: [],
      documentFile: null,
      submissions: 0,
    };
    await expect(createHomework(form(DOCUMENTS))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    await expect(updateHomework(77, form(DOCUMENTS))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    await expect(deleteHomework(77)).rejects.toThrow("NEXT_REDIRECT");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(ops()).toEqual([]);
  });

  it("a teacher may, like an admin (OQ-10)", async () => {
    state.role = "teacher";
    expect(await createHomework(form(DOCUMENTS))).toEqual({
      ok: true,
      data: { id: 77 },
    });
  });
});

describe("createHomework", () => {
  it("saves a Documents homework with its typed marks", async () => {
    expect(await createHomework(form(DOCUMENTS))).toEqual({
      ok: true,
      data: { id: 77 },
    });
    const { data } = argsOf("homework.create");
    expect(data).toMatchObject({
      sessionId: 1,
      classId: 3,
      sectionId: 4,
      subjectId: 8,
      type: "DOCUMENTS",
      marks: "100.00",
      status: "ACTIVE",
      date: new Date("2026-12-08T00:00:00.000Z"),
      submissionDate: new Date("2026-12-15T00:00:00.000Z"),
      description: "Read chapter 2.",
      documentFileId: null,
      createdById: "u-editor",
      updatedById: "u-editor",
      questions: { create: [] },
    });
  });

  it("gives a quiz the sum of its questions, whatever marks are sent", async () => {
    const result = await createHomework(
      form(
        { ...DOCUMENTS, type: "QUIZ", marks: "999" },
        {
          questionIds: [4, 1, 2, 3, 5],
        },
      ),
    );
    expect(result.ok).toBe(true);
    expect(argsOf("homework.create").data).toMatchObject({
      type: "QUIZ",
      marks: "15.00",
      // In the order they were ticked.
      questions: {
        create: [
          { questionId: 4, sortOrder: 1 },
          { questionId: 1, sortOrder: 2 },
          { questionId: 2, sortOrder: 3 },
          { questionId: 3, sortOrder: 4 },
          { questionId: 5, sortOrder: 5 },
        ],
      },
    });
  });

  it("refuses a quiz without questions, or with an inactive one", async () => {
    const none = await createHomework(form({ ...DOCUMENTS, type: "QUIZ" }));
    expect(none).toMatchObject({
      ok: false,
      fieldErrors: { questionIds: H.questionsRequired },
    });
    const inactive = await createHomework(
      form({ ...DOCUMENTS, type: "QUIZ" }, { questionIds: [1, 6] }),
    );
    expect(inactive).toMatchObject({
      ok: false,
      fieldErrors: { questionIds: H.questionGone },
    });
    expect(ops()).toEqual([]);
  });

  it("refuses a subject outside the class-section's active Subject Assign", async () => {
    state.assigned = false;
    expect(await createHomework(form(DOCUMENTS))).toMatchObject({
      ok: false,
      fieldErrors: {
        subjectId: "English is not in the active Subject Assign of Three (A).",
      },
    });
    expect(ops()).toEqual([]);
  });

  it("checks the form: marks, dates (BR-H2), description", async () => {
    expect(
      await createHomework(
        form({
          ...DOCUMENTS,
          marks: "0",
          submissionDate: "2026-12-07",
          description: "x".repeat(5001),
        }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        marks: H.marksInvalid,
        submissionDate: H.submissionBeforeDate,
        description: H.descriptionTooLong,
      },
    });
    expect(
      await createHomework(form({ ...DOCUMENTS, date: "", marks: "12.505" })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { date: H.dateRequired, marks: H.marksDecimals },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("stores a 1 MB PDF with the homework", async () => {
    const result = await createHomework(
      form(DOCUMENTS, { document: pdf(1024 * 1024) }),
    );
    expect(result.ok).toBe(true);
    expect(uploads.storeFiles).toHaveBeenCalledTimes(1);
    expect(argsOf("homework.create").data.documentFileId).toBe(900);
    expect(uploads.removeStoredFiles).not.toHaveBeenCalled();
  });

  it("refuses a 6 MB file and an .exe renamed .pdf; stores nothing", async () => {
    expect(
      await createHomework(form(DOCUMENTS, { document: pdf(6 * 1024 * 1024) })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { document: "Document must be 5 MB or smaller" },
    });
    const exe = new File(
      [new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])],
      "virus.pdf",
      { type: "application/pdf" },
    );
    expect(
      await createHomework(form(DOCUMENTS, { document: exe })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { document: expect.any(String) },
    });
    expect(uploads.storeFiles).not.toHaveBeenCalled();
    expect(ops()).toEqual([]);
  });

  it("removes the stored file when the save is refused", async () => {
    state.assigned = false;
    await createHomework(form(DOCUMENTS, { document: pdf(2048) }));
    expect(uploads.removeStoredFiles).toHaveBeenCalledWith([
      expect.objectContaining({ storageKey: "stored-0.pdf" }),
    ]);
  });
});

describe("updateHomework", () => {
  const saved: HomeworkState = {
    classId: 3,
    sectionId: 4,
    subjectId: 8,
    type: "QUIZ",
    marks: "15",
    questionIds: [1, 2, 3, 4, 5],
    documentFile: { id: 50, storageKey: "old.pdf" },
    submissions: 0,
  };
  const quiz = { ...DOCUMENTS, type: "QUIZ", marks: "15" };

  it("replaces the questions and the document of a homework without submissions", async () => {
    state.homework = { ...saved };
    const result = await updateHomework(
      77,
      form(quiz, { questionIds: [1, 2], document: pdf(2048) }),
    );
    expect(result).toEqual({ ok: true, data: { id: 77 } });
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
    expect(ops()).toEqual([
      "homework.update",
      "homeworkQuestion.deleteMany",
      "homeworkQuestion.createMany",
      "uploadedFile.delete",
    ]);
    expect(argsOf("homework.update").data).toMatchObject({
      updatedById: "u-editor",
      marks: "4.00",
      documentFileId: 900,
    });
    // After the commit: the old document's file.
    expect(uploads.removeStoredFiles).toHaveBeenCalledWith([
      { id: 50, storageKey: "old.pdf" },
    ]);
  });

  it("keeps an inactive question the homework already has", async () => {
    state.homework = { ...saved, questionIds: [1, 6], marks: "7" };
    const result = await updateHomework(
      77,
      form(quiz, { questionIds: [1, 6] }),
    );
    expect(result.ok).toBe(true);
    expect(argsOf("homework.update").data.marks).toBe("7.00");
  });

  it("with submissions: refuses another class, subject, type, marks or questions", async () => {
    state.homework = { ...saved, submissions: 2 };
    for (const [values, ids] of [
      [{ ...quiz, subjectId: "9" }, [1, 2, 3, 4, 5]],
      [{ ...DOCUMENTS, marks: "15" }, []],
      [quiz, [1, 2, 3, 4]],
      [{ ...quiz, classId: "5", sectionId: "6" }, [1, 2, 3, 4, 5]],
    ] as const) {
      state.writes = [];
      expect(
        await updateHomework(77, form(values, { questionIds: [...ids] })),
      ).toEqual({ ok: false, error: H.locked, code: "STALE" });
      // Refused: nothing written, not even who tried.
      expect(ops()).toEqual([]);
    }
  });

  it("with submissions: still changes its dates, description, document and status", async () => {
    state.homework = { ...saved, submissions: 2 };
    const result = await updateHomework(
      77,
      form(
        {
          ...quiz,
          status: "INACTIVE",
          date: "2026-12-09",
          submissionDate: "2026-12-20",
          description: "New",
          removeDocument: "true",
        },
        { questionIds: [5, 4, 3, 2, 1] },
      ),
    );
    expect(result.ok).toBe(true);
    expect(argsOf("homework.update").data).toEqual({
      updatedById: "u-editor",
      status: "INACTIVE",
      date: new Date("2026-12-09T00:00:00.000Z"),
      submissionDate: new Date("2026-12-20T00:00:00.000Z"),
      description: "New",
      documentFileId: null,
    });
    expect(ops()).not.toContain("homeworkQuestion.deleteMany");
    expect(ops()).toContain("uploadedFile.delete");
  });

  it("an unknown homework (or another session's) is gone", async () => {
    expect(await updateHomework(77, form(DOCUMENTS))).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("deleteHomework", () => {
  const saved: HomeworkState = {
    classId: 3,
    sectionId: 4,
    subjectId: 8,
    type: "DOCUMENTS",
    marks: "100",
    questionIds: [],
    documentFile: { id: 50, storageKey: "old.pdf" },
    submissions: 0,
  };

  it("deletes its questions, itself and its document; the file after the commit", async () => {
    state.homework = { ...saved };
    expect(await deleteHomework(77)).toEqual({ ok: true });
    expect(ops()).toEqual([
      "homeworkQuestion.deleteMany",
      "homework.delete",
      "uploadedFile.delete",
    ]);
    expect(uploads.removeStoredFiles).toHaveBeenCalledWith([
      { id: 50, storageKey: "old.pdf" },
    ]);
  });

  it("refuses a homework with submissions, by the check and by the foreign key", async () => {
    state.homework = { ...saved, submissions: 1 };
    const refused = {
      ok: false,
      error: H.hasSubmissions,
      code: "IN_USE",
    };
    expect(await deleteHomework(77)).toEqual(refused);
    state.homework = { ...saved };
    state.deleteRefused = true;
    expect(await deleteHomework(77)).toEqual(refused);
    expect(uploads.removeStoredFiles).not.toHaveBeenCalled();
  });
});
