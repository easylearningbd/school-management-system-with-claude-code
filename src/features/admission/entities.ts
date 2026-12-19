// Online admission (PRD §4.2 P-03, A-35): its pages, the route that serves
// its files, and the nouns of its messages.
import { WEBSITE_PATH } from "@/features/website/entities";
import type { RecordNouns } from "@/lib/record";

export const ADMISSION_PATH = {
  /** P-03 the public form. */
  form: WEBSITE_PATH.onlineAdmission,
  /** A-35 the admin's list; each application's View page is under it. */
  list: "/admin/online-admission",
} as const;

/** A-35 one application's View page. */
export function admissionViewPath(id: number): string {
  return `${ADMISSION_PATH.list}/${id}`;
}

/**
 * Where the admin's browser gets an application's photo or document:
 * /api/admission-files/[id], admins only. Never public.
 */
export function admissionFileUrl(fileId: number): string {
  return `/api/admission-files/${fileId}`;
}

export const ADMISSION_NOUNS: RecordNouns = {
  singular: "application",
  plural: "applications",
  title: "Application",
};
