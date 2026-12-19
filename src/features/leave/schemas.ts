// The fields every leave request form has (A-42 Add / Edit Leave Request,
// S-08 the student's own): Leave Type, Start Date, End Date, Description
// and Attachment, with BR-L1's date checks. The admin form adds the class,
// section, student and status (requests/schemas.ts); a student's form is
// just these. The same schemas run in the form and again in the server
// action. The forms send FormData (a file can only travel so), and every
// field also accepts its own output. Async (the attachment's content
// check): run them with parseAsync / safeParseAsync.
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { optionalLeaveFileSchema } from "@/lib/file-type";
import {
  LEAVE_DESCRIPTION_MAX,
  LEAVE_MESSAGES as M,
  type LeaveStatus,
  leaveDatesError,
} from "./rules";

/**
 * A required "YYYY-MM-DD" date. No check aborts, so the cross-field check
 * still runs and one submit shows every problem.
 */
function dateSchema(required: string) {
  return z
    .string({ error: required })
    .trim()
    .transform((value, ctx) => {
      if (value === "") {
        ctx.addIssue({ code: "custom", message: required });
        return z.NEVER;
      }
      if (!isCalendarDate(value)) {
        ctx.addIssue({ code: "custom", message: M.dateInvalid });
        return z.NEVER;
      }
      return value;
    });
}

export const leaveFields = {
  leaveTypeId: selectedId(M.selectLeaveType),
  startDate: dateSchema(M.startRequired),
  endDate: dateSchema(M.endRequired),
  // Optional: trimmed, and "" is no description (NULL).
  description: z
    .string()
    // A paste far over the limit is cut before it is checked.
    .max(LEAVE_DESCRIPTION_MAX * 4, M.descriptionTooLong)
    .nullish()
    .transform((value, ctx) => {
      const text = (value ?? "").trim();
      if (text.length > LEAVE_DESCRIPTION_MAX) {
        ctx.addIssue({ code: "custom", message: M.descriptionTooLong });
        return z.NEVER;
      }
      return text === "" ? null : text;
    }),
  attachment: optionalLeaveFileSchema,
  // Edit: the saved attachment goes (and no new one is chosen).
  removeAttachment: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((value) => value === true || value === "true"),
};

/**
 * BR-L1 across the two dates: End on or after Start, at most 60 days. It
 * runs even when another field failed, and reads only dates that are dates.
 */
export function checkLeaveDates(
  values: { startDate?: unknown; endDate?: unknown },
  ctx: z.RefinementCtx,
): void {
  const start = typeof values.startDate === "string" ? values.startDate : "";
  const end = typeof values.endDate === "string" ? values.endDate : "";
  if (!isCalendarDate(start) || !isCalendarDate(end)) return;
  const problem = leaveDatesError(start, end);
  if (problem) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: problem });
  }
}

/** S-08: the student's own request. Any status, student, class or section sent is dropped. */
export const myLeaveRequestSchema = z
  .object(leaveFields)
  .superRefine(checkLeaveDates, { when: () => true });

export type MyLeaveRequestInput = z.input<typeof myLeaveRequestSchema>;
export type MyLeaveRequestValues = z.output<typeof myLeaveRequestSchema>;

/**
 * Parsed form values as the FormData a server action takes: files can only
 * travel in a FormData. Empty fields and an unchosen file are left out.
 */
export function toLeaveFormData(values: Record<string, unknown>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value instanceof File) data.append(key, value);
    else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      data.append(key, String(value));
    }
  }
  return data;
}

/**
 * A server action's FormData as a schema's input: only the form's own
 * fields, each as sent (a string, or a file). The schema decides the rest.
 */
export function leaveInputFrom(
  data: FormData,
  fields: readonly string[],
): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of fields) {
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
  return input;
}

/** A saved attachment as the lists and forms show it. */
export type LeaveAttachment = { id: number; name: string };

/** One choice of a select. */
export type LeaveChoice = { id: number; label: string };

/** A leave request as a list row shows it (Leave Request 2.png). */
export type LeaveRequestRow = {
  id: number;
  studentName: string;
  /** "YYYY-MM-DD", for the delete question. */
  startDate: string;
  endDate: string;
  /** "20 Dec 2026 – 22 Dec 2026 / (3 Days)". */
  dates: string;
  leaveType: string;
  status: LeaveStatus;
  requestedBy: string;
  /** Who approved or rejected it; null while pending. */
  approvedBy: string | null;
  attachment: LeaveAttachment | null;
};
