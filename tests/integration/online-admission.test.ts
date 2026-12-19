// P-03 submitOnlineAdmission on the real database (school_test; BR-O1-
// BR-O3). Every test runs inside a transaction that is always rolled back;
// the action writes through it (@/lib/db is pointed at the transaction while
// a test runs), so no application, file row or counter is left behind.
// Stored files go to a temporary folder, removed at the end.
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

const current = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
  ip: "203.0.113.10",
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () => new Headers({ "x-forwarded-for": `${current.ip}, 10.0.0.1` }),
  ),
}));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  // The transaction's client while a test runs, the real one otherwise. A
  // transaction has no $transaction of its own: the work runs in it.
  const prisma = new Proxy(real.prisma, {
    get(target, key) {
      const tx = current.tx;
      if (tx && key === "$transaction") {
        return async (work: (client: Prisma.TransactionClient) => unknown) =>
          work(tx);
      }
      const client: object = tx ?? target;
      const value: unknown = Reflect.get(client, key);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
  return { prisma };
});

const uploadDir = await mkdtemp(path.join(tmpdir(), "sunrise-admission-"));
process.env.UPLOAD_DIR = uploadDir;
process.env.BETTER_AUTH_SECRET ??= "integration-test-secret-not-used-elsewhere";

const { prisma } = await import("@/lib/db");
const { submitOnlineAdmission } = await import("@/features/admission/actions");
const { nextApplicationNo, hashIp } = await import("@/features/admission/save");
const {
  ADMISSION_MESSAGES: M,
  admissionYear,
  applicationNumber,
} = await import("@/features/admission/rules");
const { todayAtSchool } = await import("@/lib/format");

afterAll(async () => {
  await rm(uploadDir, { recursive: true, force: true });
});

class Rollback extends Error {}

async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(
      async (tx) => {
        current.tx = tx;
        try {
          await work(tx);
        } finally {
          current.tx = null;
        }
        throw new Rollback();
      },
      { timeout: 30_000 },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

type Db = Prisma.TransactionClient;

/**
 * ZZ class (active setup with section A; section B not linked), an inactive
 * ZZ class with its own setup, an active and an inactive shift, and an
 * older session. The current session is the database's own (read only).
 */
async function fixture(db: Db) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await db.academicSession.findFirstOrThrow({
    where: { isCurrent: true, status: "ACTIVE" },
    select: { id: true },
  });
  const older = await db.academicSession.create({
    data: { name: `0-zz-${tag}`, status: "ACTIVE" },
  });
  const sectionA = await db.section.create({ data: { name: `ZZ A ${tag}` } });
  const sectionB = await db.section.create({ data: { name: `ZZ B ${tag}` } });
  const schoolClass = await db.schoolClass.create({
    data: { name: `ZZ Class ${tag}` },
  });
  await db.classSetup.create({
    data: {
      classId: schoolClass.id,
      sections: { create: [{ sectionId: sectionA.id }] },
    },
  });
  const closedClass = await db.schoolClass.create({
    data: { name: `ZZ Closed ${tag}`, status: "INACTIVE" },
  });
  await db.classSetup.create({
    data: {
      classId: closedClass.id,
      sections: { create: [{ sectionId: sectionA.id }] },
    },
  });
  const shift = await db.shift.create({ data: { name: `ZZ Day ${tag}` } });
  const closedShift = await db.shift.create({
    data: { name: `ZZ Night ${tag}`, status: "INACTIVE" },
  });
  return {
    sessionId: session.id,
    olderSessionId: older.id,
    classId: schoolClass.id,
    closedClassId: closedClass.id,
    sectionId: sectionA.id,
    unlinkedSectionId: sectionB.id,
    shiftId: shift.id,
    closedShiftId: closedShift.id,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (name: string) => new File([PNG], name, { type: "image/png" });
const pdf = (name: string) =>
  new File([new TextEncoder().encode("%PDF-1.4\n")], name, {
    type: "application/pdf",
  });

/** The form as the browser sends it: ZZ Test Student, no files. */
function form(f: Fixture, extra: Record<string, string | File> = {}): FormData {
  const data = new FormData();
  const fields: Record<string, string | File> = {
    firstName: "ZZ Test",
    lastName: "Student",
    email: "zz.parent@example.com",
    dateOfBirth: "2019-05-14",
    sessionId: String(f.sessionId),
    classId: String(f.classId),
    sectionId: String(f.sectionId),
    gender: "MALE",
    religion: "Islam",
    attendedPreviously: "false",
    guardianName: "ZZ Guardian",
    guardianPhone: "+880 1711-204518",
    ...extra,
  };
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

const year = admissionYear(todayAtSchool());

async function lastNo(db: Db, forYear = year): Promise<number> {
  const counter = await db.onlineAdmissionCounter.findUnique({
    where: { year: forYear },
  });
  return counter?.lastNo ?? 0;
}

const storedNames = () => readdir(uploadDir).catch(() => [] as string[]);

let ipCounter = 0;
/** A connection of its own, so one test's applications don't count in another's. */
function newIp(): void {
  ipCounter += 1;
  current.ip = `198.51.100.${ipCounter}`;
}

describe("submitOnlineAdmission (P-03)", () => {
  it("saves a PENDING application with its files and the next number", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      const before = await lastNo(db);
      const result = await submitOnlineAdmission(
        form(f, {
          shiftId: String(f.shiftId),
          attendedPreviously: "true",
          previousSchoolName: "Green Field School",
          studentImage: png("student.png"),
          guardianImage: png("guardian.png"),
          documentName: "Birth certificate",
          document: pdf("birth.pdf"),
        }),
      );
      const applicationNo = applicationNumber(year, before + 1);
      expect(result).toEqual({ ok: true, data: { applicationNo } });

      const saved = await db.onlineAdmission.findUniqueOrThrow({
        where: { applicationNo },
        include: { files: { orderBy: { kind: "asc" } } },
      });
      expect(saved).toMatchObject({
        firstName: "ZZ Test",
        status: "PENDING",
        shiftId: f.shiftId,
        attendedPreviously: true,
        previousSchoolName: "Green Field School",
        documentName: "Birth certificate",
        reviewedById: null,
        reviewedAt: null,
      });
      // Only the hash of the IP is kept.
      expect(saved.submittedIpHash).toBe(hashIp(current.ip));
      expect(saved.submittedIpHash).not.toContain(current.ip);
      expect(saved.files.map((file) => [file.kind, file.mimeType])).toEqual([
        ["STUDENT_IMAGE", "image/png"],
        ["GUARDIAN_IMAGE", "image/png"],
        ["DOCUMENT", "application/pdf"],
      ]);
      const names = await storedNames();
      for (const file of saved.files) expect(names).toContain(file.storageKey);
    });
  });

  it("numbers each application, never reuses a deleted one's number", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      const before = await lastNo(db);
      const first = await submitOnlineAdmission(form(f));
      expect(first).toEqual({
        ok: true,
        data: { applicationNo: applicationNumber(year, before + 1) },
      });
      await db.onlineAdmission.delete({
        where: { applicationNo: applicationNumber(year, before + 1) },
      });
      const second = await submitOnlineAdmission(form(f));
      expect(second).toEqual({
        ok: true,
        data: { applicationNo: applicationNumber(year, before + 2) },
      });
    });
  });

  it("starts each year at 0001", async () => {
    await rolledBack(async (db) => {
      // A year no application has, inside the rolled-back transaction.
      expect(await lastNo(db, 2099)).toBe(0);
      expect(await nextApplicationNo(db, 2099)).toBe("ADM-2099-0001");
      expect(await nextApplicationNo(db, 2099)).toBe("ADM-2099-0002");
      expect(await nextApplicationNo(db, 2098)).toBe("ADM-2098-0001");
    });
  });

  it("answers a filled hidden field with success but saves and numbers nothing", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      const before = await lastNo(db);
      const count = await db.onlineAdmission.count();
      const result = await submitOnlineAdmission(
        form(f, {
          officeNote: "http://spam.example",
          studentImage: png("a.png"),
        }),
      );
      expect(result).toEqual({ ok: true });
      expect(await db.onlineAdmission.count()).toBe(count);
      expect(await lastNo(db)).toBe(before);
    });
  });

  it("refuses the 6th application from one connection within an hour", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      for (let i = 0; i < 5; i += 1) {
        expect((await submitOnlineAdmission(form(f))).ok).toBe(true);
      }
      expect(await submitOnlineAdmission(form(f))).toEqual({
        ok: false,
        error: M.tooMany,
      });
      // Another connection may still apply.
      newIp();
      expect((await submitOnlineAdmission(form(f))).ok).toBe(true);
    });
  });

  it("refuses a choice the form doesn't offer (BR-O1)", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      const refused = (field: string, message: string) => ({
        ok: false,
        error: M.checkFields,
        fieldErrors: { [field]: message },
      });
      expect(
        await submitOnlineAdmission(
          form(f, { sectionId: String(f.unlinkedSectionId) }),
        ),
      ).toEqual(refused("sectionId", M.sectionUnavailable));
      expect(
        await submitOnlineAdmission(
          form(f, { classId: String(f.closedClassId) }),
        ),
      ).toEqual(refused("classId", M.classUnavailable));
      expect(
        await submitOnlineAdmission(
          form(f, { sessionId: String(f.olderSessionId) }),
        ),
      ).toEqual(refused("sessionId", M.sessionUnavailable));
      expect(
        await submitOnlineAdmission(
          form(f, { shiftId: String(f.closedShiftId) }),
        ),
      ).toEqual(refused("shiftId", M.shiftUnavailable));
      expect(
        await submitOnlineAdmission(form(f, { dateOfBirth: todayAtSchool() })),
      ).toEqual(refused("dateOfBirth", M.dateOfBirthNotPast));
    });
  });

  it("leaves no stored file when the save fails", async () => {
    await rolledBack(async (db) => {
      newIp();
      const f = await fixture(db);
      const before = await lastNo(db);
      // The next two numbers are taken already, so the save and its one
      // retry both fail.
      for (const n of [before + 1, before + 2]) {
        await db.onlineAdmission.create({
          data: {
            applicationNo: applicationNumber(year, n),
            sessionId: f.sessionId,
            classId: f.classId,
            sectionId: f.sectionId,
            firstName: "ZZ Test",
            lastName: "Taken",
            email: "zz.taken@example.com",
            dateOfBirth: new Date("2019-05-14T00:00:00Z"),
            gender: "FEMALE",
            religion: "Islam",
            guardianName: "ZZ Guardian",
            guardianPhone: "01711204518",
            submittedIpHash: "0".repeat(64),
          },
        });
      }
      const files = await storedNames();
      const result = await submitOnlineAdmission(
        form(f, {
          studentImage: png("student.png"),
          documentName: "Birth certificate",
          document: pdf("birth.pdf"),
        }),
      );
      expect(result).toEqual({ ok: false, error: M.sendFailed });
      expect(await storedNames()).toEqual(files);
    });
  });
});
