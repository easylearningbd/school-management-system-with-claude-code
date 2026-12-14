// Setup tables that are just a name and a status: Class, Section and Shift
// now; Exam Type, Student Category, Department, Designation and the other
// BR-G1 tables later. Pure, so the form, the server actions and the tests
// share one set of rules and messages.
import * as z from "zod";

export const RECORD_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type RecordStatusValue = (typeof RECORD_STATUSES)[number];

export const STATUS_LABEL: Record<RecordStatusValue, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

/** BR-G1: names are 1-100 characters. The column is VARCHAR(100). */
export const NAME_MAX_LENGTH = 100;

export type NameStatusRow = {
  id: number;
  name: string;
  status: RecordStatusValue;
};

/** How a page names its records: "class" / "classes" / "Class". */
export type NameStatusNouns = {
  singular: string;
  plural: string;
  title: string;
};

/** Trims the name and turns every run of spaces, tabs or newlines into one space. */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** BR-G1: "One", " one " and "ONE" are the same name. */
export function isSameName(a: string, b: string): boolean {
  return normalizeName(a).toLowerCase() === normalizeName(b).toLowerCase();
}

/**
 * The record that already uses `name`, if any. On update, `exceptId` is the
 * record being saved: keeping its own name, or changing only its case, is not
 * a duplicate.
 */
export function findDuplicateName<T extends { id: number; name: string }>(
  name: string,
  records: readonly T[],
  exceptId?: number,
): T | undefined {
  return records.find(
    (record) => record.id !== exceptId && isSameName(record.name, name),
  );
}

export const NAME_STATUS_FIELD_MESSAGES = {
  nameRequired: "Name is required",
  nameTooLong: `Name must be ${NAME_MAX_LENGTH} characters or less`,
  statusRequired: "Status is required",
} as const;

const M = NAME_STATUS_FIELD_MESSAGES;

/**
 * The Add / Edit form of every name + status table. The same schema runs in
 * the form and again in the server action. The saved name is the normalized
 * one; later tables with more fields extend this schema.
 */
export const nameStatusSchema = z.object({
  name: z
    .string({ error: M.nameRequired })
    .transform(normalizeName)
    .pipe(
      z.string().min(1, M.nameRequired).max(NAME_MAX_LENGTH, M.nameTooLong),
    ),
  status: z.enum(RECORD_STATUSES, { error: M.statusRequired }),
});

export type NameStatusInput = z.input<typeof nameStatusSchema>;
export type NameStatusValues = z.output<typeof nameStatusSchema>;

/** A row id from the client: checked, never trusted. INT column limits. */
export const recordIdSchema = z.number().int().min(1).max(2_147_483_647);

/** The ids of one bulk delete: one page of rows at most (100 per page). */
export const recordIdsSchema = z
  .array(recordIdSchema)
  .min(1)
  .max(100)
  .transform((ids) => [...new Set(ids)]);

/** Every message a name + status page shows, with its nouns filled in. */
export function nameStatusMessages({
  singular,
  plural,
  title,
}: NameStatusNouns) {
  const count = (n: number) => `${n} ${n === 1 ? singular : plural}`;
  return {
    addTitle: `Add ${title}`,
    editTitle: `Edit ${title}`,
    duplicate: `A ${singular} with this name already exists`,
    created: `${title} created successfully`,
    updated: `${title} updated successfully`,
    deleted: `${title} deleted successfully`,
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

export type NameStatusMessages = ReturnType<typeof nameStatusMessages>;
