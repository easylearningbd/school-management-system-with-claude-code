// fees_group and fees_type on the real database (school_test): the fees
// seed run twice inserts nothing the second time and changes no row; names
// are unique ignoring case (BR-G1); a fees type's code is unique ignoring
// case, and any number of types can have no code (NULL). These are the
// last word behind the actions' checks. Everything happens inside a
// transaction that is always rolled back.
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  BASE_FEES_GROUPS,
  BASE_FEES_TYPES,
  seedFeesSetup,
} from "../../prisma/seed-fees";

// crud.ts (uniqueIndexOf, prismaCode) is server-only.
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { prismaCode, uniqueIndexOf } = await import("@/lib/crud");

class Rollback extends Error {}

/** Runs `work` in a transaction and undoes everything it wrote. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(async (tx) => {
      await work(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

/** The error a write throws, or a failure when it succeeds. */
async function refusal(write: Promise<unknown>): Promise<unknown> {
  try {
    await write;
  } catch (error) {
    return error;
  }
  throw new Error("the database accepted the write");
}

const tag = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

describe("the fees seed on school_test", () => {
  it("inserts nothing the second time and changes nothing", async () => {
    await rolledBack(async (tx) => {
      await seedFeesSetup(tx);
      const groups = await tx.feesGroup.findMany({ orderBy: { id: "asc" } });
      const types = await tx.feesType.findMany({ orderBy: { id: "asc" } });

      expect(await seedFeesSetup(tx)).toEqual({
        groups: 0,
        types: 0,
        skippedTypes: [],
      });
      expect(await tx.feesGroup.findMany({ orderBy: { id: "asc" } })).toEqual(
        groups,
      );
      expect(await tx.feesType.findMany({ orderBy: { id: "asc" } })).toEqual(
        types,
      );

      // Whatever the database held before, the 7 groups and 16 types are
      // there, each once (names ignore case).
      const lower = (rows: { name: string }[]) =>
        rows.map((row) => row.name.toLowerCase());
      const groupNames = lower(groups);
      const typeNames = lower(types);
      for (const { name } of BASE_FEES_GROUPS) {
        expect(groupNames.filter((n) => n === name.toLowerCase())).toHaveLength(
          1,
        );
      }
      for (const { name } of BASE_FEES_TYPES) {
        expect(typeNames.filter((n) => n === name.toLowerCase())).toHaveLength(
          1,
        );
      }
    });
  });
});

describe("fees_group and fees_type indexes", () => {
  it("refuse a group or type name in another case (BR-G1)", async () => {
    await rolledBack(async (tx) => {
      const name = `ZZ Int Group ${tag()}`;
      await tx.feesGroup.create({ data: { name } });
      const group = await refusal(
        tx.feesGroup.create({ data: { name: name.toUpperCase() } }),
      );
      expect(prismaCode(group)).toBe("P2002");
      expect(uniqueIndexOf(group)).toBe("fees_group_name_key");

      const typeName = `ZZ Int Type ${tag()}`;
      await tx.feesType.create({ data: { name: typeName } });
      const type = await refusal(
        tx.feesType.create({ data: { name: typeName.toLowerCase() } }),
      );
      expect(prismaCode(type)).toBe("P2002");
      expect(uniqueIndexOf(type)).toBe("fees_type_name_key");
    });
  });

  it("refuse a code another type has, in another case", async () => {
    await rolledBack(async (tx) => {
      const code = `ZZ-${tag()}`.slice(0, 20).toUpperCase();
      await tx.feesType.create({
        data: { name: `ZZ Int Type ${tag()}`, code },
      });
      const error = await refusal(
        tx.feesType.create({
          data: { name: `ZZ Int Type ${tag()}`, code: code.toLowerCase() },
        }),
      );
      expect(prismaCode(error)).toBe("P2002");
      expect(uniqueIndexOf(error)).toBe("fees_type_code_key");
    });
  });

  it("take any number of types with no code (NULL)", async () => {
    await rolledBack(async (tx) => {
      const a = await tx.feesType.create({
        data: { name: `ZZ Int Type ${tag()} A`, code: null },
      });
      const b = await tx.feesType.create({
        data: { name: `ZZ Int Type ${tag()} B` },
      });
      expect([a.code, b.code]).toEqual([null, null]);
      const group = await tx.feesGroup.create({
        data: { name: `ZZ Int Group ${tag()}` },
      });
      // The defaults: not for online admission, Active.
      expect([group.isOnlineAdmissionFee, group.status]).toEqual([
        false,
        "ACTIVE",
      ]);
    });
  });
});
