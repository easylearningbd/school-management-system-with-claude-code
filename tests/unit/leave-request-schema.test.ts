// The leave request forms' schemas (A-42, S-08; BR-L1): every required
// field's message, the date checks across fields, the description limit,
// and what each form may send: the admin's has a status, the student's
// drops any status, student, class or section sent.
import { describe, expect, it } from "vitest";
import { leaveRequestSchema } from "@/features/leave/requests/schemas";
import { LEAVE_MESSAGES as M } from "@/features/leave/rules";
import {
  myLeaveRequestSchema,
  toLeaveFormData,
} from "@/features/leave/schemas";

const ADMIN_FORM = {
  classId: "3",
  sectionId: "4",
  studentId: "12",
  leaveTypeId: "1",
  startDate: "2026-12-20",
  endDate: "2026-12-22",
  status: "PENDING",
  description: "",
};

const MY_FORM = {
  leaveTypeId: "1",
  startDate: "2026-12-20",
  endDate: "2026-12-22",
  description: "",
};

async function errorsOf(
  schema: typeof leaveRequestSchema | typeof myLeaveRequestSchema,
  input: Record<string, unknown>,
): Promise<Record<string, string>> {
  const result = await schema.safeParseAsync(input);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [
      String(issue.path[0] ?? "form"),
      issue.message,
    ]),
  );
}

describe("leaveRequestSchema (A-42)", () => {
  it("names every empty required field at once", async () => {
    expect(
      await errorsOf(leaveRequestSchema, {
        classId: "",
        sectionId: "",
        studentId: "",
        leaveTypeId: "",
        startDate: "",
        endDate: "",
        status: "",
      }),
    ).toEqual({
      classId: "Select a class",
      sectionId: "Select a section",
      studentId: "Select a student",
      leaveTypeId: "Select a leave type",
      startDate: "Start Date is required",
      endDate: "End Date is required",
      status: "Select a status",
    });
  });

  it("parses the ids, keeps the dates, and saves a blank description as NULL", async () => {
    expect(await leaveRequestSchema.parseAsync(ADMIN_FORM)).toEqual({
      classId: 3,
      sectionId: 4,
      studentId: 12,
      leaveTypeId: 1,
      startDate: "2026-12-20",
      endDate: "2026-12-22",
      status: "PENDING",
      description: null,
      attachment: undefined,
      removeAttachment: false,
    });
  });

  it("refuses End before Start, and more than 60 days", async () => {
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        endDate: "2026-12-19",
      }),
    ).toEqual({ endDate: "End Date can't be before Start Date" });
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        startDate: "2027-01-01",
        endDate: "2027-03-02",
      }),
    ).toEqual({ endDate: "A leave request can be at most 60 days" });
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        startDate: "2027-01-01",
        endDate: "2027-03-01",
      }),
    ).toEqual({});
  });

  it("checks the dates even when another field failed", async () => {
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        studentId: "",
        endDate: "2026-12-01",
      }),
    ).toEqual({ studentId: M.selectStudent, endDate: M.endBeforeStart });
  });

  it("refuses a date that isn't one, and a status that isn't one", async () => {
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        startDate: "2026-02-30",
        status: "LEAVE",
      }),
    ).toEqual({ startDate: M.dateInvalid, status: M.selectStatus });
  });

  it("takes a 1000-character description, not 1001", async () => {
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        description: "x".repeat(1000),
      }),
    ).toEqual({});
    expect(
      await errorsOf(leaveRequestSchema, {
        ...ADMIN_FORM,
        description: "x".repeat(1001),
      }),
    ).toEqual({ description: "Description must be 1000 characters or less" });
  });

  it("has no role: a role sent along is dropped (OQ-22)", async () => {
    const parsed = await leaveRequestSchema.parseAsync({
      ...ADMIN_FORM,
      role: "TEACHER",
    });
    expect(parsed).not.toHaveProperty("role");
  });

  it("takes back what it sends, as FormData", async () => {
    const values = await leaveRequestSchema.parseAsync({
      ...ADMIN_FORM,
      description: " Fever ",
      status: "APPROVED",
    });
    const data = toLeaveFormData(values);
    expect(Object.fromEntries(data)).toEqual({
      classId: "3",
      sectionId: "4",
      studentId: "12",
      leaveTypeId: "1",
      startDate: "2026-12-20",
      endDate: "2026-12-22",
      status: "APPROVED",
      description: "Fever",
      removeAttachment: "false",
    });
    expect(
      await leaveRequestSchema.parseAsync(Object.fromEntries(data)),
    ).toEqual(values);
  });
});

describe("myLeaveRequestSchema (S-08)", () => {
  it("names every empty required field", async () => {
    expect(
      await errorsOf(myLeaveRequestSchema, {
        leaveTypeId: "",
        startDate: "",
        endDate: "",
      }),
    ).toEqual({
      leaveTypeId: M.selectLeaveType,
      startDate: M.startRequired,
      endDate: M.endRequired,
    });
  });

  it("drops a status, student, class or section sent along", async () => {
    const parsed = await myLeaveRequestSchema.parseAsync({
      ...MY_FORM,
      status: "APPROVED",
      studentId: "99",
      classId: "3",
      sectionId: "4",
    });
    expect(parsed).toEqual({
      leaveTypeId: 1,
      startDate: "2026-12-20",
      endDate: "2026-12-22",
      description: null,
      attachment: undefined,
      removeAttachment: false,
    });
  });

  it("has the same date checks", async () => {
    expect(
      await errorsOf(myLeaveRequestSchema, {
        ...MY_FORM,
        endDate: "2026-12-19",
      }),
    ).toEqual({ endDate: M.endBeforeStart });
  });
});
