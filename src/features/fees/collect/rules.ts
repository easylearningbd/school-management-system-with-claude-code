// Fees Collect (PRD §4.3 Finance ▸ Fees; BR-F2–BR-F4, OQ-12): the messages
// and the pure parts of the search page and the payment form, shared by the
// pages, the client components, the server actions and the unit tests. Full
// payments only: one payment pays one fee in full; a payment is never
// deleted, Revert marks it.
import { formatDollars } from "@/lib/money";
import type { PaymentMethodValue } from "../student-fees/rules";

export const FEES_COLLECT_MESSAGES = {
  chooseFilters: "Choose filters and press Search.",
  selectFees: "Select at least one fee",
  paymentDateRequired: "Payment Date is required",
  paymentDateInvalid: "Enter a valid date",
  paymentDateFuture: "Payment Date can't be in the future",
  selectMethod: "Select a payment method",
  referenceRequired: {
    ONLINE: "Transaction ID is required",
    CHEQUE: "Cheque No is required",
  },
  referenceTooLong: "Reference No must be 50 characters or less",
  /** A ticked fee is paid now (another admin, a double click…). */
  alreadyPaid:
    "Some of these fees are already paid. The list has been refreshed.",
  /** A ticked fee isn't this student's, or not of the working session. */
  feesGone:
    "Some of these fees can no longer be collected here. The list has been refreshed.",
  /** The server's total differs from the one the admin saw: nothing saved. */
  totalChanged: (cents: number) =>
    `The amounts changed (new total ${formatDollars(cents)}). Check them and pay again.`,
  /** "Collected $146.13 for 2 fees" */
  collected: (cents: number, fees: number) =>
    `Collected ${formatDollars(cents)} for ${fees} ${fees === 1 ? "fee" : "fees"}`,
  collectFailed: "We couldn't save the payment. Please try again.",
  loadFailed: "We couldn't load these fees. Please try again.",
  studentsLoadFailed: "We couldn't load the students. Please try again.",
  noPairYet: "Choose a class and section first",
  noStudents: "No student with fees",
  studentGone: "This student no longer exists.",
  /** "Revert the $125.00 payment for January tuition?" */
  confirmRevert: (cents: number, feesType: string) =>
    `Revert the ${formatDollars(cents)} payment for ${feesType}?`,
  revertDetail: "The fee will be Unpaid again.",
  reverted: "Payment reverted",
  revertGone: "This payment was already reverted. The list has been refreshed.",
  revertFailed: "We couldn't revert the payment. Please try again.",
  /** A payment of a fee outside the working session. */
  revertNotHere:
    "This payment can't be reverted here. The list has been refreshed.",
} as const;

/** fee_payment.reference_no: VARCHAR(50). */
export const REFERENCE_MAX = 50;

/** The Reference No field's label: none for cash. */
export const REFERENCE_LABEL: Record<PaymentMethodValue, string | null> = {
  CASH: null,
  ONLINE: "Transaction ID",
  CHEQUE: "Cheque No",
};

// ------------------------------------------------------------ Search page

/** The Filtering card's URL parameters. */
export const COLLECT_PARAM = {
  class: "class",
  section: "section",
  student: "student",
  name: "name",
} as const;

/** The Name filter's longest text, and the most words searched. */
export const NAME_MAX_LENGTH = 50;
const NAME_MAX_WORDS = 5;

export type CollectSearch = {
  classId: number | null;
  /** Only with a class: a section is chosen within the class. */
  sectionId: number | null;
  studentId: number | null;
  /** The Name's words; each must be in the name or the admission no. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function idOf(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 2_147_483_647 ? id : null;
}

/**
 * The search in the URL, or null before Search was pressed. Search writes
 * every filter, the empty ones too, as a form sent by GET does: so any of
 * them in the URL means a search, and none lists nothing yet ("Choose
 * filters and press Search."). Anything odd is ignored.
 */
export function parseCollectSearch(params: {
  [key: string]: string | string[] | undefined;
}): CollectSearch | null {
  const keys = Object.values(COLLECT_PARAM);
  if (!keys.some((key) => params[key] !== undefined)) return null;
  const classId = idOf(first(params[COLLECT_PARAM.class]).trim());
  const sectionId =
    classId === null ? null : idOf(first(params[COLLECT_PARAM.section]).trim());
  const studentId = idOf(first(params[COLLECT_PARAM.student]).trim());
  const words = first(params[COLLECT_PARAM.name])
    .trim()
    .slice(0, NAME_MAX_LENGTH)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, NAME_MAX_WORDS);
  return { classId, sectionId, studentId, words };
}

/** The URL of a search: every filter, the empty ones too. */
export function collectSearchQuery(values: {
  classId: string;
  sectionId: string;
  studentId: string;
  name: string;
}): string {
  const query = new URLSearchParams();
  query.set(COLLECT_PARAM.class, values.classId);
  query.set(COLLECT_PARAM.section, values.classId ? values.sectionId : "");
  query.set(COLLECT_PARAM.student, values.studentId);
  query.set(COLLECT_PARAM.name, values.name.trim().slice(0, NAME_MAX_LENGTH));
  return query.toString();
}

// ------------------------------------------------------------ Fees Details

/** The details page shows 100 fees a page by default, as designed. */
export const DETAILS_PER_PAGE = 100;
