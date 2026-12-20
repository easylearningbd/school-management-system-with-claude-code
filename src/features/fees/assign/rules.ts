// Fees Assign (PRD §4.3 Finance ▸ Fees; BR-F6, OQ-12): the pure rules shared
// by the list, the add / edit form, the server actions and the unit tests.
// An assign gives a fees group to a class-section in a session; its rows
// are student_fee, one per student × fees master. Money is whole cents.
import {
  GENDER_LABEL,
  type GenderValue,
} from "@/features/students/students/rules";
import { feesMasterSearchText } from "../masters/rules";
import { NO_VALUE } from "../rules";

export const FEES_ASSIGN_MESSAGES = {
  selectGroup: "Select a fees group",
  selectClass: "Select a class",
  selectSection: "Select a section",
  selectFees: "Select at least one fee",
  selectStudents: "Select at least one student",
  choiceInvalid: "Select a valid option",
  /** BR-F6: an Online Admission Fees group is never assigned to students. */
  admissionGroup:
    "This fees group is for online admission and can't be assigned to students.",
  groupInactive: "This fees group is inactive",
  categoryGone: "This student category no longer exists",
  categoryInactive: "This student category is inactive",
  /** Something the save read changed before it wrote: nothing was saved. */
  changedMeanwhile:
    "These fees changed while you were editing. Reload the page and try again.",
  /** A ticked fee isn't one the form may offer (another group or session…). */
  feesChanged:
    "The fees of this group have changed. Check the ticked fees and try again.",
  /** A ticked student isn't in the class-section (or no longer). */
  studentsChanged:
    "The students of this class have changed. Check the ticked students and try again.",
  noGroupYet: "Select a fees group to see its fees.",
  noFees: (session: string) => `No fees masters for this group in ${session}.`,
  noClassYet: "Select a class and section to see students.",
  /** The Add page found the assign already: its Edit page opens. */
  exists: (group: string, classSection: string) =>
    `${group} is already assigned to ${classSection}. You're editing it.`,
  /**
   * A save would remove a fee with payment history (a payment, reverted or
   * not: payments are never deleted): nothing is saved.
   */
  paymentHistory: (student: string, feesType: string) =>
    `${student}'s ${feesType} has payment history, so it can't be removed.`,
  deleteHistory:
    "This assignment has fees with payment history, so it can't be deleted.",
  confirmDelete: (group: string, classSection: string) =>
    `Delete the ${group} assignment for ${classSection}?`,
  deleteDetail: (students: number) =>
    `The unpaid fees of its ${students} ${students === 1 ? "student" : "students"} will be removed.`,
  /** The create toast: "4 fees assigned, 2 skipped (already assigned)". */
  created: (added: number, skipped: number) =>
    `${added} ${added === 1 ? "fee" : "fees"} assigned, ${skipped} skipped (already assigned)`,
  /** The edit toast: "Fees assign updated: 6 added, 2 removed". */
  updated: (added: number, removed: number, skipped: number) =>
    `Fees assign updated: ${added} added, ${removed} removed` +
    (skipped > 0 ? `, ${skipped} skipped (already assigned)` : ""),
  assigned: "Assigned",
  viewTitle: "Students List",
  loading: "Loading…",
  loadFailed: "We couldn't load the students. Please try again.",
} as const;

/** An empty Category or Gender cell of the list. */
export const NOT_SET = "N/A";

/** The list's Gender cell: "Male", "Female" or "N/A". */
export function genderLabel(gender: GenderValue | null): string {
  return gender === null ? NOT_SET : GENDER_LABEL[gender];
}

/** Special Discount: discounts are out of scope for now (OQ-13). */
export const SPECIAL_DISCOUNT = NO_VALUE;

/** The list's search (?q=): as Fees Master, a group or class name as typed. */
export const feesAssignSearchText = feesMasterSearchText;

// ------------------------------------------------------------ Students

/** The optional Gender and Student Category filters of the form. */
export type StudentFilters = {
  gender: GenderValue | null;
  categoryId: number | null;
};

/** What decides whether the form offers a student. */
export type StudentFacts = {
  gender: GenderValue | null;
  categoryId: number | null;
  /**
   * An ACTIVE student with an ACTIVE enrollment in the class-section in
   * the session.
   */
  inClass: boolean;
  /** Has a fee of this assign already (edit). */
  assigned: boolean;
};

/**
 * Whether the Students List shows a student: one in the class who passes
 * the filters, or (on edit) one the assign has already, whatever the
 * filters and their enrollment say. Hiding never removes anyone.
 */
export function isStudentShown(
  student: StudentFacts,
  filters: StudentFilters,
): boolean {
  if (student.assigned) return true;
  if (!student.inClass) return false;
  return (
    (filters.gender === null || student.gender === filters.gender) &&
    (filters.categoryId === null || student.categoryId === filters.categoryId)
  );
}

// ------------------------------------------------------------ Saving

/** A fee of this assign as saved. */
export type SavedFee = {
  id: number;
  studentId: number;
  feesMasterId: number;
  /** It has a fee_payment row, active or reverted. */
  hasPayments: boolean;
};

export type FeePair = { studentId: number; feesMasterId: number };

/** What a save does: the fees to add and the fees to remove. */
export type AssignPlan = { create: FeePair[]; remove: SavedFee[] };

/**
 * The ticked students × the ticked fees, against what the assign has: every
 * missing pair is created (the unique index skips one another assign has),
 * and every saved fee outside the selection is removed.
 */
export function assignPlan(
  saved: readonly SavedFee[],
  studentIds: readonly number[],
  masterIds: readonly number[],
): AssignPlan {
  const key = (studentId: number, feesMasterId: number) =>
    `${studentId}:${feesMasterId}`;
  const have = new Set(
    saved.map((fee) => key(fee.studentId, fee.feesMasterId)),
  );
  const students = [...new Set(studentIds)];
  const masters = [...new Set(masterIds)];
  const wanted = new Set<string>();
  const create: FeePair[] = [];
  for (const studentId of students) {
    for (const feesMasterId of masters) {
      wanted.add(key(studentId, feesMasterId));
      if (!have.has(key(studentId, feesMasterId))) {
        create.push({ studentId, feesMasterId });
      }
    }
  }
  const remove = saved.filter(
    (fee) => !wanted.has(key(fee.studentId, fee.feesMasterId)),
  );
  return { create, remove };
}

/** The first fee to remove with payment history: the save is refused. */
export function feeWithPaymentsIn(
  remove: readonly SavedFee[],
): SavedFee | undefined {
  return remove.find((fee) => fee.hasPayments);
}

/** The Fees Types table's Total: the ticked fees' amounts, in whole cents. */
export function tickedTotal(
  fees: readonly { id: number; amountCents: number }[],
  ticked: ReadonlySet<number>,
): number {
  return fees.reduce(
    (sum, fee) => (ticked.has(fee.id) ? sum + fee.amountCents : sum),
    0,
  );
}
