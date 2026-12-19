// A-35 Online Admission (admin): the Change status form, a list row, and an
// application as its View page shows it.
import * as z from "zod";
import { recordIdSchema } from "@/lib/record";
import {
  ADMISSION_STATUSES,
  ADMISSION_MESSAGES as M,
  type AdmissionStatus,
} from "../rules";

/** Change status (OQ-8): Pending, Approved or Rejected. */
export const changeStatusSchema = z.object({
  id: recordIdSchema,
  status: z.enum(ADMISSION_STATUSES, { error: M.choiceInvalid }),
});

/** A row of the list (online-admission-applications.html). */
export type ApplicationRow = {
  id: number;
  applicationNo: string;
  studentName: string;
  /** The student's photo, or null (the row shows initials). */
  photoFileId: number | null;
  className: string;
  sectionName: string;
  sessionName: string;
  guardianName: string;
  guardianPhone: string;
  /** "09 Dec 2026", school time. */
  submittedOn: string;
  status: AdmissionStatus;
};

/** One choice of the Class filter. */
export type ApplicationClassChoice = { id: number; label: string };

/** A person's details on the View page, each with an optional photo. */
export type ApplicationPerson = {
  photoFileId: number | null;
  items: { label: string; value: string | null }[];
};

/** An application on its View page (A-35). */
export type ApplicationRecord = {
  id: number;
  applicationNo: string;
  studentName: string;
  status: AdmissionStatus;
  /** "09 Dec 2026, 10:42 AM", school time. */
  submittedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  student: ApplicationPerson;
  academic: { label: string; value: string | null }[];
  previousSchool: { attended: boolean; name: string | null };
  document: { name: string | null; fileId: number | null };
  guardian: ApplicationPerson;
  father: ApplicationPerson;
  mother: ApplicationPerson;
};
