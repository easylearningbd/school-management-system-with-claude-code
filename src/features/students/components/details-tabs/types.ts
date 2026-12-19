import type { PageRequest } from "@/lib/pagination";

// What every tab of a student's details page (A-55, T-18) is given. The page
// has already checked the role, the student and the teacher scope; a tab
// loads only its own data, for the working session where it is per session.
export type DetailsTabProps = {
  studentId: number;
  sessionId: number | null;
  /** ?page= and ?perPage=: the Attendance and Leave tabs' table pages. */
  page: PageRequest;
};

/** A figure whose module is not built yet (Fees, Attendance, Leave…). */
export const NOT_YET = "—";

export const NA = "N/A";
