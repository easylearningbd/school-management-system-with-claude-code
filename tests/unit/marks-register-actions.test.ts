// A-24 Marks Register actions against an in-memory stand-in for the
// database: a create saves complete and Absent rows (blank ones are skipped)
// with totals computed on the server, whatever the client sends; a second
// create answers EXISTS with the first register's id, also when another save
// makes it between the check and the write (the unique index, P2002); a grid
// with wrong marks, no entered row, a student or part that isn't the grid's
// is refused with nothing written; an update from an outdated copy
// (updated_at) is refused, also when another save lands between the read
// and the write; an update replaces the entries; a delete takes them too;
// everything is the working session's.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/browser";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
  teacherMarksScope: vi.fn(() => ({})),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type Entry = {
  id: number;
  marksRegisterId: number;
  studentId: number;
  isAbsent: boolean;
  obtainedTotal: string;
};
type EntryPart = { entryId: number; examAssignPartId: number; mark: string };
type Register = {
  id: number;
  sessionId: number;
  examAssignId: number;
  updatedAt: Date;
};

const store = vi.hoisted(() => ({
  assign: {
    id: 5,
    sessionId: 1,
    classId: 3,
    sectionId: 4,
    examTypeId: 2,
    totalMark: "100",
    parts: [
      { id: 11, title: "Written", mark: "70" },
      { id: 12, title: "MCQ", mark: "30" },
    ],
  },
  students: [
    { id: 101, firstName: "Ann", lastName: "Able", admissionNo: "A101" },
    { id: 102, firstName: "Ben", lastName: "Best", admissionNo: "A102" },
    { id: 103, firstName: "Cat", lastName: "Cole", admissionNo: "A103" },
  ],
  register: null as Register | null,
  /** A register another editor committed: a rollback here keeps it. */
  externalRegister: false,
  entries: [] as Entry[],
  entryParts: [] as EntryPart[],
  nextId: 1000,
  /** Another editor's save landing just before this write. */
  beforeCreate: null as null | (() => void),
  beforeTouch: null as null | (() => void),
}));

const db = vi.hoisted(() => {
  async function uniqueError(index: string) {
    const { Prisma: P } = await import("@/generated/prisma/client");
    return new P.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.1",
      meta: {
        driverAdapterError: {
          name: "DriverAdapterError",
          cause: { kind: "UniqueConstraintViolation", constraint: { index } },
        },
      },
    });
  }
  const D = async (value: string) => {
    const { Prisma: P } = await import("@/generated/prisma/browser");
    return new P.Decimal(value);
  };
  async function shapedAssign() {
    const a = store.assign;
    return {
      id: a.id,
      sessionId: a.sessionId,
      classId: a.classId,
      sectionId: a.sectionId,
      examTypeId: a.examTypeId,
      totalMark: await D(a.totalMark),
      examType: { name: "ZZ Test Exam" },
      class: { name: "ZZ Class" },
      section: { name: "ZZ A" },
      subject: { name: "ZZ Sub 1" },
      parts: await Promise.all(
        a.parts.map(async (p) => ({ ...p, mark: await D(p.mark) })),
      ),
      marksRegister: store.register ? { id: store.register.id } : null,
    };
  }
  const prisma = {
    examAssign: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        where.id === store.assign.id &&
        where.sessionId === store.assign.sessionId
          ? shapedAssign()
          : null,
      ),
    },
    studentEnrollment: {
      findMany: vi.fn(async () =>
        store.students.map((student) => ({ student })),
      ),
    },
    marksRegister: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { sessionId: number; examAssignId: number };
        }) => {
          store.beforeCreate?.();
          if (store.register)
            throw await uniqueError("uq_marks_register_assign");
          store.register = {
            id: ++store.nextId,
            ...data,
            updatedAt: new Date("2026-12-18T05:00:00.000Z"),
          };
          return { id: store.register.id };
        },
      ),
      findFirst: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) => {
          const r = store.register;
          if (!r || where.id !== r.id || where.sessionId !== r.sessionId)
            return null;
          return {
            id: r.id,
            updatedAt: r.updatedAt,
            examAssign: await shapedAssign(),
            entries: store.entries
              .filter((e) => e.marksRegisterId === r.id)
              .map((e) => ({ studentId: e.studentId })),
          };
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: number; updatedAt: Date };
          data: { updatedAt: Date };
        }) => {
          store.beforeTouch?.();
          const r = store.register;
          if (!r || r.id !== where.id) return { count: 0 };
          if (r.updatedAt.getTime() !== where.updatedAt.getTime()) {
            return { count: 0 };
          }
          r.updatedAt = data.updatedAt;
          return { count: 1 };
        },
      ),
      delete: vi.fn(async () => {
        store.register = null;
        return {};
      }),
    },
    marksRegisterEntry: {
      createMany: vi.fn(async ({ data }: { data: Omit<Entry, "id">[] }) => {
        for (const row of data)
          store.entries.push({ id: ++store.nextId, ...row });
        return { count: data.length };
      }),
      findMany: vi.fn(
        async ({ where }: { where: { marksRegisterId: number } }) =>
          store.entries.filter(
            (e) => e.marksRegisterId === where.marksRegisterId,
          ),
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: { marksRegisterId: number } }) => {
          store.entries = store.entries.filter(
            (e) => e.marksRegisterId !== where.marksRegisterId,
          );
          return {};
        },
      ),
    },
    marksRegisterEntryPart: {
      createMany: vi.fn(async ({ data }: { data: EntryPart[] }) => {
        store.entryParts.push(...data);
        return { count: data.length };
      }),
      deleteMany: vi.fn(
        async ({
          where,
        }: {
          where: { entry: { marksRegisterId: number } };
        }) => {
          const ids = new Set(
            store.entries
              .filter((e) => e.marksRegisterId === where.entry.marksRegisterId)
              .map((e) => e.id),
          );
          store.entryParts = store.entryParts.filter(
            (p) => !ids.has(p.entryId),
          );
          return {};
        },
      ),
    },
    /** One transaction: everything it wrote is undone when it throws. */
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) => {
      const saved = {
        register: store.register ? { ...store.register } : null,
        entries: store.entries.map((e) => ({ ...e })),
        entryParts: store.entryParts.map((p) => ({ ...p })),
      };
      try {
        return await work(prisma);
      } catch (error) {
        if (!store.externalRegister) store.register = saved.register;
        store.entries = saved.entries;
        store.entryParts = saved.entryParts;
        throw error;
      }
    }),
  };
  return prisma;
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const actions = await import("@/features/examination/marks-register/actions");
const { MARKS_REGISTER_MESSAGES: M } =
  await import("@/features/examination/marks-register/rules");

function row(studentId: number, written: string, mcq: string, absent = false) {
  return {
    studentId,
    absent,
    marks: [
      { partId: 11, mark: written },
      { partId: 12, mark: mcq },
    ],
  };
}

function createInput(rows: ReturnType<typeof row>[]) {
  return {
    classId: "3",
    sectionId: "4",
    examTypeId: "2",
    examAssignId: "5",
    rows,
  };
}

const THREE = [row(101, "60", "25"), row(102, "", "", true), row(103, "", "")];

function seedRegister(updatedAt = "2026-12-18T05:00:00.000Z"): Register {
  store.register = {
    id: 50,
    sessionId: 1,
    examAssignId: 5,
    updatedAt: new Date(updatedAt),
  };
  return store.register;
}

beforeEach(() => {
  vi.clearAllMocks();
  store.register = null;
  store.externalRegister = false;
  store.entries = [];
  store.entryParts = [];
  store.beforeCreate = null;
  store.beforeTouch = null;
});

describe("createMarksRegister", () => {
  it("saves complete and Absent rows; blank ones are not saved", async () => {
    const result = await actions.createMarksRegister(createInput(THREE));
    expect(result.ok).toBe(true);
    expect(store.register?.sessionId).toBe(1);
    expect(
      store.entries.map((e) => [e.studentId, e.isAbsent, e.obtainedTotal]),
    ).toEqual([
      [101, false, "85.00"],
      [102, true, "0.00"],
    ]);
    const ann = store.entries.find((e) => e.studentId === 101);
    expect(
      store.entryParts
        .filter((p) => p.entryId === ann?.id)
        .map((p) => [p.examAssignPartId, p.mark]),
    ).toEqual([
      [11, "60.00"],
      [12, "25.00"],
    ]);
  });

  it("computes obtained_total itself, ignoring the client's", async () => {
    const tampered = createInput([
      { ...row(101, "33.5", "0.25"), obtainedTotal: "999" } as ReturnType<
        typeof row
      >,
    ]);
    expect((await actions.createMarksRegister(tampered)).ok).toBe(true);
    expect(store.entries[0]?.obtainedTotal).toBe("33.75");
  });

  it("answers EXISTS with the register's id when the assign has one", async () => {
    seedRegister();
    const result = await actions.createMarksRegister(createInput(THREE));
    expect(result).toMatchObject({
      ok: false,
      code: "EXISTS",
      existingId: 50,
      error: M.alreadyEntered("ZZ Sub 1"),
    });
    expect(db.marksRegister.create).not.toHaveBeenCalled();
  });

  it("answers EXISTS when another save made it first (the unique index)", async () => {
    store.beforeCreate = () => {
      store.beforeCreate = null;
      store.externalRegister = true;
      store.register = {
        id: 77,
        sessionId: 1,
        examAssignId: 5,
        updatedAt: new Date(),
      };
    };
    const result = await actions.createMarksRegister(createInput(THREE));
    expect(result).toMatchObject({ ok: false, code: "EXISTS", existingId: 77 });
    expect(store.entries).toEqual([]);
  });

  it("refuses wrong marks under their inputs, writing nothing", async () => {
    const result = await actions.createMarksRegister(
      createInput([
        row(101, "71", "25"),
        row(102, "60", "30.5"),
        row(103, "", "10"),
      ]),
    );
    expect(result).toMatchObject({
      ok: false,
      error: "Fix the marks of 3 students",
      fieldErrors: {
        "rows.0.marks.0.mark": "Written can't be more than 70",
        "rows.1.marks.1.mark": "MCQ can't be more than 30",
        "rows.2.marks.0.mark": M.markRequired,
      },
    });
    expect(store.register).toBeNull();
  });

  it("needs one entered student", async () => {
    const result = await actions.createMarksRegister(
      createInput([row(101, "", ""), row(102, "", "")]),
    );
    expect(result).toMatchObject({ ok: false, error: M.noneEntered });
    expect(store.register).toBeNull();
  });

  it("refuses a student or a part that isn't the grid's", async () => {
    const stranger = await actions.createMarksRegister(
      createInput([row(999, "60", "25")]),
    );
    expect(stranger).toMatchObject({ ok: false, error: M.gridChanged });
    const twice = await actions.createMarksRegister(
      createInput([row(101, "60", "25"), row(101, "1", "1")]),
    );
    expect(twice).toMatchObject({ ok: false, error: M.gridChanged });
    const otherPart = await actions.createMarksRegister(
      createInput([
        {
          studentId: 101,
          absent: false,
          marks: [
            { partId: 99, mark: "1" },
            { partId: 12, mark: "2" },
          ],
        },
      ]),
    );
    expect(otherPart).toMatchObject({ ok: false, error: M.gridChanged });
    expect(store.register).toBeNull();
  });

  it("refuses an assign of another session or choices that aren't the assign's", async () => {
    store.assign.sessionId = 2;
    const gone = await actions.createMarksRegister(createInput(THREE));
    expect(gone).toMatchObject({ ok: false, code: "NOT_FOUND" });
    store.assign.sessionId = 1;
    const other = await actions.createMarksRegister({
      ...createInput(THREE),
      sectionId: "9",
    });
    expect(other).toMatchObject({ ok: false, error: M.gridChanged });
    expect(store.register).toBeNull();
  });

  it("asks for the four choices", async () => {
    const result = await actions.createMarksRegister({
      classId: "",
      sectionId: "",
      examTypeId: "",
      examAssignId: "",
      rows: [],
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        classId: M.classRequired,
        sectionId: M.sectionRequired,
        examTypeId: M.examTypeRequired,
        examAssignId: M.subjectRequired,
      },
    });
  });
});

describe("updateMarksRegister", () => {
  it("replaces the entries and moves updated_at on", async () => {
    const r = seedRegister();
    store.entries = [
      {
        id: 1,
        marksRegisterId: 50,
        studentId: 101,
        isAbsent: true,
        obtainedTotal: "0.00",
      },
    ];
    const result = await actions.updateMarksRegister(50, {
      updatedAt: r.updatedAt.toISOString(),
      rows: [row(101, "60", "25"), row(103, "70", "30")],
    });
    expect(result.ok).toBe(true);
    expect(
      store.entries.map((e) => [e.studentId, e.isAbsent, e.obtainedTotal]),
    ).toEqual([
      [101, false, "85.00"],
      [103, false, "100.00"],
    ]);
    expect(store.register?.updatedAt.getTime()).toBeGreaterThan(
      new Date("2026-12-18T05:00:00.000Z").getTime(),
    );
  });

  it("refuses an outdated copy and saves nothing", async () => {
    seedRegister("2026-12-18T05:00:00.500Z");
    store.entries = [
      {
        id: 1,
        marksRegisterId: 50,
        studentId: 101,
        isAbsent: true,
        obtainedTotal: "0.00",
      },
    ];
    const result = await actions.updateMarksRegister(50, {
      updatedAt: "2026-12-18T05:00:00.000Z",
      rows: [row(101, "60", "25")],
    });
    expect(result).toMatchObject({ ok: false, code: "STALE", error: M.stale });
    expect(store.entries).toEqual([
      {
        id: 1,
        marksRegisterId: 50,
        studentId: 101,
        isAbsent: true,
        obtainedTotal: "0.00",
      },
    ]);
  });

  it("refuses when another save lands between the read and the write", async () => {
    const r = seedRegister();
    store.beforeTouch = () => {
      if (store.register) {
        store.register.updatedAt = new Date("2026-12-18T05:01:00.000Z");
      }
    };
    const result = await actions.updateMarksRegister(50, {
      updatedAt: r.updatedAt.toISOString(),
      rows: [row(101, "60", "25")],
    });
    expect(result).toMatchObject({ ok: false, code: "STALE" });
    expect(store.entries).toEqual([]);
  });

  it("keeps a student with marks who left the class in the grid", async () => {
    const r = seedRegister();
    store.entries = [
      {
        id: 1,
        marksRegisterId: 50,
        studentId: 104,
        isAbsent: true,
        obtainedTotal: "0.00",
      },
    ];
    const result = await actions.updateMarksRegister(50, {
      updatedAt: r.updatedAt.toISOString(),
      rows: [row(104, "10", "10"), row(101, "", "")],
    });
    expect(result.ok).toBe(true);
    expect(store.entries.map((e) => e.studentId)).toEqual([104]);
  });

  it("an unknown register is gone", async () => {
    const result = await actions.updateMarksRegister(50, {
      updatedAt: new Date().toISOString(),
      rows: [row(101, "60", "25")],
    });
    expect(result).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("deleteMarksRegister", () => {
  it("deletes the marks, the entries and the register", async () => {
    seedRegister();
    store.entries = [
      {
        id: 1,
        marksRegisterId: 50,
        studentId: 101,
        isAbsent: false,
        obtainedTotal: "85.00",
      },
    ];
    store.entryParts = [{ entryId: 1, examAssignPartId: 11, mark: "60.00" }];
    expect((await actions.deleteMarksRegister(50)).ok).toBe(true);
    expect(store.register).toBeNull();
    expect(store.entries).toEqual([]);
    expect(store.entryParts).toEqual([]);
  });

  it("another session's register is not found", async () => {
    seedRegister();
    if (store.register) store.register.sessionId = 2;
    const result = await actions.deleteMarksRegister(50);
    expect(result).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(store.register).not.toBeNull();
  });
});

// The Decimal of the browser build is what the rules compute with.
it("uses Decimal, not floats", () => {
  expect(new Prisma.Decimal("0.1").plus("0.2").toFixed(2)).toBe("0.30");
});
