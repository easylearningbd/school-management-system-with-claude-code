// A-42 Add / Edit Leave Request (Leave Request Add 2.png): the class,
// section and student, the leave fields every request has, and the status
// the admin sets directly (OQ-22). Role is shown, not sent: only student
// leave exists. The same schema runs in the form and again in the server
// action; async (the attachment's content check).
import * as z from "zod";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import type { SearchableOption } from "@/components/shared/searchable-select";
import { selectedId } from "@/features/routines/class-routine/schemas";
import {
  LEAVE_MESSAGES as M,
  LEAVE_STATUSES,
  type LeaveStatus,
} from "../rules";
import {
  checkLeaveDates,
  leaveFields,
  type LeaveAttachment,
  type LeaveChoice,
} from "../schemas";

const fields = {
  classId: selectedId(M.selectClass),
  sectionId: selectedId(M.selectSection),
  studentId: selectedId(M.selectStudent),
  ...leaveFields,
  status: z
    .string({ error: M.selectStatus })
    .pipe(z.enum(LEAVE_STATUSES, { error: M.selectStatus })),
};

export const leaveRequestSchema = z
  .object(fields)
  .superRefine(checkLeaveDates, { when: () => true });

export type LeaveRequestInput = z.input<typeof leaveRequestSchema>;
export type LeaveRequestValues = z.output<typeof leaveRequestSchema>;

/** Every field the form sends, in the form's order. */
export const LEAVE_REQUEST_FIELDS = Object.keys(
  fields,
) as (keyof typeof fields)[];

/** What the Add and Edit pages offer. */
export type LeaveRequestFormOptions = {
  classes: ClassSectionChoice[];
  /** By `${classId}-${sectionId}`: "Emily Parker (2023316)". */
  students: Record<string, SearchableOption[]>;
  leaveTypes: LeaveChoice[];
};

/** A leave request as its edit page opens it. */
export type LeaveRequestForEdit = {
  id: number;
  /** The student's class-section in the request's session; null if none. */
  classId: number | null;
  sectionId: number | null;
  studentId: number;
  leaveTypeId: number;
  /** "YYYY-MM-DD". */
  startDate: string;
  endDate: string;
  status: LeaveStatus;
  description: string;
  attachment: LeaveAttachment | null;
};
