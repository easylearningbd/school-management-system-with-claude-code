// Setup tables that are just a name and a status: Class, Section, Shift and
// Student Category now; Exam Type, Designation and the other BR-G1 tables
// later. Department (A-49) adds a manager, so it has its own schema but the
// same name rules and messages. Pure, so the form, the server actions and
// the tests share one set of rules and messages.
import * as z from "zod";
import {
  recordMessages,
  statusSchema,
  STATUS_REQUIRED,
  type RecordNouns,
  type RecordStatusValue,
} from "@/lib/record";

/** BR-G1: names are 1-100 characters. The column is VARCHAR(100). */
export const NAME_MAX_LENGTH = 100;

export type NameStatusRow = {
  id: number;
  name: string;
  status: RecordStatusValue;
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
  statusRequired: STATUS_REQUIRED,
} as const;

const M = NAME_STATUS_FIELD_MESSAGES;

/** A BR-G1 name: saved normalized, 1-100 characters. Subject names too. */
export const nameSchema = z
  .string({ error: M.nameRequired })
  .transform(normalizeName)
  .pipe(z.string().min(1, M.nameRequired).max(NAME_MAX_LENGTH, M.nameTooLong));

/**
 * The Add / Edit form of every name + status table. The same schema runs in
 * the form and again in the server action. The saved name is the normalized
 * one.
 */
export const nameStatusSchema = z.object({
  name: nameSchema,
  status: statusSchema,
});

export type NameStatusInput = z.input<typeof nameStatusSchema>;
export type NameStatusValues = z.output<typeof nameStatusSchema>;

/** "A class", "An exam type": the article goes by the noun's first letter. */
export function withArticle(noun: string): string {
  return `${/^[aeiou]/i.test(noun) ? "An" : "A"} ${noun}`;
}

/** The record page messages, plus the duplicate-name one (BR-G1). */
export function nameStatusMessages(nouns: RecordNouns) {
  return {
    ...recordMessages(nouns),
    duplicate: `${withArticle(nouns.singular)} with this name already exists`,
  };
}

export type NameStatusMessages = ReturnType<typeof nameStatusMessages>;
