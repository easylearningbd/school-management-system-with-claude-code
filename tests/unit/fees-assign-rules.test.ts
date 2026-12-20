import { describe, expect, it } from "vitest";
import {
  assignPlan,
  FEES_ASSIGN_MESSAGES as M,
  feesAssignSearchText,
  genderLabel,
  isStudentShown,
  feeWithPaymentsIn,
  tickedTotal,
  type SavedFee,
  type StudentFacts,
} from "@/features/fees/assign/rules";
import { FEES_PATH } from "@/features/fees/entities";

const student = (over: Partial<StudentFacts> = {}): StudentFacts => ({
  gender: "MALE",
  categoryId: null,
  inClass: true,
  assigned: false,
  ...over,
});
const NO_FILTERS = { gender: null, categoryId: null };

describe("isStudentShown", () => {
  it("shows a student in the class with no filters", () => {
    expect(isStudentShown(student(), NO_FILTERS)).toBe(true);
  });

  it("narrows by gender and by category", () => {
    const filters = { gender: "FEMALE" as const, categoryId: null };
    expect(isStudentShown(student(), filters)).toBe(false);
    expect(isStudentShown(student({ gender: "FEMALE" }), filters)).toBe(true);
    // No gender saved: a gender filter leaves the student out.
    expect(isStudentShown(student({ gender: null }), filters)).toBe(false);
    const category = { gender: null, categoryId: 7 };
    expect(isStudentShown(student({ categoryId: 7 }), category)).toBe(true);
    expect(isStudentShown(student({ categoryId: 8 }), category)).toBe(false);
    expect(isStudentShown(student({ categoryId: null }), category)).toBe(false);
  });

  it("never shows a student who isn't in the class", () => {
    expect(isStudentShown(student({ inClass: false }), NO_FILTERS)).toBe(false);
  });

  it("always shows a student the assign has, whatever the filters and enrollment", () => {
    const assigned = student({ assigned: true, inClass: false });
    expect(isStudentShown(assigned, NO_FILTERS)).toBe(true);
    expect(isStudentShown(assigned, { gender: "FEMALE", categoryId: 9 })).toBe(
      true,
    );
  });
});

const saved = (
  id: number,
  studentId: number,
  feesMasterId: number,
  hasPayments = false,
): SavedFee => ({ id, studentId, feesMasterId, hasPayments });

describe("assignPlan", () => {
  it("creates every student × fee on a new assign", () => {
    expect(assignPlan([], [1, 2], [10, 20])).toEqual({
      create: [
        { studentId: 1, feesMasterId: 10 },
        { studentId: 1, feesMasterId: 20 },
        { studentId: 2, feesMasterId: 10 },
        { studentId: 2, feesMasterId: 20 },
      ],
      remove: [],
    });
  });

  it("ignores repeated ids", () => {
    expect(assignPlan([], [1, 1], [10, 10]).create).toEqual([
      { studentId: 1, feesMasterId: 10 },
    ]);
  });

  it("adds only what's missing and removes what was unticked", () => {
    const fees = [
      saved(1, 1, 10),
      saved(2, 1, 20),
      saved(3, 2, 10),
      saved(4, 2, 20),
    ];
    // Student 2 unticked, fee 30 ticked.
    expect(assignPlan(fees, [1], [10, 20, 30])).toEqual({
      create: [{ studentId: 1, feesMasterId: 30 }],
      remove: [fees[2], fees[3]],
    });
    // Fee 20 unticked.
    expect(assignPlan(fees, [1, 2], [10]).remove).toEqual([fees[1], fees[3]]);
    // Nothing changed.
    expect(assignPlan(fees, [2, 1], [20, 10])).toEqual({
      create: [],
      remove: [],
    });
  });

  it("finds a fee with payment history among those to remove", () => {
    const fees = [saved(1, 1, 10), saved(2, 2, 10, true)];
    const plan = assignPlan(fees, [1], [10]);
    expect(feeWithPaymentsIn(plan.remove)).toEqual(fees[1]);
    expect(
      feeWithPaymentsIn(assignPlan(fees, [2], [10]).remove),
    ).toBeUndefined();
  });
});

describe("tickedTotal", () => {
  const fees = [
    { id: 1, amountCents: 10000 },
    { id: 2, amountCents: 4500 },
  ];
  it("adds the ticked fees only", () => {
    expect(tickedTotal(fees, new Set([1, 2]))).toBe(14500);
    expect(tickedTotal(fees, new Set([2]))).toBe(4500);
    expect(tickedTotal(fees, new Set())).toBe(0);
  });
});

describe("the list's words", () => {
  it("labels a gender, N/A for none", () => {
    expect(genderLabel("MALE")).toBe("Male");
    expect(genderLabel("FEMALE")).toBe("Female");
    expect(genderLabel(null)).toBe("N/A");
  });

  it("reads the search keyword as typed", () => {
    expect(feesAssignSearchText({ q: "  Monthly   fees " })).toBe(
      "Monthly fees",
    );
    expect(feesAssignSearchText({})).toBe("");
  });

  it("has the messages of the brief", () => {
    expect(M.created(4, 2)).toBe(
      "4 fees assigned, 2 skipped (already assigned)",
    );
    expect(M.created(1, 0)).toBe(
      "1 fee assigned, 0 skipped (already assigned)",
    );
    expect(M.updated(6, 2, 0)).toBe("Fees assign updated: 6 added, 2 removed");
    expect(M.updated(1, 0, 1)).toBe(
      "Fees assign updated: 1 added, 0 removed, 1 skipped (already assigned)",
    );
    expect(M.exists("Monthly fees", "One (A)")).toBe(
      "Monthly fees is already assigned to One (A). You're editing it.",
    );
    expect(M.paymentHistory("Dave Carter", "January tuition")).toBe(
      "Dave Carter's January tuition has payment history, so it can't be removed.",
    );
    expect(M.deleteHistory).toBe(
      "This assignment has fees with payment history, so it can't be deleted.",
    );
    expect(
      `${M.confirmDelete("Monthly fees", "One (A)")} ${M.deleteDetail(14)}`,
    ).toBe(
      "Delete the Monthly fees assignment for One (A)? The unpaid fees of its 14 students will be removed.",
    );
    expect(M.deleteDetail(1)).toBe(
      "The unpaid fees of its 1 student will be removed.",
    );
    expect(M.noFees("2026")).toBe("No fees masters for this group in 2026.");
  });

  it("has the pages' paths", () => {
    expect(FEES_PATH.assign).toBe("/admin/fees/assign");
    expect(FEES_PATH.newAssign).toBe("/admin/fees/assign/new");
    expect(FEES_PATH.editAssign(7)).toBe("/admin/fees/assign/7/edit");
    expect(FEES_PATH.studentFees).toBe("/dashboard/fees");
  });
});
