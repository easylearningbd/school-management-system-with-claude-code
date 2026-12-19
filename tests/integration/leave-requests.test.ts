// The leave request actions on the real database (school_test; A-42,
// BR-L1-BR-L4, BR-T5, OQ-22). Most tests run inside a transaction that is
// always rolled back; the actions write through it (@/lib/db is pointed at
// the transaction while a test runs). The row-lock tests need two real
// transactions, so they commit their own ZZ records and delete exactly
// those again.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

const current = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
  role: "admin" as "admin" | "teacher" | "student",
  userId: "",
  sessionId: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({
    id: current.sessionId,
    name: "test",
  })),
  getCurrentSession: vi.fn(async () => ({
    id: current.sessionId,
    name: "test",
  })),
}));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(current.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: current.userId, role: current.role } };
  }),
  teacherAttendanceScope: () => ({}),
}));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  // The transaction's client while a test runs, the real one otherwise. A
  // transaction has no $transaction of its own: a batch runs in it, in order.
  const prisma = new Proxy(real.prisma, {
    get(target, key) {
      const tx = current.tx;
      if (tx && key === "$transaction") {
        return async (batch: unknown) => {
          if (typeof batch === "function") return batch(tx);
          const results: unknown[] = [];
          for (const query of batch as Promise<unknown>[]) {
            results.push(await query);
          }
          return results;
        };
      }
      const client: object = tx ?? target;
      const value: unknown = Reflect.get(client, key);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
  return { prisma };
});

// Stored attachments go to a folder of their own, never the dev uploads.
const uploadDir = await mkdtemp(path.join(tmpdir(), "sunrise-leave-"));
process.env.UPLOAD_DIR = uploadDir;

const { prisma } = await import("@/lib/db");
const { createLeaveRequest, updateLeaveRequest, deleteLeaveRequest } =
  await import("@/features/leave/requests/actions");
const { createMyLeaveRequest, updateMyLeaveRequest, deleteMyLeaveRequest } =
  await import("@/features/leave/student-leave/actions");
const { getMyLeaveRequest, listMyLeaveRequests } =
  await import("@/features/leave/student-leave/queries");
const { studentLeaveHistory, studentLeaveSummary } =
  await import("@/features/leave/history");
const { LEAVE_MESSAGES: M } = await import("@/features/leave/rules");
const { lockStudent } = await import("@/features/leave/save");
const { findServedFile } = await import("@/lib/uploads");
const { saveDailyAttendance } = await import("@/features/attendance/actions");
const { deleteStudent } = await import("@/features/students/students/actions");
const { STUDENT_MESSAGES } = await import("@/features/students/students/rules");
const { formatCalendarDate, fromIsoDate, todayAtSchool } =
  await import("@/lib/format");

afterAll(async () => {
  await rm(uploadDir, { recursive: true, force: true });
});

class Rollback extends Error {}

/** Runs `work` in a transaction the actions write through, and undoes it all. */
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
 * ZZ A: students 1 and 2 and an inactive student 3; ZZ B: student 4. Two
 * admins; an active, an inactive and a teacher leave type.
 */
async function fixture(db: Db) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await db.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const sessionId = session.id;
  current.sessionId = sessionId;
  const schoolClass = await db.schoolClass.create({
    data: { name: `ZZ Int LV Class ${tag}` },
  });
  const secA = await db.section.create({ data: { name: `ZZ Int LA ${tag}` } });
  const secB = await db.section.create({ data: { name: `ZZ Int LB ${tag}` } });
  const userIds: string[] = [];
  const user = async (id: string, role: string, name = `ZZ Int ${id}`) => {
    const created = await db.user.create({
      data: {
        id: `zz-int-lv-${tag}-${id}`,
        name,
        email: `zz-int-lv-${tag}-${id}@school.test`,
        role,
      },
    });
    userIds.push(created.id);
    return created;
  };
  const admin = await user("a1", "admin", "ZZ Int Admin One");
  const admin2 = await user("a2", "admin", "ZZ Int Admin Two");
  const guardian = await db.guardian.create({
    data: {
      name: `ZZ Int LV Guardian ${tag}`,
      phone: `+880${Date.now() % 1e8}`,
      phoneDigits: `881${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });
  const type = (name: string, data: Partial<Prisma.LeaveTypeCreateInput>) =>
    db.leaveType.create({ data: { name: `${name} ${tag}`, ...data } });
  const sick = await type("ZZ Int Sick", {});
  const closed = await type("ZZ Int Closed", { status: "INACTIVE" });
  const teacherType = await type("ZZ Int Staff", { role: "TEACHER" });

  async function student(
    no: number,
    sectionId: number,
    status: "ACTIVE" | "INACTIVE" = "ACTIVE",
  ) {
    const login = await user(`s${no}`, "student");
    const created = await db.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZL${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Student ${no}`,
        dateOfBirth: new Date("2015-01-01"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
        status,
      },
    });
    await db.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId,
        classId: schoolClass.id,
        sectionId,
        rollNo: no,
      },
    });
    return { id: created.id, userId: login.id };
  }
  const s1 = await student(1, secA.id);
  const s2 = await student(2, secA.id);
  const s3 = await student(3, secA.id, "INACTIVE");
  const s4 = await student(4, secB.id);
  current.role = "admin";
  current.userId = admin.id;
  return {
    sessionId,
    classId: schoolClass.id,
    secA: secA.id,
    secB: secB.id,
    guardianId: guardian.id,
    userIds,
    admin: admin.id,
    admin2: admin2.id,
    sick: sick.id,
    closed: closed.id,
    teacherType: teacherType.id,
    s1,
    s2,
    s3,
    s4,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** The admin form as FormData: student 1 of ZZ A, 20-22 Dec, Pending. */
function form(f: Fixture, overrides: Record<string, string | Blob> = {}) {
  const data = new FormData();
  const values: Record<string, string | Blob> = {
    classId: String(f.classId),
    sectionId: String(f.secA),
    studentId: String(f.s1.id),
    leaveTypeId: String(f.sick),
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    status: "PENDING",
    description: "",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

async function saved(db: Db, id: number) {
  return db.leaveRequest.findUniqueOrThrow({
    where: { id },
    select: {
      sessionId: true,
      studentId: true,
      leaveTypeId: true,
      startDate: true,
      endDate: true,
      days: true,
      description: true,
      status: true,
      requestedById: true,
      approvedById: true,
      approvedAt: true,
      updatedById: true,
      attachmentFileId: true,
    },
  });
}

function idOf(result: Awaited<ReturnType<typeof createLeaveRequest>>): number {
  if (!result.ok) throw new Error(`not saved: ${result.error}`);
  if (!result.data) throw new Error("saved without an id");
  return result.data.id;
}

describe("createLeaveRequest", () => {
  it("saves a Pending request: days counted here, the admin as requester, no decision", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(
        await createLeaveRequest(
          form(f, { description: " Fever ", days: "9" }),
        ),
      );
      expect(await saved(tx, id)).toEqual({
        sessionId: f.sessionId,
        studentId: f.s1.id,
        leaveTypeId: f.sick,
        startDate: new Date("2026-12-20T00:00:00.000Z"),
        endDate: new Date("2026-12-22T00:00:00.000Z"),
        days: 3,
        description: "Fever",
        status: "PENDING",
        requestedById: f.admin,
        approvedById: null,
        approvedAt: null,
        updatedById: f.admin,
        attachmentFileId: null,
      });
    });
  });

  it("records who approved or rejected it, and when (BR-L4)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const before = Date.now();
      const approved = await saved(
        tx,
        idOf(await createLeaveRequest(form(f, { status: "APPROVED" }))),
      );
      expect(approved.approvedById).toBe(f.admin);
      expect(approved.approvedAt?.getTime()).toBeGreaterThanOrEqual(
        before - 1000,
      );
      const rejected = await saved(
        tx,
        idOf(
          await createLeaveRequest(
            form(f, { studentId: String(f.s2.id), status: "REJECTED" }),
          ),
        ),
      );
      expect(rejected.approvedById).toBe(f.admin);
    });
  });

  it("refuses a request that shares a day with a Pending or Approved one (BR-L3)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      idOf(await createLeaveRequest(form(f)));
      const before = await tx.leaveRequest.count({
        where: { studentId: f.s1.id },
      });
      // 22 Dec is shared: touching ranges overlap.
      expect(
        await createLeaveRequest(
          form(f, { startDate: "2026-12-22", endDate: "2026-12-24" }),
        ),
      ).toEqual({
        ok: false,
        error:
          "ZZ Int Student 1 already has a pending or approved leave for 20 Dec 2026 – 22 Dec 2026.",
      });
      expect(
        await tx.leaveRequest.count({ where: { studentId: f.s1.id } }),
      ).toBe(before);
      // The next day is free; so is another student.
      idOf(
        await createLeaveRequest(
          form(f, { startDate: "2026-12-23", endDate: "2026-12-23" }),
        ),
      );
      idOf(await createLeaveRequest(form(f, { studentId: String(f.s2.id) })));
    });
  });

  it("lets a Rejected request's days be asked for again", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      idOf(await createLeaveRequest(form(f, { status: "REJECTED" })));
      idOf(await createLeaveRequest(form(f)));
    });
  });

  it("refuses a student who isn't actively enrolled in the chosen class-section", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const notListed = {
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: { studentId: M.studentNotListed },
      };
      // Student 4 is in ZZ B; student 3 is inactive.
      expect(
        await createLeaveRequest(form(f, { studentId: String(f.s4.id) })),
      ).toEqual(notListed);
      expect(
        await createLeaveRequest(form(f, { studentId: String(f.s3.id) })),
      ).toEqual(notListed);
      expect(
        await tx.leaveRequest.count({
          where: { studentId: { in: [f.s3.id, f.s4.id] } },
        }),
      ).toBe(0);
    });
  });

  it("refuses an inactive leave type and a teacher one (BR-L2)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      for (const leaveTypeId of [f.closed, f.teacherType]) {
        expect(
          await createLeaveRequest(
            form(f, { leaveTypeId: String(leaveTypeId) }),
          ),
        ).toMatchObject({
          ok: false,
          fieldErrors: { leaveTypeId: M.leaveTypeUnavailable },
        });
      }
    });
  });

  it("stores an attachment that only admins and the student may open", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const pdf = new File(
        [new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])],
        "doctor.pdf",
      );
      const id = idOf(await createLeaveRequest(form(f, { attachment: pdf })));
      const { attachmentFileId } = await saved(tx, id);
      expect(attachmentFileId).not.toBeNull();
      const file = await findServedFile(attachmentFileId ?? 0);
      expect(file?.originalName).toBe("doctor.pdf");
      expect(file?.use.leaveAttachmentOf).toBe(f.s1.userId);
      // A Word file is refused, and nothing is saved.
      const doc = new File(
        [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
        "a.doc",
      );
      expect(
        await createLeaveRequest(
          form(f, { studentId: String(f.s2.id), attachment: doc }),
        ),
      ).toMatchObject({
        ok: false,
        fieldErrors: {
          attachment: "Attachment must be a PDF, JPG or PNG file",
        },
      });
    });
  });

  it("refuses a teacher and a student before anything is read", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      for (const role of ["teacher", "student"] as const) {
        current.role = role;
        await expect(createLeaveRequest(form(f))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(updateLeaveRequest(1, form(f))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(deleteLeaveRequest(1)).rejects.toThrow("NEXT_REDIRECT");
      }
      current.role = "admin";
    });
  });
});

describe("updateLeaveRequest", () => {
  it("records the deciding admin, keeps them while the decision stays, clears it back to Pending", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(await createLeaveRequest(form(f)));
      idOf(await updateLeaveRequest(id, form(f, { status: "APPROVED" })));
      const approved = await saved(tx, id);
      expect(approved.approvedById).toBe(f.admin);

      // Another admin edits the description: the approval stays theirs.
      current.userId = f.admin2;
      idOf(
        await updateLeaveRequest(
          id,
          form(f, { status: "APPROVED", description: "Note" }),
        ),
      );
      const kept = await saved(tx, id);
      expect(kept.approvedById).toBe(f.admin);
      expect(kept.approvedAt).toEqual(approved.approvedAt);
      expect(kept.updatedById).toBe(f.admin2);
      expect(kept.requestedById).toBe(f.admin);

      idOf(await updateLeaveRequest(id, form(f, { status: "REJECTED" })));
      expect((await saved(tx, id)).approvedById).toBe(f.admin2);
      idOf(await updateLeaveRequest(id, form(f, { status: "PENDING" })));
      const pending = await saved(tx, id);
      expect(pending.approvedById).toBeNull();
      expect(pending.approvedAt).toBeNull();
    });
  });

  it("checks the overlap without the request itself, and recounts the days", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(await createLeaveRequest(form(f)));
      idOf(
        await updateLeaveRequest(
          id,
          form(f, { startDate: "2026-12-21", endDate: "2026-12-25" }),
        ),
      );
      expect((await saved(tx, id)).days).toBe(5);
      const other = idOf(
        await createLeaveRequest(
          form(f, { startDate: "2026-12-28", endDate: "2026-12-29" }),
        ),
      );
      expect(
        await updateLeaveRequest(
          other,
          form(f, { startDate: "2026-12-25", endDate: "2026-12-29" }),
        ),
      ).toEqual({
        ok: false,
        error:
          "ZZ Int Student 1 already has a pending or approved leave for 21 Dec 2026 – 25 Dec 2026.",
      });
    });
  });

  it("keeps the request's own student and leave type even when no longer on offer", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(await createLeaveRequest(form(f)));
      await tx.student.update({
        where: { id: f.s1.id },
        data: { status: "INACTIVE" },
      });
      await tx.leaveRequest.update({
        where: { id },
        data: { leaveTypeId: f.closed },
      });
      idOf(
        await updateLeaveRequest(
          id,
          form(f, { leaveTypeId: String(f.closed), status: "APPROVED" }),
        ),
      );
      // Moving it to another inactive choice is refused.
      expect(
        await updateLeaveRequest(id, form(f, { studentId: String(f.s3.id) })),
      ).toMatchObject({ fieldErrors: { studentId: M.studentNotListed } });
    });
  });

  it("replaces and removes the attachment, its file row too", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const png = (name: string) =>
        new File(
          [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
          name,
        );
      const id = idOf(
        await createLeaveRequest(form(f, { attachment: png("a.png") })),
      );
      const first = (await saved(tx, id)).attachmentFileId;
      idOf(await updateLeaveRequest(id, form(f, { attachment: png("b.png") })));
      const second = (await saved(tx, id)).attachmentFileId;
      expect(second).not.toBe(first);
      expect(await tx.uploadedFile.count({ where: { id: first ?? 0 } })).toBe(
        0,
      );
      idOf(await updateLeaveRequest(id, form(f, { removeAttachment: "true" })));
      expect((await saved(tx, id)).attachmentFileId).toBeNull();
      expect(await tx.uploadedFile.count({ where: { id: second ?? 0 } })).toBe(
        0,
      );
    });
  });

  it("answers Not Found for a request of another session, or one that is gone", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(await createLeaveRequest(form(f)));
      current.sessionId = f.sessionId + 100_000;
      expect(await updateLeaveRequest(id, form(f))).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await deleteLeaveRequest(id)).toMatchObject({
        code: "NOT_FOUND",
      });
      current.sessionId = f.sessionId;
      expect(await deleteLeaveRequest(id)).toEqual({ ok: true });
      expect(await tx.leaveRequest.count({ where: { id } })).toBe(0);
      expect(await deleteLeaveRequest(id)).toMatchObject({
        code: "NOT_FOUND",
      });
    });
  });
});

/** The student's own form as FormData: 20-22 Dec. */
function myForm(f: Fixture, overrides: Record<string, string | Blob> = {}) {
  const data = new FormData();
  const values: Record<string, string | Blob> = {
    leaveTypeId: String(f.sick),
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    description: "",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

/** Signs in as a fixture student. */
function signInAs(student: { userId: string }): void {
  current.role = "student";
  current.userId = student.userId;
}

describe("the student's own requests (S-07, S-08)", () => {
  it("saves a request as Pending for the signed-in student, whatever else is sent", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs(f.s1);
      const id = idOf(
        await createMyLeaveRequest(
          myForm(f, {
            status: "APPROVED",
            studentId: String(f.s2.id),
            classId: String(f.classId),
            sectionId: String(f.secB),
          }),
        ),
      );
      expect(await saved(tx, id)).toMatchObject({
        sessionId: f.sessionId,
        studentId: f.s1.id,
        status: "PENDING",
        days: 3,
        requestedById: f.s1.userId,
        updatedById: f.s1.userId,
        approvedById: null,
        approvedAt: null,
      });
    });
  });

  it("refuses an overlap with the student's own words, and a student not enrolled", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs(f.s1);
      idOf(await createMyLeaveRequest(myForm(f)));
      expect(
        await createMyLeaveRequest(
          myForm(f, { startDate: "2026-12-21", endDate: "2026-12-23" }),
        ),
      ).toEqual({
        ok: false,
        error:
          "You already have a pending or approved leave for 20 Dec 2026 – 22 Dec 2026.",
      });
      // Student 3 is inactive.
      signInAs(f.s3);
      expect(await createMyLeaveRequest(myForm(f))).toEqual({
        ok: false,
        error: M.notEnrolled,
      });
    });
  });

  it("changes a Pending request, not a decided one, and never its status", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs(f.s1);
      const id = idOf(await createMyLeaveRequest(myForm(f)));
      idOf(
        await updateMyLeaveRequest(
          id,
          myForm(f, { endDate: "2026-12-23", status: "APPROVED" }),
        ),
      );
      expect(await saved(tx, id)).toMatchObject({
        status: "PENDING",
        days: 4,
        approvedById: null,
      });

      // The admin decides it: the student can no longer change it.
      current.role = "admin";
      current.userId = f.admin;
      idOf(
        await updateLeaveRequest(
          id,
          form(f, { endDate: "2026-12-23", status: "APPROVED" }),
        ),
      );
      signInAs(f.s1);
      const reviewed = {
        ok: false,
        error: "This request was already reviewed, so it can't be changed.",
        code: "STALE",
      };
      expect(
        await updateMyLeaveRequest(id, myForm(f, { endDate: "2026-12-30" })),
      ).toEqual(reviewed);
      expect(await deleteMyLeaveRequest(id)).toEqual(reviewed);
      expect(await saved(tx, id)).toMatchObject({
        status: "APPROVED",
        days: 4,
      });
    });
  });

  it("treats another student's request as not there", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs(f.s2);
      const theirs = idOf(await createMyLeaveRequest(myForm(f)));
      signInAs(f.s1);
      expect(await updateMyLeaveRequest(theirs, myForm(f))).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await deleteMyLeaveRequest(theirs)).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await getMyLeaveRequest(f.s1.id, f.sessionId, theirs)).toBeNull();
      expect(await tx.leaveRequest.count({ where: { id: theirs } })).toBe(1);
      const mine = await listMyLeaveRequests(f.s1.id, f.sessionId, {});
      expect(mine.total).toBe(0);
    });
  });

  it("deletes a Pending request with its attachment", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs(f.s1);
      const jpg = new File(
        [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])],
        "note.jpg",
      );
      const id = idOf(
        await createMyLeaveRequest(myForm(f, { attachment: jpg })),
      );
      const fileId = (await saved(tx, id)).attachmentFileId ?? 0;
      expect(fileId).toBeGreaterThan(0);
      expect(await deleteMyLeaveRequest(id)).toEqual({ ok: true });
      expect(await tx.leaveRequest.count({ where: { id } })).toBe(0);
      expect(await tx.uploadedFile.count({ where: { id: fileId } })).toBe(0);
    });
  });

  it("refuses an admin and a teacher before anything is read", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      for (const role of ["admin", "teacher"] as const) {
        current.role = role;
        await expect(createMyLeaveRequest(myForm(f))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(updateMyLeaveRequest(1, myForm(f))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(deleteMyLeaveRequest(1)).rejects.toThrow("NEXT_REDIRECT");
      }
    });
  });
});

describe("Student Details: the Leave tab and the top card", () => {
  it("counts the student's requests by status, the approved days, and lists them newest first", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const ask = async (
        studentId: number,
        startDate: string,
        endDate: string,
        status: string,
      ) =>
        idOf(
          await createLeaveRequest(
            form(f, {
              studentId: String(studentId),
              startDate,
              endDate,
              status,
            }),
          ),
        );
      await ask(f.s1.id, "2026-12-20", "2026-12-22", "APPROVED");
      await ask(f.s1.id, "2026-12-24", "2026-12-24", "PENDING");
      const newest = await ask(f.s1.id, "2026-12-26", "2026-12-27", "REJECTED");
      // Another student's request counts for nobody else.
      await ask(f.s2.id, "2026-12-20", "2026-12-25", "APPROVED");

      expect(await studentLeaveSummary(f.s1.id, f.sessionId)).toEqual({
        total: 3,
        approved: 1,
        pending: 1,
        rejected: 1,
        approvedDays: 3,
      });
      expect(await studentLeaveSummary(f.s1.id, null)).toMatchObject({
        total: 0,
        approvedDays: 0,
      });

      const history = await studentLeaveHistory(f.s1.id, f.sessionId, {
        page: 1,
        perPage: 10,
      });
      expect(history.total).toBe(3);
      expect(history.rows[0]).toEqual({
        id: newest,
        dates: "26 Dec 2026 – 27 Dec 2026",
        leaveType: expect.stringMatching(/^ZZ Int Sick /),
        days: 2,
        status: "REJECTED",
        requestedBy: "ZZ Int Admin One",
        approvedBy: "ZZ Int Admin One",
      });
      expect(history.rows.map((row) => [row.days, row.status])).toEqual([
        [2, "REJECTED"],
        [1, "PENDING"],
        [3, "APPROVED"],
      ]);
      expect(history.rows[1]?.approvedBy).toBeNull();
    });
  });
});

describe("the attendance guard (BR-T5)", () => {
  /** Attendance of `studentId` on `date`, made directly. */
  async function attendance(
    tx: Db,
    f: Fixture,
    studentId: number,
    date: string,
    kind: "daily" | "subject",
    status: "LEAVE" | "PRESENT" = "LEAVE",
  ) {
    const common = {
      sessionId: f.sessionId,
      studentId,
      classId: f.classId,
      sectionId: f.secA,
      date: fromIsoDate(date),
      status,
      createdById: f.admin,
      updatedById: f.admin,
    };
    if (kind === "daily") {
      return tx.attendance.create({ data: common, select: { id: true } });
    }
    const code = `ZZLV${Math.random().toString(36).slice(2, 10)}`;
    const subject = await tx.subject.create({
      data: {
        name: `ZZ Int LV Sub ${code}`,
        code,
        category: "MANDATORY",
        type: "THEORY",
      },
    });
    return tx.subjectAttendance.create({
      data: { ...common, subjectId: subject.id },
      select: { id: true },
    });
  }

  const recorded = (date: string) =>
    `Attendance already records Leave for ZZ Int Student 1 on ${date}. Change that attendance first.`;

  it("keeps approved leave under Leave attendance: no Pending, Rejected, shorter dates, other student or delete", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(
        await createLeaveRequest(form(f, { status: "APPROVED" })),
      );
      await attendance(tx, f, f.s1.id, "2026-12-21", "daily");
      const refusal = { ok: false, error: recorded("21 Dec 2026") };

      const changes: Record<string, string>[] = [
        { status: "PENDING" },
        { status: "REJECTED" },
        { startDate: "2026-12-22", endDate: "2026-12-24" },
        { startDate: "2026-12-20", endDate: "2026-12-20" },
        { studentId: String(f.s2.id) },
      ];
      for (const overrides of changes) {
        expect(
          await updateLeaveRequest(
            id,
            form(f, { status: "APPROVED", ...overrides }),
          ),
        ).toEqual(refusal);
      }
      expect(await deleteLeaveRequest(id)).toEqual(refusal);
      expect(await saved(tx, id)).toMatchObject({
        studentId: f.s1.id,
        status: "APPROVED",
        startDate: fromIsoDate("2026-12-20"),
        endDate: fromIsoDate("2026-12-22"),
      });

      // Still covering the 21st: dates that move, a new description.
      expect(
        await updateLeaveRequest(
          id,
          form(f, {
            status: "APPROVED",
            startDate: "2026-12-21",
            endDate: "2026-12-23",
            description: "Moved by a day",
          }),
        ),
      ).toEqual({ ok: true, data: { id } });
    });
  });

  it("counts subject attendance too, and lets go once that attendance changes", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(
        await createLeaveRequest(form(f, { status: "APPROVED" })),
      );
      // Present on the 21st holds nothing; Leave in a subject on the 22nd does.
      await attendance(tx, f, f.s1.id, "2026-12-21", "daily", "PRESENT");
      const record = await attendance(tx, f, f.s1.id, "2026-12-22", "subject");
      expect(await updateLeaveRequest(id, form(f))).toEqual({
        ok: false,
        error: recorded("22 Dec 2026"),
      });

      await tx.subjectAttendance.update({
        where: { id: record.id },
        data: { status: "PRESENT" },
      });
      expect(await updateLeaveRequest(id, form(f))).toEqual({
        ok: true,
        data: { id },
      });
      expect(await saved(tx, id)).toMatchObject({
        status: "PENDING",
        approvedById: null,
      });
      expect(await deleteLeaveRequest(id)).toEqual({ ok: true });
    });
  });

  it("names the first such date, and guards no request that wasn't approved", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const id = idOf(
        await createLeaveRequest(
          form(f, { status: "APPROVED", endDate: "2026-12-26" }),
        ),
      );
      await attendance(tx, f, f.s1.id, "2026-12-25", "daily");
      await attendance(tx, f, f.s1.id, "2026-12-23", "subject");
      expect(await deleteLeaveRequest(id)).toEqual({
        ok: false,
        error: recorded("23 Dec 2026"),
      });

      // A rejected request of student 2: nothing to keep.
      const rejected = idOf(
        await createLeaveRequest(
          form(f, { studentId: String(f.s2.id), status: "REJECTED" }),
        ),
      );
      await attendance(tx, f, f.s2.id, "2026-12-21", "daily");
      expect(await deleteLeaveRequest(rejected)).toEqual({ ok: true });
    });
  });

  it("keeps a student with leave requests: the student delete says they have records", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      idOf(await createLeaveRequest(form(f)));
      expect(await deleteStudent(f.s1.id)).toEqual({
        ok: false,
        error: STUDENT_MESSAGES.hasRecords,
        code: "IN_USE",
      });
      expect(await tx.student.count({ where: { id: f.s1.id } })).toBe(1);
    });
  });
});

/** The school's calendar date `days` from today: "2026-12-19". */
function schoolDay(days: number): string {
  const today = new Date(`${todayAtSchool()}T00:00:00.000Z`);
  today.setUTCDate(today.getUTCDate() + days);
  return today.toISOString().slice(0, 10);
}

/** Deletes exactly the records a committed fixture made, newest first. */
async function removeFixture(f: Fixture): Promise<void> {
  const students = [f.s1.id, f.s2.id, f.s3.id, f.s4.id];
  await prisma.attendance.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.leaveRequest.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.studentEnrollment.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.student.deleteMany({ where: { id: { in: students } } });
  await prisma.guardian.deleteMany({ where: { id: f.guardianId } });
  await prisma.user.deleteMany({ where: { id: { in: f.userIds } } });
  await prisma.leaveType.deleteMany({
    where: { id: { in: [f.sick, f.closed, f.teacherType] } },
  });
  await prisma.section.deleteMany({ where: { id: { in: [f.secA, f.secB] } } });
  await prisma.schoolClass.deleteMany({ where: { id: f.classId } });
}

describe("the student row lock (BR-L3)", () => {
  it("makes a save wait for another one, then see what it committed", async () => {
    const f = await prisma.$transaction((tx) => fixture(tx), {
      timeout: 30_000,
    });
    try {
      let locked!: () => void;
      const lockHeld = new Promise<void>((resolve) => {
        locked = resolve;
      });
      // Another save holds the student's row while the action starts.
      const first = prisma.$transaction(
        async (tx) => {
          await lockStudent(tx, f.s1.id);
          locked();
          await new Promise((resolve) => setTimeout(resolve, 800));
          await tx.leaveRequest.create({
            data: {
              sessionId: f.sessionId,
              studentId: f.s1.id,
              leaveTypeId: f.sick,
              startDate: new Date("2026-12-20T00:00:00.000Z"),
              endDate: new Date("2026-12-22T00:00:00.000Z"),
              days: 3,
              requestedById: f.admin,
              updatedById: f.admin,
            },
          });
        },
        { timeout: 10_000 },
      );
      await lockHeld;
      const second = createLeaveRequest(
        form(f, { startDate: "2026-12-21", endDate: "2026-12-23" }),
      );
      const [, result] = await Promise.all([first, second]);
      expect(result).toEqual({
        ok: false,
        error:
          "ZZ Int Student 1 already has a pending or approved leave for 20 Dec 2026 – 22 Dec 2026.",
      });
      expect(
        await prisma.leaveRequest.count({ where: { studentId: f.s1.id } }),
      ).toBe(1);
    } finally {
      await removeFixture(f);
    }
  });

  it("makes an attendance save of Leave wait for a change to the leave, then see it", async () => {
    const f = await prisma.$transaction((tx) => fixture(tx), {
      timeout: 30_000,
    });
    try {
      const id = idOf(
        await createLeaveRequest(
          form(f, {
            status: "APPROVED",
            startDate: schoolDay(-1),
            endDate: schoolDay(1),
          }),
        ),
      );
      let locked!: () => void;
      const lockHeld = new Promise<void>((resolve) => {
        locked = resolve;
      });
      // A leave change holds the student's row, then takes the approval away.
      const change = prisma.$transaction(
        async (tx) => {
          await lockStudent(tx, f.s1.id);
          locked();
          await new Promise((resolve) => setTimeout(resolve, 800));
          await tx.leaveRequest.update({
            where: { id },
            data: { status: "PENDING", approvedById: null, approvedAt: null },
          });
        },
        { timeout: 10_000 },
      );
      await lockHeld;
      const save = saveDailyAttendance({
        classId: f.classId,
        sectionId: f.secA,
        departmentId: null,
        date: schoolDay(0),
        holiday: false,
        rows: [{ studentId: f.s1.id, status: "LEAVE", note: "" }],
      });
      const [, result] = await Promise.all([change, save]);
      expect(result).toMatchObject({
        ok: false,
        error: "Leave can be chosen only for students on approved leave.",
      });
      expect(
        await prisma.attendance.count({ where: { studentId: f.s1.id } }),
      ).toBe(0);
    } finally {
      await removeFixture(f);
    }
  });

  it("makes a change to the leave wait for an attendance save of Leave, then see it", async () => {
    const f = await prisma.$transaction((tx) => fixture(tx), {
      timeout: 30_000,
    });
    try {
      const dates = { startDate: schoolDay(-1), endDate: schoolDay(1) };
      const id = idOf(
        await createLeaveRequest(form(f, { status: "APPROVED", ...dates })),
      );
      let locked!: () => void;
      const lockHeld = new Promise<void>((resolve) => {
        locked = resolve;
      });
      // An attendance save of Leave holds the student's row.
      const save = prisma.$transaction(
        async (tx) => {
          await lockStudent(tx, f.s1.id);
          locked();
          await new Promise((resolve) => setTimeout(resolve, 800));
          await tx.attendance.create({
            data: {
              sessionId: f.sessionId,
              studentId: f.s1.id,
              classId: f.classId,
              sectionId: f.secA,
              date: fromIsoDate(schoolDay(0)),
              status: "LEAVE",
              createdById: f.admin,
              updatedById: f.admin,
            },
          });
        },
        { timeout: 10_000 },
      );
      await lockHeld;
      const change = updateLeaveRequest(
        id,
        form(f, { status: "PENDING", ...dates }),
      );
      const [, result] = await Promise.all([save, change]);
      expect(result).toEqual({
        ok: false,
        error: `Attendance already records Leave for ZZ Int Student 1 on ${formatCalendarDate(fromIsoDate(schoolDay(0)))}. Change that attendance first.`,
      });
      expect(
        (await prisma.leaveRequest.findUniqueOrThrow({ where: { id } })).status,
      ).toBe("APPROVED");
    } finally {
      await removeFixture(f);
    }
  });

  it("saves only one of two requests sent at once for overlapping days", async () => {
    const f = await prisma.$transaction((tx) => fixture(tx), {
      timeout: 30_000,
    });
    try {
      const results = await Promise.all([
        createLeaveRequest(form(f)),
        createLeaveRequest(
          form(f, { startDate: "2026-12-21", endDate: "2026-12-23" }),
        ),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(
        await prisma.leaveRequest.count({ where: { studentId: f.s1.id } }),
      ).toBe(1);
    } finally {
      await removeFixture(f);
    }
  });
});
