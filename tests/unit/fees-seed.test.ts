// The fees defaults the seed writes (prisma/seed-fees.ts), against in-memory
// tables: all 7 groups and 16 types go into an empty database in the
// designs' order, nothing goes in the second time, a row the admin already
// has (in any case) is left alone, and a type whose code another type has is
// skipped and named (CLAUDE.md §2: insert-only). The integration test runs
// it on school_test.
import { beforeEach, describe, expect, it } from "vitest";
import {
  BASE_FEES_GROUPS,
  BASE_FEES_TYPES,
  seedFeesSetup,
  type FeesSeedClient,
} from "../../prisma/seed-fees";

type Group = { name: string; isOnlineAdmissionFee: boolean };
type Type = { name: string; code: string | null };

let groups: Group[] = [];
let types: Type[] = [];

// Names and codes compare ignoring case, as the utf8mb4_unicode_ci columns do.
const same = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

const db = {
  feesGroup: {
    count: async () => groups.length,
    upsert: async ({
      where,
      create,
    }: {
      where: { name: string };
      create: Group;
    }) => {
      if (!groups.some((g) => same(g.name, where.name))) groups.push(create);
    },
  },
  feesType: {
    count: async () => types.length,
    findUnique: async ({
      where,
    }: {
      where: { name?: string; code?: string };
    }) => {
      const found = types.find((t) =>
        where.name !== undefined
          ? same(t.name, where.name)
          : same(t.code, where.code ?? null),
      );
      return found ? { id: types.indexOf(found) + 1 } : null;
    },
    upsert: async ({
      where,
      create,
    }: {
      where: { name: string };
      create: Type;
    }) => {
      // An existing name: nothing is written, so no index is touched.
      if (types.some((t) => same(t.name, where.name))) return;
      if (types.some((t) => same(t.code, create.code))) {
        throw new Error("the code's unique index refused the row");
      }
      types.push(create);
    },
  },
} as unknown as FeesSeedClient;

beforeEach(() => {
  groups = [];
  types = [];
});

describe("the fees seed data (Fees Group 2.png, the brief's types)", () => {
  it("has the 7 groups in the design's order, the first 5 for online admission", () => {
    expect(BASE_FEES_GROUPS.map((g) => g.name)).toEqual([
      "Admission Application Fee",
      "Admission Processing Fee",
      "Registration & Assessment Fee",
      "Entrance Exam Fee",
      "New Student Enrollment Fee",
      "Monthly fees",
      "Exam fees",
    ]);
    expect(BASE_FEES_GROUPS.map((g) => g.isOnlineAdmissionFee)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(BASE_FEES_GROUPS[5]?.description).toBe("Monthly tuition fees");
    expect(BASE_FEES_GROUPS[6]?.description).toBe("Term examination fees");
  });

  it("has 16 types: the admission fee, January to December tuition, then the exam fees", () => {
    expect(BASE_FEES_TYPES.map((t) => [t.name, t.code])).toEqual([
      ["Admission fee", "ADM"],
      ["January tuition", "TUI-JAN"],
      ["February tuition", "TUI-FEB"],
      ["March tuition", "TUI-MAR"],
      ["April tuition", "TUI-APR"],
      ["May tuition", "TUI-MAY"],
      ["June tuition", "TUI-JUN"],
      ["July tuition", "TUI-JUL"],
      ["August tuition", "TUI-AUG"],
      ["September tuition", "TUI-SEP"],
      ["October tuition", "TUI-OCT"],
      ["November tuition", "TUI-NOV"],
      ["December tuition", "TUI-DEC"],
      ["First term exam fee", "EXM-1"],
      ["Mid term exam fee", "EXM-2"],
      ["Final exam fee", "EXM-3"],
    ]);
    expect(BASE_FEES_TYPES[0]?.description).toBe(
      "Fees paid with an online admission application.",
    );
    expect(BASE_FEES_TYPES[1]?.description).toBe("Tuition fee for January.");
    expect(BASE_FEES_TYPES[15]?.description).toBe(
      "Final exam fee, payable before the exam starts.",
    );
  });
});

describe("seedFeesSetup", () => {
  it("fills an empty database with 7 groups and 16 types, in order", async () => {
    expect(await seedFeesSetup(db)).toEqual({
      groups: 7,
      types: 16,
      skippedTypes: [],
    });
    expect(groups.map((g) => g.name)).toEqual(
      BASE_FEES_GROUPS.map((g) => g.name),
    );
    expect(types.map((t) => t.name)).toEqual(
      BASE_FEES_TYPES.map((t) => t.name),
    );
  });

  it("inserts nothing the second time: still 7 groups and 16 types", async () => {
    await seedFeesSetup(db);
    expect(await seedFeesSetup(db)).toEqual({
      groups: 0,
      types: 0,
      skippedTypes: [],
    });
    expect(groups).toHaveLength(7);
    expect(types).toHaveLength(16);
  });

  it("leaves a row the admin already has alone, whatever its case or code", async () => {
    groups = [{ name: "monthly fees", isOnlineAdmissionFee: true }];
    types = [{ name: "ADMISSION FEE", code: null }];
    expect(await seedFeesSetup(db)).toMatchObject({ groups: 6, types: 15 });
    expect(groups[0]).toEqual({
      name: "monthly fees",
      isOnlineAdmissionFee: true,
    });
    expect(types[0]).toEqual({ name: "ADMISSION FEE", code: null });
  });

  it("skips a type whose code another type has, and names it", async () => {
    types = [{ name: "ZZ Admin Type", code: "adm" }];
    expect(await seedFeesSetup(db)).toEqual({
      groups: 7,
      types: 15,
      skippedTypes: ["Admission fee"],
    });
    expect(types.filter((t) => same(t.code, "ADM"))).toEqual([
      { name: "ZZ Admin Type", code: "adm" },
    ]);
  });
});
