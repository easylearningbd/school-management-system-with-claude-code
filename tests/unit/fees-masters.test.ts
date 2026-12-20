// A-45/A-46 Fees Master (PRD §4.3 Finance ▸ Fees, BR-F1, OQ-14): the fine
// rules, the form's schema per fine type, and the actions' checks against a
// mocked database and working session: one fees master per session, group
// and type; a new choice must be active while a saved inactive one stays; a
// fine amount sent with a percentage fine is worked out again; another
// session's id is "no longer exists". No database is used.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import {
  FEES_MASTER_MESSAGES as M,
  feesMasterSearchText,
  fineValues,
  formatPercent,
  liveFineAmount,
  percentFine,
  readPercent,
} from "@/features/fees/masters/rules";
import {
  feesMasterSchema,
  type FeesMasterInput,
} from "@/features/fees/masters/schemas";
import { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 2, name: "2026" })),
}));

type Row = { id: number; name: string; status: "ACTIVE" | "INACTIVE" };

const db = vi.hoisted(() => {
  const client = {
    feesGroup: { findUnique: vi.fn() },
    feesType: { findUnique: vi.fn() },
    feesMaster: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    // BR-G3 and the lock: the students' fees made from a master.
    studentFee: { findMany: vi.fn() },
    // The update locks the row (SELECT … FOR UPDATE) in a transaction.
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  return client;
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const { getWorkingSession } = await import("@/lib/session");
const actions = await import("@/features/fees/masters/actions");

const GROUPS: Record<number, Row> = {
  1: { id: 1, name: "ZZ Test Group", status: "ACTIVE" },
  2: { id: 2, name: "ZZ Test Group 2", status: "INACTIVE" },
};
const TYPES: Record<number, Row> = {
  1: { id: 1, name: "ZZ Test Type", status: "ACTIVE" },
  2: { id: 2, name: "ZZ Test Type 2", status: "INACTIVE" },
};

/** Saved fees masters: id, session, group, type (amount, students' fees). */
let saved: {
  id: number;
  sessionId: number;
  feesGroupId: number;
  feesTypeId: number;
  amount?: string;
  studentFees?: number;
}[];

function form(overrides: Partial<FeesMasterInput> = {}): FeesMasterInput {
  return {
    feesGroupId: "1",
    feesTypeId: "1",
    dueDate: "2027-01-14",
    amount: "120",
    fineType: "NONE",
    finePercentage: "",
    fineAmount: "",
    status: "ACTIVE",
    ...overrides,
  };
}

function errorsOf(input: FeesMasterInput): Record<string, string> {
  const result = feesMasterSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [
      String(issue.path[0] ?? "form"),
      issue.message,
    ]),
  );
}

function prismaError(code: string, index?: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
    meta: index === undefined ? undefined : { target: index },
  });
}

/** The data the last create or update wrote. */
function written(mock: typeof db.feesMaster.create): Record<string, unknown> {
  const call = mock.mock.calls.at(-1)?.[0] as { data: Record<string, unknown> };
  return call.data;
}

beforeEach(() => {
  vi.clearAllMocks();
  saved = [];
  db.feesGroup.findUnique.mockImplementation(
    async ({ where }: { where: { id: number } }) => GROUPS[where.id] ?? null,
  );
  db.feesType.findUnique.mockImplementation(
    async ({ where }: { where: { id: number } }) => TYPES[where.id] ?? null,
  );
  // Reads the saved rows as the where clause asks.
  db.feesMaster.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: {
        id?: number;
        sessionId: number;
        feesGroupId?: number;
        feesTypeId?: number;
        NOT?: { id: number };
      };
    }) => {
      const row = saved.find(
        (row) =>
          row.sessionId === where.sessionId &&
          (where.id === undefined || row.id === where.id) &&
          (where.feesGroupId === undefined ||
            row.feesGroupId === where.feesGroupId) &&
          (where.feesTypeId === undefined ||
            row.feesTypeId === where.feesTypeId) &&
          row.id !== where.NOT?.id,
      );
      return row
        ? {
            ...row,
            amount: row.amount ?? "120.00",
            _count: { studentFees: row.studentFees ?? 0 },
          }
        : null;
    },
  );
  db.feesMaster.create.mockResolvedValue({ id: 10 });
  db.feesMaster.update.mockResolvedValue({ id: 10 });
  db.feesMaster.deleteMany.mockResolvedValue({ count: 1 });
  db.studentFee.findMany.mockResolvedValue([]);
  db.$queryRaw.mockResolvedValue([]);
  db.$transaction.mockImplementation(
    async (work: (tx: typeof db) => Promise<unknown>) => work(db),
  );
});

describe("percentFine", () => {
  it.each([
    [12000, 1000, 1200], // 120.00 × 10% = 12.00
    [4500, 250, 113], // 45.00 × 2.5% = 1.125 → 1.13 (half up)
    [9_999_999_999, 10_000, 9_999_999_999], // 99,999,999.99 × 100%
    [100, 100, 1], // 1.00 × 1% = 0.01
    [40, 100, 0], // 0.40 × 1% = 0.004 → 0.00
    [50, 100, 1], // 0.50 × 1% = 0.005 → 0.01
    [3333, 333, 111], // 33.33 × 3.33% = 1.109889 → 1.11
  ])(
    "%i cents × %i hundredths of a percent = %i cents",
    (amount, percent, fine) => {
      expect(percentFine(amount, percent)).toBe(fine);
    },
  );

  it("refuses anything but whole, non-negative numbers", () => {
    expect(() => percentFine(1.5, 100)).toThrow();
    expect(() => percentFine(100, -1)).toThrow();
  });
});

describe("fineValues (BR-F1)", () => {
  it("saves 0 / 0 for no fine, whatever was typed", () => {
    expect(fineValues("NONE", 12000, 1000, 500)).toEqual({
      percent: 0,
      fineCents: 0,
    });
  });

  it("works out a percentage fine from the amount", () => {
    expect(fineValues("PERCENTAGE", 12000, 1000, 99_999)).toEqual({
      percent: 1000,
      fineCents: 1200,
    });
  });

  it("keeps a fixed fine and no percentage", () => {
    expect(fineValues("FIXED", 12000, 1000, 500)).toEqual({
      percent: 0,
      fineCents: 500,
    });
  });
});

describe("formatPercent, readPercent and liveFineAmount", () => {
  it.each([
    [0, "0"],
    [1000, "10"],
    [250, "2.5"],
    [1025, "10.25"],
    [10_000, "100"],
    [5, "0.05"],
  ])("shows %i hundredths as %s", (hundredths, text) => {
    expect(formatPercent(hundredths)).toBe(text);
  });

  it("reads 1 to 100 with at most 2 decimals", () => {
    expect(readPercent("1")).toEqual({ ok: true, value: 100 });
    expect(readPercent("2.5")).toEqual({ ok: true, value: 250 });
    expect(readPercent("100")).toEqual({ ok: true, value: 10_000 });
    const range = "Percentage must be between 1 and 100";
    for (const text of [
      "0",
      "0.5",
      "0.99",
      "100.01",
      "101",
      "-5",
      "9".repeat(30),
    ]) {
      expect(readPercent(text)).toEqual({ ok: false, message: range });
    }
    expect(readPercent("")).toEqual({
      ok: false,
      message: "Percentage is required",
    });
    expect(readPercent("2.555")).toEqual({
      ok: false,
      message: "Percentage can have at most 2 decimals",
    });
  });

  it("shows the live fine only while both fields are valid", () => {
    expect(liveFineAmount("120", "10")).toBe("12.00");
    expect(liveFineAmount("150", "10")).toBe("15.00");
    expect(liveFineAmount("45", "2.5")).toBe("1.13");
    expect(liveFineAmount("", "10")).toBe("");
    expect(liveFineAmount("120", "")).toBe("");
    expect(liveFineAmount("120", "101")).toBe("");
  });
});

describe("feesMasterSearchText", () => {
  it("keeps the keyword whole, its spaces collapsed", () => {
    expect(feesMasterSearchText({ q: "  Exam   fees " })).toBe("Exam fees");
    expect(feesMasterSearchText({ q: ["December", "ignored"] })).toBe(
      "December",
    );
    expect(feesMasterSearchText({ q: "x".repeat(150) })).toHaveLength(100);
    expect(feesMasterSearchText({ q: "   " })).toBe("");
    expect(feesMasterSearchText({})).toBe("");
  });
});

describe("feesMasterSchema", () => {
  it("shows every problem of an empty form in one submit", () => {
    expect(
      errorsOf(
        form({ feesGroupId: "", feesTypeId: "", dueDate: "", amount: "" }),
      ),
    ).toEqual({
      feesGroupId: "Select a fees group",
      feesTypeId: "Select a fees type",
      dueDate: "Due Date is required",
      amount: "Amount is required",
    });
  });

  it("checks the fine field together with the others", () => {
    expect(
      errorsOf(
        form({ amount: "", fineType: "PERCENTAGE", finePercentage: "" }),
      ),
    ).toEqual({
      amount: "Amount is required",
      finePercentage: "Percentage is required",
    });
  });

  it.each([
    ["0", "Amount must be greater than 0"],
    ["-5", "Amount must be greater than 0"],
    ["12.345", "Amount can have at most 2 decimals"],
    ["1e3", "Amount must be a number"],
    ["100000000", "Amount is too large"],
  ])("refuses the amount %j", (amount, message) => {
    expect(errorsOf(form({ amount }))).toEqual({ amount: message });
  });

  it.each([
    ["2027-02-30", "Enter a valid date"],
    ["14 Jan 2027", "Enter a valid date"],
  ])("refuses the due date %j", (dueDate, message) => {
    expect(errorsOf(form({ dueDate }))).toEqual({ dueDate: message });
  });

  it("refuses a fine type that isn't one of the three", () => {
    expect(
      errorsOf({ ...form(), fineType: "DAILY" } as unknown as FeesMasterInput),
    ).toEqual({ fineType: M.selectFineType });
  });

  it("saves None as 0 / 0, whatever the hidden fields hold", () => {
    const values = feesMasterSchema.parse(
      form({ finePercentage: "10", fineAmount: "5" }),
    );
    expect(values).toMatchObject({
      amount: "120.00",
      fineType: "NONE",
      finePercentage: "0.00",
      fineAmount: "0.00",
    });
  });

  it("works out a percentage fine, ignoring a fine amount sent with it", () => {
    const values = feesMasterSchema.parse(
      form({ fineType: "PERCENTAGE", finePercentage: "10", fineAmount: "999" }),
    );
    expect(values).toMatchObject({
      finePercentage: "10.00",
      fineAmount: "12.00",
    });
  });

  it.each(["0.5", "101", "0"])(
    "refuses the percentage %j",
    (finePercentage) => {
      expect(
        errorsOf(form({ fineType: "PERCENTAGE", finePercentage })),
      ).toEqual({ finePercentage: "Percentage must be between 1 and 100" });
    },
  );

  it("saves a fixed fine with no percentage", () => {
    const values = feesMasterSchema.parse(
      form({ fineType: "FIXED", finePercentage: "10", fineAmount: "5" }),
    );
    expect(values).toMatchObject({
      finePercentage: "0.00",
      fineAmount: "5.00",
    });
  });

  it.each([
    ["0", "Fine Amount must be greater than 0"],
    ["", "Fine Amount is required"],
    ["5.555", "Fine Amount can have at most 2 decimals"],
    ["100000000", "Fine Amount is too large"],
  ])("refuses the fixed fine %j", (fineAmount, message) => {
    expect(errorsOf(form({ fineType: "FIXED", fineAmount }))).toEqual({
      fineAmount: message,
    });
  });

  it("accepts its own output, so the server checks it again unchanged", () => {
    for (const input of [
      form(),
      form({ fineType: "PERCENTAGE", finePercentage: "2.5", amount: "45" }),
      form({ fineType: "FIXED", fineAmount: "5" }),
    ]) {
      const once = feesMasterSchema.parse(input);
      expect(feesMasterSchema.parse(once)).toEqual(once);
    }
  });
});

describe("createFeesMaster", () => {
  it("saves the working session's fees master with Decimal text", async () => {
    const result = await actions.createFeesMaster(
      form({ fineType: "PERCENTAGE", finePercentage: "10" }),
    );
    expect(result).toEqual({ ok: true, data: { id: 10 } });
    expect(written(db.feesMaster.create)).toEqual({
      sessionId: 2,
      feesGroupId: 1,
      feesTypeId: 1,
      dueDate: new Date("2027-01-14T00:00:00.000Z"),
      amount: "120.00",
      fineType: "PERCENTAGE",
      finePercentage: "10.00",
      fineAmount: "12.00",
      status: "ACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/fees/masters");
  });

  it("works out the fine again, whatever fine amount the client sent", async () => {
    await actions.createFeesMaster({
      ...form({ fineType: "PERCENTAGE", finePercentage: "10" }),
      fineAmount: "999.00",
    });
    expect(written(db.feesMaster.create)).toMatchObject({
      finePercentage: "10.00",
      fineAmount: "12.00",
    });
  });

  it("refuses a group and type pair the session already has", async () => {
    saved = [{ id: 5, sessionId: 2, feesGroupId: 1, feesTypeId: 1 }];
    expect(await actions.createFeesMaster(form())).toMatchObject({
      ok: false,
      fieldErrors: {
        feesTypeId:
          "ZZ Test Group + ZZ Test Type already has a fees master in session 2026.",
      },
    });
    expect(db.feesMaster.create).not.toHaveBeenCalled();
  });

  it("allows the same pair when only another session has it", async () => {
    saved = [{ id: 5, sessionId: 1, feesGroupId: 1, feesTypeId: 1 }];
    expect(await actions.createFeesMaster(form())).toMatchObject({ ok: true });
  });

  it("gives the duplicate message when the unique index refuses", async () => {
    db.feesMaster.create.mockRejectedValueOnce(
      prismaError("P2002", "uq_fees_master_session_group_type"),
    );
    expect(await actions.createFeesMaster(form())).toMatchObject({
      ok: false,
      fieldErrors: {
        feesTypeId: expect.stringContaining("already has a fees master"),
      },
    });
  });

  it("refuses an inactive group or type", async () => {
    expect(
      await actions.createFeesMaster(
        form({ feesGroupId: "2", feesTypeId: "2" }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { feesGroupId: M.groupInactive, feesTypeId: M.typeInactive },
    });
    expect(db.feesMaster.create).not.toHaveBeenCalled();
  });

  it("refuses a group or type that doesn't exist", async () => {
    expect(
      await actions.createFeesMaster(
        form({ feesGroupId: "99", feesTypeId: "98" }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { feesGroupId: M.selectGroup, feesTypeId: M.selectType },
    });
  });

  it("says so when there is no academic session", async () => {
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    expect(await actions.createFeesMaster(form())).toEqual({
      ok: false,
      error: SESSION_MESSAGES.none,
    });
    expect(db.feesMaster.create).not.toHaveBeenCalled();
  });

  it("refuses invalid input before reading anything", async () => {
    expect(
      await actions.createFeesMaster(form({ amount: "abc" })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { amount: "Amount must be a number" },
    });
    expect(db.feesGroup.findUnique).not.toHaveBeenCalled();
  });
});

describe("updateFeesMaster", () => {
  beforeEach(() => {
    saved = [{ id: 7, sessionId: 2, feesGroupId: 2, feesTypeId: 2 }];
  });

  it("keeps a saved inactive group and type", async () => {
    const result = await actions.updateFeesMaster(
      7,
      form({ feesGroupId: "2", feesTypeId: "2", amount: "150" }),
    );
    expect(result).toEqual({ ok: true, data: { id: 7 } });
    expect(db.feesMaster.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 7 } }),
    );
  });

  it("refuses changing to an inactive group", async () => {
    saved = [{ id: 7, sessionId: 2, feesGroupId: 1, feesTypeId: 1 }];
    expect(
      await actions.updateFeesMaster(7, form({ feesGroupId: "2" })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { feesGroupId: M.groupInactive },
    });
    expect(db.feesMaster.update).not.toHaveBeenCalled();
  });

  it("works a percentage fine out again from the new amount", async () => {
    await actions.updateFeesMaster(
      7,
      form({
        feesGroupId: "2",
        feesTypeId: "2",
        amount: "150",
        fineType: "PERCENTAGE",
        finePercentage: "10",
        fineAmount: "12.00",
      }),
    );
    expect(written(db.feesMaster.update)).toMatchObject({
      amount: "150.00",
      fineAmount: "15.00",
    });
  });

  it("refuses taking another fees master's pair, not its own", async () => {
    saved.push({ id: 8, sessionId: 2, feesGroupId: 1, feesTypeId: 1 });
    expect(await actions.updateFeesMaster(7, form())).toMatchObject({
      ok: false,
      fieldErrors: { feesTypeId: expect.stringContaining("already has") },
    });
    expect(await actions.updateFeesMaster(8, form())).toMatchObject({
      ok: true,
    });
  });

  it("treats another session's fees master as gone", async () => {
    saved = [{ id: 7, sessionId: 1, feesGroupId: 1, feesTypeId: 1 }];
    expect(await actions.updateFeesMaster(7, form())).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
      error: "This fees master no longer exists",
    });
    expect(db.feesMaster.update).not.toHaveBeenCalled();
  });

  it("treats one deleted meanwhile as gone", async () => {
    db.feesMaster.update.mockRejectedValueOnce(prismaError("P2025"));
    expect(
      await actions.updateFeesMaster(
        7,
        form({ feesGroupId: "2", feesTypeId: "2" }),
      ),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("refuses an id that isn't one", async () => {
    expect(await actions.updateFeesMaster("7", form())).toMatchObject({
      ok: false,
    });
    expect(db.feesMaster.findFirst).not.toHaveBeenCalled();
  });

  it("locks the row before it looks at the students' fees", async () => {
    await actions.updateFeesMaster(
      7,
      form({ feesGroupId: "2", feesTypeId: "2" }),
    );
    const sql = (db.$queryRaw.mock.calls[0]?.[0] as string[]).join("?");
    expect(sql).toMatch(/FROM fees_master WHERE id = \? FOR UPDATE/);
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      db.feesMaster.update.mock.invocationCallOrder[0] ?? 0,
    );
  });
});

describe("updateFeesMaster once students have its fees (the lock)", () => {
  beforeEach(() => {
    saved = [
      {
        id: 7,
        sessionId: 2,
        feesGroupId: 1,
        feesTypeId: 1,
        amount: "100.00",
        studentFees: 4,
      },
      { id: 8, sessionId: 2, feesGroupId: 1, feesTypeId: 2 },
    ];
  });

  it("refuses a new amount", async () => {
    expect(await actions.updateFeesMaster(7, form({ amount: "120" }))).toEqual({
      ok: false,
      error: M.locked,
      fieldErrors: { amount: M.locked },
    });
    expect(db.feesMaster.update).not.toHaveBeenCalled();
  });

  it("refuses a new group or type, naming each field", async () => {
    GROUPS[3] = { id: 3, name: "ZZ Test Group 3", status: "ACTIVE" };
    TYPES[3] = { id: 3, name: "ZZ Test Type 3", status: "ACTIVE" };
    expect(
      await actions.updateFeesMaster(
        7,
        form({ feesGroupId: "3", feesTypeId: "3", amount: "100" }),
      ),
    ).toMatchObject({
      ok: false,
      error: M.locked,
      fieldErrors: { feesGroupId: M.locked, feesTypeId: M.locked },
    });
    delete GROUPS[3];
    delete TYPES[3];
    expect(db.feesMaster.update).not.toHaveBeenCalled();
  });

  it("still saves a new due date, fine and status", async () => {
    expect(
      await actions.updateFeesMaster(
        7,
        form({
          amount: "100.00",
          dueDate: "2027-02-01",
          fineType: "FIXED",
          fineAmount: "5",
          status: "INACTIVE",
        }),
      ),
    ).toEqual({ ok: true, data: { id: 7 } });
    expect(written(db.feesMaster.update)).toMatchObject({
      amount: "100.00",
      fineType: "FIXED",
      fineAmount: "5.00",
      status: "INACTIVE",
    });
  });

  it("lets a fees master no student has change its amount", async () => {
    expect(
      await actions.updateFeesMaster(8, form({ feesTypeId: "2", amount: "9" })),
    ).toEqual({ ok: true, data: { id: 8 } });
    expect(written(db.feesMaster.update)).toMatchObject({ amount: "9.00" });
  });
});

describe("deleteFeesMaster", () => {
  it("deletes only in the working session", async () => {
    expect(await actions.deleteFeesMaster(7)).toEqual({ ok: true });
    expect(db.feesMaster.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [7] }, sessionId: 2 },
    });
  });

  it("says another session's (or a deleted) fees master no longer exists", async () => {
    db.feesMaster.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await actions.deleteFeesMaster(7)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("says so when there is no academic session", async () => {
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    expect(await actions.deleteFeesMaster(7)).toEqual({
      ok: false,
      error: SESSION_MESSAGES.none,
    });
    expect(db.feesMaster.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a fees master that students have fees of (BR-G3)", async () => {
    db.studentFee.findMany.mockResolvedValueOnce([{ feesMasterId: 7 }]);
    expect(await actions.deleteFeesMaster(7)).toEqual({
      ok: false,
      error: "This fees master is assigned to students and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.studentFee.findMany).toHaveBeenCalledWith({
      where: { feesMasterId: { in: [7] } },
      select: { feesMasterId: true },
      distinct: ["feesMasterId"],
    });
    expect(db.feesMaster.deleteMany).not.toHaveBeenCalled();
  });

  it("gives the same message when the foreign key refuses", async () => {
    db.feesMaster.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    db.studentFee.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ feesMasterId: 7 }]);
    expect(await actions.deleteFeesMaster(7)).toMatchObject({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
  });
});
