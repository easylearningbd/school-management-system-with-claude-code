// A-25 Examination Settings: the pass mark rule, the form's schema, the
// server action and getExamPassMark against an in-memory setting table.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

// The setting table: key → value.
let settings = new Map<string, string>();
let failNextWrite = false;

const setting = {
  findUnique: vi.fn(async (args: { where: { key: string } }) => {
    const value = settings.get(args.where.key);
    return value === undefined ? null : { value };
  }),
  upsert: vi.fn(
    async (args: {
      where: { key: string };
      create: { key: string; value: string };
      update: { value: string };
    }) => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error("connection lost");
      }
      const value = settings.has(args.where.key)
        ? args.update.value
        : args.create.value;
      settings.set(args.where.key, value);
      return { key: args.where.key, value };
    },
  ),
};
vi.mock("@/lib/db", () => ({ prisma: { setting } }));

const { revalidatePath } = await import("next/cache");
const { logActionError } = await import("@/lib/errors");
const { requireRole } = await import("@/lib/permissions");
const { updateExamSettings } =
  await import("@/features/examination/settings/actions");
const { getExamPassMark } =
  await import("@/features/examination/settings/queries");
const {
  DEFAULT_EXAM_PASS_MARK,
  EXAM_PASS_MARK_KEY,
  normalizePassMark,
  passMarkOf,
} = await import("@/features/examination/settings/rules");
const { examSettingsSchema } =
  await import("@/features/examination/settings/schemas");

const RANGE = "Pass mark must be a number from 0 to 100";
const REQUIRED = "Pass mark is required";
const PATH = "/admin/examination/settings";

beforeEach(() => {
  vi.clearAllMocks();
  settings = new Map([[EXAM_PASS_MARK_KEY, "33"]]);
  failNextWrite = false;
});

describe("normalizePassMark", () => {
  it.each([
    ["0", "0"],
    ["100", "100"],
    ["33", "33"],
    ["33.5", "33.5"],
    ["33.50", "33.5"],
    ["33.05", "33.05"],
    ["40.00", "40"],
    ["100.00", "100"],
    ["99.99", "99.99"],
    ["033", "33"],
    [" 40 ", "40"],
  ])("accepts %j as %j", (typed, saved) => {
    expect(normalizePassMark(typed)).toBe(saved);
  });

  it.each([
    "100.01",
    "101",
    "1000",
    "-1",
    "abc",
    "33.333",
    "",
    ".5",
    "33.",
    "1e2",
    "33,5",
    "+33",
  ])("refuses %j", (typed) => {
    expect(normalizePassMark(typed)).toBeNull();
  });
});

describe("passMarkOf", () => {
  it("reads a saved value", () => {
    expect(passMarkOf("40")).toBe(40);
    expect(passMarkOf("33.5")).toBe(33.5);
  });

  it("falls back to 33 when the row is missing or broken", () => {
    expect(DEFAULT_EXAM_PASS_MARK).toBe(33);
    expect(passMarkOf(null)).toBe(33);
    expect(passMarkOf(undefined)).toBe(33);
    expect(passMarkOf("abc")).toBe(33);
    expect(passMarkOf("150")).toBe(33);
  });
});

describe("examSettingsSchema", () => {
  it.each([
    ["0", "0"],
    ["100", "100"],
    ["33.5", "33.5"],
    ["40.00", "40"],
  ])("accepts %j", (passMark, saved) => {
    expect(examSettingsSchema.parse({ passMark })).toEqual({
      passMark: saved,
    });
  });

  it.each(["100.01", "-1", "abc", "33.333", "101"])(
    "refuses %j with the range message",
    (passMark) => {
      const result = examSettingsSchema.safeParse({ passMark });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(RANGE);
    },
  );

  it.each([{ passMark: "" }, { passMark: "   " }, {}, { passMark: 40 }])(
    "asks for a pass mark when it is %j",
    (input) => {
      const result = examSettingsSchema.safeParse(input);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(REQUIRED);
    },
  );
});

describe("updateExamSettings", () => {
  it("checks the role first", async () => {
    await updateExamSettings({ passMark: "40" });
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("saves the pass mark as typed, without trailing zeros", async () => {
    const result = await updateExamSettings({ passMark: "40.50" });
    expect(result).toEqual({ ok: true, data: { passMark: "40.5" } });
    expect(settings.get(EXAM_PASS_MARK_KEY)).toBe("40.5");
    expect(setting.upsert).toHaveBeenCalledWith({
      where: { key: EXAM_PASS_MARK_KEY },
      create: { key: EXAM_PASS_MARK_KEY, value: "40.5" },
      update: { value: "40.5" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("creates the row when it is missing", async () => {
    settings.clear();
    const result = await updateExamSettings({ passMark: "35" });
    expect(result.ok).toBe(true);
    expect(settings.get(EXAM_PASS_MARK_KEY)).toBe("35");
  });

  it.each(["101", "abc", "33.333", ""])(
    "refuses %j under the field and saves nothing",
    async (passMark) => {
      const result = await updateExamSettings({ passMark });
      expect(result).toEqual({
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: { passMark: passMark === "" ? REQUIRED : RANGE },
      });
      expect(setting.upsert).not.toHaveBeenCalled();
      expect(settings.get(EXAM_PASS_MARK_KEY)).toBe("33");
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("refuses input that isn't the form's", async () => {
    for (const input of [null, "40", 40, { passMark: null }]) {
      const result = await updateExamSettings(input);
      expect(result.ok).toBe(false);
    }
    expect(setting.upsert).not.toHaveBeenCalled();
  });

  it("says the save failed, and logs it, when the database refuses", async () => {
    failNextWrite = true;
    const result = await updateExamSettings({ passMark: "40" });
    expect(result).toEqual({
      ok: false,
      error: "We couldn't save the examination settings. Please try again.",
    });
    expect(logActionError).toHaveBeenCalledWith(
      "updateExamSettings",
      expect.any(Error),
    );
    expect(settings.get(EXAM_PASS_MARK_KEY)).toBe("33");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("getExamPassMark", () => {
  it("reads the exam_pass_mark row", async () => {
    settings.set(EXAM_PASS_MARK_KEY, "33.5");
    await expect(getExamPassMark()).resolves.toBe(33.5);
    expect(setting.findUnique).toHaveBeenCalledWith({
      where: { key: "exam_pass_mark" },
      select: { value: true },
    });
  });

  it("is 33 when the row is missing", async () => {
    settings.clear();
    await expect(getExamPassMark()).resolves.toBe(33);
  });

  it("is what was last saved", async () => {
    await updateExamSettings({ passMark: "45.25" });
    await expect(getExamPassMark()).resolves.toBe(45.25);
  });
});
