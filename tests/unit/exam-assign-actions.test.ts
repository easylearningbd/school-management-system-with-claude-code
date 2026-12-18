// A-21/A-22 Exam Assign actions against an in-memory stand-in for the
// database: a save makes one assign per exam type x section x subject with
// its parts and a Decimal total, all or nothing; any combination assigned
// already refuses the whole save and is named (BR-E2), also when another
// save makes it between the check and the write (the unique index, P2002);
// the subjects offered are those of every ticked section's Subject Assign;
// an edit replaces the parts and the total; a delete takes the parts too;
// an assign with a marks register (A-24) can be neither edited nor deleted,
// also when the register is made between the check and the write (the
// foreign key, P2003); everything is the working session's.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type Status = "ACTIVE" | "INACTIVE";
type Assign = {
  id: number;
  sessionId: number;
  examTypeId: number;
  classId: number;
  sectionId: number;
  subjectId: number;
  totalMark: string;
};
type Part = {
  id: number;
  examAssignId: number;
  title: string;
  mark: string;
  sortOrder: number;
};
type Where = Record<string, unknown>;

const store = vi.hoisted(() => ({
  examTypes: [] as { id: number; name: string; status: Status }[],
  classes: [] as {
    id: number;
    name: string;
    status: Status;
    setupStatus: Status;
    linked: number[];
  }[],
  sections: [] as { id: number; name: string; status: Status }[],
  subjects: [] as { id: number; name: string; status: Status }[],
  subjectAssigns: [] as {
    sessionId: number;
    classId: number;
    sectionId: number;
    status: Status;
    subjectIds: number[];
  }[],
  assigns: [] as Assign[],
  parts: [] as Part[],
  nextId: 1,
  /** Another admin's save landing between the check and this write. */
  beforeWrite: null as null | (() => void),
  /** The assigns that have a marks register (A-24). */
  registers: [] as number[],
  /** A marks register made between the check and the write. */
  registerMeanwhile: null as number | null,
}));

const db = vi.hoisted(() => {
  /** Ids of the rows another admin wrote: committed, whatever happens here. */
  const external = new Set<number>();
  /** Prisma's `where` for the plain fields the actions use, with `in`. */
  function matches(row: Record<string, unknown>, where: Where): boolean {
    return Object.entries(where).every(([key, wanted]) => {
      const value = row[key];
      if (wanted !== null && typeof wanted === "object" && "in" in wanted) {
        return (wanted as { in: unknown[] }).in.includes(value);
      }
      return value === wanted;
    });
  }
  const key = (a: Omit<Assign, "id" | "totalMark">) =>
    `${a.sessionId}|${a.examTypeId}|${a.classId}|${a.sectionId}|${a.subjectId}`;
  /** What MariaDB does: refuse a row uq_exam_assign already has. */
  async function guard(row: Omit<Assign, "id">) {
    if (!store.assigns.some((a) => key(a) === key(row))) return;
    const { Prisma: P } = await import("@/generated/prisma/client");
    throw new P.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.1",
      meta: {
        driverAdapterError: {
          name: "DriverAdapterError",
          cause: {
            originalCode: "1062",
            kind: "UniqueConstraintViolation",
            constraint: { index: "uq_exam_assign" },
          },
        },
      },
    });
  }
  /** What MariaDB does: refuse a delete a foreign key still points at. */
  async function foreignKey(constraint: string): Promise<never> {
    const { Prisma: P } = await import("@/generated/prisma/client");
    throw new P.PrismaClientKnownRequestError("Foreign key constraint failed", {
      code: "P2003",
      clientVersion: "7.10.1",
      meta: { constraint },
    });
  }
  const byId = <T extends { id: number }>(rows: T[], where: Where) =>
    rows.filter((row) => matches(row, where));

  const prisma = {
    examType: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        byId(store.examTypes, where),
      ),
    },
    schoolClass: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const found = store.classes.find((c) => c.id === where.id);
        if (!found) return null;
        return {
          name: found.name,
          status: found.status,
          classSetup: {
            status: found.setupStatus,
            sections: found.linked.map((sectionId) => ({ sectionId })),
          },
        };
      }),
    },
    section: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        byId(store.sections, where),
      ),
    },
    subject: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        byId(store.subjects, where),
      ),
    },
    subjectAssign: {
      findMany: vi.fn(
        async ({
          where,
          select,
        }: {
          where: Where;
          select: { items: { where?: unknown } };
        }) =>
          store.subjectAssigns
            .filter((a) => matches(a, where))
            .map((a) => ({
              sectionId: a.sectionId,
              items: a.subjectIds
                .map((id) => store.subjects.find((s) => s.id === id))
                .filter((s) => s !== undefined)
                // getAssignableSubjects asks for active subjects only.
                .filter((s) => !select.items.where || s.status === "ACTIVE")
                .map((s) => ({
                  subjectId: s.id,
                  subject: { id: s.id, name: s.name },
                })),
            })),
      ),
    },
    examAssign: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        store.assigns.filter((a) => matches(a, where)),
      ),
      findFirst: vi.fn(async ({ where }: { where: Where }) => {
        const found = store.assigns.find((a) => matches(a, where));
        if (!found) return null;
        const subject = store.subjects.find((s) => s.id === found.subjectId);
        return {
          id: found.id,
          subject: { name: subject?.name ?? "?" },
          marksRegister: store.registers.includes(found.id) ? { id: 1 } : null,
        };
      }),
      createMany: vi.fn(async ({ data }: { data: Omit<Assign, "id">[] }) => {
        const write = store.beforeWrite;
        store.beforeWrite = null;
        write?.();
        for (const row of data) {
          await guard(row);
          store.assigns.push({ id: store.nextId++, ...row });
        }
        return { count: data.length };
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: number };
          data: { totalMark: string };
        }) => {
          const found = store.assigns.find((a) => a.id === where.id);
          if (!found) throw new Error("not found");
          found.totalMark = data.totalMark;
          return found;
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: number } }) => {
        // ON DELETE RESTRICT: its parts must be gone first.
        if (store.parts.some((p) => p.examAssignId === where.id)) {
          throw new Error("foreign key: parts remain");
        }
        store.assigns = store.assigns.filter((a) => a.id !== where.id);
        return { id: where.id };
      }),
    },
    examAssignPart: {
      createMany: vi.fn(async ({ data }: { data: Omit<Part, "id">[] }) => {
        for (const row of data) {
          const same = store.parts.some(
            (p) =>
              p.examAssignId === row.examAssignId &&
              p.title.toLowerCase() === row.title.toLowerCase(),
          );
          if (same) throw new Error("uq_exam_assign_part_title");
          store.parts.push({ id: store.nextId++, ...row });
        }
        return { count: data.length };
      }),
      deleteMany: vi.fn(
        async ({ where }: { where: { examAssignId: number } }) => {
          // ON DELETE RESTRICT: a marks register made meanwhile points here.
          if (store.registerMeanwhile === where.examAssignId) {
            await foreignKey("marks_register_exam_assign_id_fkey");
          }
          const before = store.parts.length;
          store.parts = store.parts.filter(
            (p) => p.examAssignId !== where.examAssignId,
          );
          return { count: before - store.parts.length };
        },
      ),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (work: (tx: typeof prisma) => Promise<unknown>) => {
      // All or nothing, as the database's transaction is; another admin's
      // committed rows (written by the beforeWrite hook) stay.
      const assigns = store.assigns.map((a) => ({ ...a }));
      const parts = store.parts.map((p) => ({ ...p }));
      try {
        return await work(prisma);
      } catch (error) {
        store.assigns = [
          ...assigns,
          ...store.assigns.filter(
            (a) => external.has(a.id) && !assigns.some((b) => b.id === a.id),
          ),
        ];
        store.parts = parts;
        throw error;
      }
    },
  );
  return Object.assign(prisma, { external });
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const { getWorkingSession } = await import("@/lib/session");
const actions = await import("@/features/examination/exam-assign/actions");

const TYPE_1 = 1;
const TYPE_2 = 2;
const CLASS = 1;
const SEC_A = 10;
const SEC_B = 20;

/** An assign saved earlier (by this session's admin or another one). */
function saved(
  over: Partial<Omit<Assign, "id">>,
  parts: { title: string; mark: string }[] = [
    { title: "Written", mark: "100.00" },
  ],
  opts: { external?: boolean } = {},
): Assign {
  const assign: Assign = {
    id: store.nextId++,
    sessionId: 1,
    examTypeId: TYPE_1,
    classId: CLASS,
    sectionId: SEC_A,
    subjectId: 1,
    totalMark: "100.00",
    ...over,
  };
  store.assigns.push(assign);
  if (opts.external) db.external.add(assign.id);
  parts.forEach((part, index) =>
    store.parts.push({
      id: store.nextId++,
      examAssignId: assign.id,
      ...part,
      sortOrder: index,
    }),
  );
  return assign;
}

const FORM = {
  examTypeIds: [TYPE_1, TYPE_2],
  classId: String(CLASS),
  sectionIds: [SEC_A, SEC_B],
  subjects: [
    {
      subjectId: 1,
      parts: [
        { title: "Written", mark: "70" },
        { title: "MCQ", mark: "30" },
      ],
    },
    { subjectId: 2, parts: [{ title: "Written", mark: "100" }] },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  store.examTypes = [
    { id: TYPE_1, name: "ZZ Test Exam 1", status: "ACTIVE" },
    { id: TYPE_2, name: "ZZ Test Exam 2", status: "ACTIVE" },
  ];
  store.classes = [
    {
      id: CLASS,
      name: "ZZ Test Class 1",
      status: "ACTIVE",
      setupStatus: "ACTIVE",
      linked: [SEC_A, SEC_B],
    },
  ];
  store.sections = [
    { id: SEC_A, name: "ZZ A", status: "ACTIVE" },
    { id: SEC_B, name: "ZZ B", status: "ACTIVE" },
    { id: 30, name: "ZZ C", status: "ACTIVE" },
  ];
  store.subjects = [
    { id: 1, name: "ZZ Sub 1", status: "ACTIVE" },
    { id: 2, name: "ZZ Sub 2", status: "ACTIVE" },
    { id: 3, name: "ZZ Sub 3", status: "ACTIVE" },
  ];
  store.subjectAssigns = [
    {
      sessionId: 1,
      classId: CLASS,
      sectionId: SEC_A,
      status: "ACTIVE",
      subjectIds: [1, 2, 3],
    },
    {
      sessionId: 1,
      classId: CLASS,
      sectionId: SEC_B,
      status: "ACTIVE",
      subjectIds: [1, 2],
    },
  ];
  store.assigns = [];
  store.parts = [];
  store.nextId = 100;
  store.beforeWrite = null;
  store.registers = [];
  store.registerMeanwhile = null;
  db.external.clear();
});

describe("createExamAssigns", () => {
  it("makes 2 types x 2 sections x 2 subjects = 8 assigns with their parts", async () => {
    const result = await actions.createExamAssigns(FORM);
    expect(result).toEqual({ ok: true, data: { count: 8 } });
    expect(store.assigns).toHaveLength(8);
    expect(
      store.assigns.map((a) => [a.examTypeId, a.sectionId, a.subjectId]),
    ).toEqual([
      [1, 10, 1],
      [1, 10, 2],
      [1, 20, 1],
      [1, 20, 2],
      [2, 10, 1],
      [2, 10, 2],
      [2, 20, 1],
      [2, 20, 2],
    ]);
    expect(
      store.assigns.every((a) => a.sessionId === 1 && a.classId === 1),
    ).toBe(true);
    // The total is computed here, never sent: 70 + 30 = 100.00.
    expect(new Set(store.assigns.map((a) => a.totalMark))).toEqual(
      new Set(["100.00"]),
    );
    const first = store.assigns[0];
    expect(
      store.parts
        .filter((p) => p.examAssignId === first?.id)
        .map((p) => [p.title, p.mark, p.sortOrder]),
    ).toEqual([
      ["Written", "70.00", 0],
      ["MCQ", "30.00", 1],
    ]);
    expect(store.parts).toHaveLength(12);
    expect(revalidatePath).toHaveBeenCalledWith(
      "/admin/examination/exam-assign",
    );
  });

  it("adds Decimal marks exactly: 33.5 + 66.5 = 100.00", async () => {
    const result = await actions.createExamAssigns({
      ...FORM,
      examTypeIds: [TYPE_1],
      sectionIds: [SEC_A],
      subjects: [
        {
          subjectId: 3,
          parts: [
            { title: "Written", mark: "33.5" },
            { title: "MCQ", mark: "66.5" },
          ],
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(store.assigns.map((a) => a.totalMark)).toEqual(["100.00"]);
  });

  it("saves nothing when any combination exists, and names every one", async () => {
    saved({ examTypeId: TYPE_2, sectionId: SEC_B, subjectId: 2 });
    saved({ examTypeId: TYPE_1, sectionId: SEC_A, subjectId: 1 });
    const before = store.assigns.length;
    const result = await actions.createExamAssigns(FORM);
    expect(result).toEqual({
      ok: false,
      code: "DUPLICATE",
      error:
        "Already assigned, so nothing was saved: ZZ Test Exam 1 · ZZ Test Class 1 (ZZ A) · ZZ Sub 1; ZZ Test Exam 2 · ZZ Test Class 1 (ZZ B) · ZZ Sub 2.",
    });
    expect(store.assigns).toHaveLength(before);
    expect(db.examAssign.createMany).not.toHaveBeenCalled();
  });

  it("lets the unique index catch a combination made after the check", async () => {
    store.beforeWrite = () => {
      const other = saved(
        { examTypeId: TYPE_2, sectionId: SEC_A, subjectId: 2 },
        [],
        { external: true },
      );
      expect(other.id).toBeGreaterThan(0);
    };
    const result = await actions.createExamAssigns(FORM);
    expect(result).toEqual({
      ok: false,
      code: "DUPLICATE",
      error:
        "Already assigned, so nothing was saved: ZZ Test Exam 2 · ZZ Test Class 1 (ZZ A) · ZZ Sub 2.",
    });
    // Only the other admin's assign is there: nothing of this save.
    expect(
      store.assigns.map((a) => [a.examTypeId, a.sectionId, a.subjectId]),
    ).toEqual([[2, 10, 2]]);
    expect(store.parts).toEqual([]);
  });

  it("refuses a subject that one section's Subject Assign lacks", async () => {
    const result = await actions.createExamAssigns({
      ...FORM,
      subjects: [{ subjectId: 3, parts: [{ title: "Written", mark: "100" }] }],
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "subjects.0.subjectId":
          "ZZ Sub 3 is not in the Subject Assign of ZZ Test Class 1 (ZZ B).",
      },
    });
    expect(store.assigns).toEqual([]);
  });

  it("refuses an inactive exam type, an inactive assign and a section not linked", async () => {
    store.examTypes[1] = {
      id: TYPE_2,
      name: "ZZ Test Exam 2",
      status: "INACTIVE",
    };
    store.subjectAssigns[1] = {
      sessionId: 1,
      classId: CLASS,
      sectionId: SEC_B,
      status: "INACTIVE",
      subjectIds: [1, 2],
    };
    const result = await actions.createExamAssigns({
      ...FORM,
      sectionIds: [SEC_A, SEC_B, 30],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors).toMatchObject({
      examTypeIds: "A selected exam type is no longer available",
      sectionIds: "A selected section is no longer available for this class",
      "subjects.0.subjectId":
        "ZZ Sub 1 is not in the Subject Assign of ZZ Test Class 1 (ZZ B).",
    });
    expect(store.assigns).toEqual([]);
  });

  it("checks titles and the total with the subject's name", async () => {
    const result = await actions.createExamAssigns({
      ...FORM,
      subjects: [
        {
          subjectId: 1,
          parts: [
            { title: "Written", mark: "999" },
            { title: " written ", mark: "1.01" },
          ],
        },
      ],
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "subjects.0.parts.1.title": "Each title can be used once in ZZ Sub 1",
        "subjects.0.parts": "Total Mark can't be more than 1000",
      },
    });
  });

  it("refuses a form that doesn't parse, and saves nothing without a session", async () => {
    const empty = await actions.createExamAssigns({
      examTypeIds: [],
      classId: "",
      sectionIds: [],
      subjects: [],
    });
    expect(empty.ok).toBe(false);
    if (empty.ok) return;
    expect(empty.fieldErrors).toEqual({
      examTypeIds: "Select at least one exam type",
      classId: "Select a class",
      sectionIds: "Select at least one section",
      subjects: "Select at least one subject",
    });
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    const noSession = await actions.createExamAssigns(FORM);
    expect(noSession.ok).toBe(false);
    expect(store.assigns).toEqual([]);
  });
});

describe("getAssignableSubjects", () => {
  it("offers the subjects every ticked section has, by name", async () => {
    const both = await actions.getAssignableSubjects({
      classId: CLASS,
      sectionIds: [SEC_A, SEC_B],
    });
    expect(both).toEqual({
      ok: true,
      data: {
        subjects: [
          { id: 1, label: "ZZ Sub 1" },
          { id: 2, label: "ZZ Sub 2" },
        ],
      },
    });
    const onlyA = await actions.getAssignableSubjects({
      classId: CLASS,
      sectionIds: [SEC_A],
    });
    expect(onlyA.ok && onlyA.data?.subjects.map((s) => s.id)).toEqual([
      1, 2, 3,
    ]);
  });

  it("offers none for a section without an active assign, and no inactive subject", async () => {
    const withC = await actions.getAssignableSubjects({
      classId: CLASS,
      sectionIds: [SEC_A, 30],
    });
    expect(withC).toEqual({ ok: true, data: { subjects: [] } });
    store.subjects[0] = { id: 1, name: "ZZ Sub 1", status: "INACTIVE" };
    const onlyA = await actions.getAssignableSubjects({
      classId: CLASS,
      sectionIds: [SEC_A],
    });
    expect(onlyA.ok && onlyA.data?.subjects.map((s) => s.id)).toEqual([2, 3]);
  });
});

describe("updateExamAssignParts", () => {
  it("replaces the parts and computes the total again", async () => {
    const assign = saved({}, [
      { title: "Written", mark: "70.00" },
      { title: "MCQ", mark: "30.00" },
    ]);
    const other = saved({ subjectId: 2 });
    const result = await actions.updateExamAssignParts(assign.id, {
      parts: [
        { title: "Written", mark: "70" },
        { title: "MCQ", mark: "30" },
        { title: "Practical", mark: "20" },
      ],
    });
    expect(result).toEqual({ ok: true, data: { id: assign.id } });
    expect(store.assigns.find((a) => a.id === assign.id)?.totalMark).toBe(
      "120.00",
    );
    expect(
      store.parts
        .filter((p) => p.examAssignId === assign.id)
        .map((p) => [p.title, p.mark, p.sortOrder]),
    ).toEqual([
      ["Written", "70.00", 0],
      ["MCQ", "30.00", 1],
      ["Practical", "20.00", 2],
    ]);
    // Another assign keeps its own.
    expect(store.parts.filter((p) => p.examAssignId === other.id)).toHaveLength(
      1,
    );
  });

  it("refuses a repeated title, naming the subject; nothing changes", async () => {
    const assign = saved({});
    const result = await actions.updateExamAssignParts(assign.id, {
      parts: [
        { title: "Written", mark: "50" },
        { title: "WRITTEN", mark: "50" },
      ],
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "parts.1.title": "Each title can be used once in ZZ Sub 1",
      },
    });
    expect(
      store.parts.filter((p) => p.examAssignId === assign.id),
    ).toHaveLength(1);
  });

  it("says an assign of another session, or a deleted one, no longer exists", async () => {
    const other = saved({ sessionId: 2 });
    for (const id of [other.id, 99_999]) {
      const result = await actions.updateExamAssignParts(id, {
        parts: [{ title: "Written", mark: "100" }],
      });
      expect(result).toEqual({
        ok: false,
        error: "This exam assign no longer exists",
        code: "NOT_FOUND",
      });
    }
    expect(
      store.parts.filter((p) => p.examAssignId === other.id)[0]?.mark,
    ).toBe("100.00");
  });
});

describe("an assign with marks (A-24)", () => {
  const LOCKED =
    "Marks are entered for this exam assign, so its mark distribution can't be changed.";
  const HAS_MARKS =
    "This exam assign has marks in Marks Register and can't be deleted. Delete its marks register first.";
  const partsOf = (id: number) =>
    store.parts
      .filter((p) => p.examAssignId === id)
      .map((p) => [p.title, p.mark]);

  it("keeps its mark distribution", async () => {
    const assign = saved({}, [
      { title: "Written", mark: "70.00" },
      { title: "MCQ", mark: "30.00" },
    ]);
    store.registers = [assign.id];
    const result = await actions.updateExamAssignParts(assign.id, {
      parts: [{ title: "Written", mark: "100" }],
    });
    expect(result).toEqual({ ok: false, error: LOCKED, code: "IN_USE" });
    expect(partsOf(assign.id)).toEqual([
      ["Written", "70.00"],
      ["MCQ", "30.00"],
    ]);
  });

  it("keeps it when the marks come between the check and the write", async () => {
    const assign = saved({}, [{ title: "Written", mark: "100.00" }]);
    store.registerMeanwhile = assign.id;
    const result = await actions.updateExamAssignParts(assign.id, {
      parts: [{ title: "Written", mark: "50" }],
    });
    expect(result).toEqual({ ok: false, error: LOCKED, code: "IN_USE" });
    expect(partsOf(assign.id)).toEqual([["Written", "100.00"]]);
  });

  it("can't be deleted", async () => {
    const assign = saved({}, [{ title: "Written", mark: "100.00" }]);
    store.registers = [assign.id];
    expect(await actions.deleteExamAssign(assign.id)).toEqual({
      ok: false,
      error: HAS_MARKS,
      code: "IN_USE",
    });
    expect(store.assigns.map((a) => a.id)).toEqual([assign.id]);
    expect(partsOf(assign.id)).toEqual([["Written", "100.00"]]);
  });

  it("can't be deleted when the marks come between the check and the delete", async () => {
    const assign = saved({}, [{ title: "Written", mark: "100.00" }]);
    store.registerMeanwhile = assign.id;
    expect(await actions.deleteExamAssign(assign.id)).toEqual({
      ok: false,
      error: HAS_MARKS,
      code: "IN_USE",
    });
    expect(store.assigns.map((a) => a.id)).toEqual([assign.id]);
  });
});

describe("deleteExamAssign", () => {
  it("deletes the assign and its parts", async () => {
    const assign = saved({}, [
      { title: "Written", mark: "70.00" },
      { title: "MCQ", mark: "30.00" },
    ]);
    const other = saved({ subjectId: 2 });
    expect(await actions.deleteExamAssign(assign.id)).toEqual({ ok: true });
    expect(store.assigns.map((a) => a.id)).toEqual([other.id]);
    expect(store.parts.every((p) => p.examAssignId === other.id)).toBe(true);
  });

  it("says one of another session, or a deleted one, no longer exists", async () => {
    const other = saved({ sessionId: 2 });
    for (const id of [other.id, 99_999]) {
      expect(await actions.deleteExamAssign(id)).toEqual({
        ok: false,
        error: "This exam assign no longer exists",
        code: "NOT_FOUND",
      });
    }
    expect(store.assigns).toHaveLength(1);
  });
});
