// What every admin record table shares: the status, how a page names its
// records, ids from the client, and the add / edit / delete messages.
// Pure, so forms, server actions and tests use the same rules and words.
import * as z from "zod";

/** Status of every setup table (PRD §6.1), the RecordStatus enum. */
export const RECORD_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type RecordStatusValue = (typeof RECORD_STATUSES)[number];

export const STATUS_LABEL: Record<RecordStatusValue, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export const STATUS_REQUIRED = "Status is required";

export const statusSchema = z.enum(RECORD_STATUSES, {
  error: STATUS_REQUIRED,
});

/** How a page names its records: "class room" / "class rooms" / "Class Room". */
export type RecordNouns = {
  singular: string;
  plural: string;
  title: string;
};

/** A row id from the client: checked, never trusted. INT column limits. */
export const recordIdSchema = z.number().int().min(1).max(2_147_483_647);

/** The ids of one bulk delete: one page of rows at most (100 per page). */
export const recordIdsSchema = z
  .array(recordIdSchema)
  .min(1)
  .max(100)
  .transform((ids) => [...new Set(ids)]);

/**
 * A record id from the URL (/…/[id]/edit): digits only, within the INT
 * range. Anything else is null, and the page shows 404.
 */
export function parseRecordId(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const parsed = recordIdSchema.safeParse(Number(value));
  return parsed.success ? parsed.data : null;
}

/** "class room" → "Class room", for messages that start a sentence. */
function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Every add / edit / delete message of a record page, with its nouns filled in. */
export function recordMessages({ singular, plural, title }: RecordNouns) {
  const count = (n: number) => `${n} ${n === 1 ? singular : plural}`;
  const item = sentenceCase(singular);
  return {
    addTitle: `Add ${title}`,
    editTitle: `Edit ${title}`,
    created: `${item} created successfully`,
    updated: `${item} updated successfully`,
    deleted: `${item} deleted successfully`,
    deletedMany: (n: number) => `${count(n)} deleted successfully`,
    notFound: `This ${singular} no longer exists`,
    notFoundMany: `These ${plural} no longer exist`,
    checkFields: "Check the highlighted fields.",
    saveFailed: `We couldn't save the ${singular}. Please try again.`,
    deleteFailed: `We couldn't delete the ${singular}. Please try again.`,
    deleteManyFailed: `We couldn't delete the ${plural}. Please try again.`,
    confirmDelete: `Delete this ${singular}?`,
    confirmDeleteMany: (n: number) => `Delete ${count(n)}?`,
    willBeDeleted: (name: string) => `“${name}” will be deleted.`,
    willBeDeletedMany: (n: number) =>
      `The ${count(n)} you selected will be deleted.`,
    cannotUndo: "This cannot be undone.",
    deleteSelected: (n: number) => `Delete Selected (${n})`,
  };
}

export type RecordMessages = ReturnType<typeof recordMessages>;
