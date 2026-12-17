// The Exam Assign add and edit forms (A-22). The same schemas run in the form
// and again in the server actions; the saved values are the parsed ones (a
// title trimmed with its spaces collapsed, a mark as "70.00"). The checks
// that span a card's rows (each title once, the total at most 1000) name the
// subject, so they are added where its name is known: in the form from the
// options, on the server from the database (cardFieldErrors).
import * as z from "zod";
import { Prisma } from "@/generated/prisma/browser";
import { selectedId } from "@/features/routines/class-routine/schemas";
import type { FieldErrors } from "@/lib/action-result";
import { parseRecordId } from "@/lib/record";
import {
  cardProblems,
  EXAM_ASSIGN_MESSAGES,
  markMessage,
  MAX_PARTS,
  normalizeTitle,
  TITLE_MAX_LENGTH,
} from "./rules";

const M = EXAM_ASSIGN_MESSAGES;

/** More than any school has; they only cap a tampered request. */
const MAX_CHOSEN = 50;

/** The ids of a multi-select or checkboxes: at least one, each once. */
function idList(message: string) {
  return z
    .array(z.union([z.string(), z.number()]), { error: message })
    .transform((values, ctx) => {
      const ids: number[] = [];
      for (const value of values) {
        const id = parseRecordId(String(value).trim());
        if (id === null) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        if (!ids.includes(id)) ids.push(id);
      }
      if (ids.length === 0 || ids.length > MAX_CHOSEN) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return ids;
    });
}

const partSchema = z.object({
  title: z
    .string({ error: M.titleRequired })
    .transform(normalizeTitle)
    .pipe(
      z.string().min(1, M.titleRequired).max(TITLE_MAX_LENGTH, M.titleTooLong),
    ),
  // Saved as "70.00" into a Decimal column: never a float.
  mark: z
    .union([z.string(), z.number()], { error: M.markInvalid })
    .transform((value, ctx) => {
      const text = String(value).trim();
      const message = markMessage(text);
      if (message) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return new Prisma.Decimal(text).toFixed(2);
    }),
});

const partsSchema = z
  .array(partSchema, { error: M.rowsRequired })
  .min(1, M.rowsRequired)
  .max(MAX_PARTS, M.tooManyRows);

/** A row as far as it parsed: the card checks read its text. */
function partText(part: unknown): { title: string; mark: string } {
  const record =
    typeof part === "object" && part !== null
      ? (part as Record<string, unknown>)
      : {};
  const text = (value: unknown) =>
    typeof value === "string" || typeof value === "number" ? String(value) : "";
  return { title: text(record.title), mark: text(record.mark) };
}

/**
 * The checks that span a card's rows, as issues under `parts`. They run even
 * while a row has its own problem (`when`), so every message shows at once.
 */
function withCardChecks<T extends z.ZodType<{ parts: unknown }>>(
  schema: T,
  nameOf: (value: Record<string, unknown>) => string,
) {
  return schema.superRefine(
    (value, ctx) => {
      const record = value as Record<string, unknown>;
      const parts = Array.isArray(record.parts) ? record.parts : [];
      const { titles, total } = cardProblems(
        parts.map(partText),
        nameOf(record),
      );
      for (const [index, message] of titles) {
        ctx.addIssue({
          code: "custom",
          path: ["parts", index, "title"],
          message,
        });
      }
      if (total)
        ctx.addIssue({ code: "custom", path: ["parts"], message: total });
    },
    {
      when: (payload) =>
        typeof payload.value === "object" &&
        payload.value !== null &&
        Array.isArray((payload.value as Record<string, unknown>).parts),
    },
  );
}

const cardSchema = z.object({
  subjectId: selectedId(M.subjectsRequired),
  parts: partsSchema,
});

/**
 * The Add page: exam types, a class, its sections and the subjects, each
 * subject a card with its marks. `nameOf` names a subject for the card
 * checks; without it (the server's first pass) they wait for the names.
 */
export function examAssignSchema(nameOf?: (subjectId: number) => string) {
  const card = nameOf
    ? withCardChecks(cardSchema, (value) =>
        nameOf(parseRecordId(String(value.subjectId)) ?? 0),
      )
    : cardSchema;
  return z.object({
    examTypeIds: idList(M.typesRequired),
    classId: selectedId(M.classRequired),
    sectionIds: idList(M.sectionsRequired),
    subjects: z
      .array(card, { error: M.subjectsRequired })
      .min(1, M.subjectsRequired)
      .max(MAX_CHOSEN, M.subjectsRequired)
      // A subject once: the form can't repeat one, a tampered request can.
      .refine(
        (cards) => new Set(cards.map((c) => c.subjectId)).size === cards.length,
        M.subjectsRequired,
      ),
  });
}

/** The Edit page: only the one subject's marks change. */
export function examAssignPartsSchema(subjectName?: string) {
  const base = z.object({ parts: partsSchema });
  return subjectName === undefined
    ? base
    : withCardChecks(base, () => subjectName);
}

export type ExamAssignInput = z.input<ReturnType<typeof examAssignSchema>>;
export type ExamAssignValues = z.output<ReturnType<typeof examAssignSchema>>;
export type ExamAssignPartsInput = z.input<
  ReturnType<typeof examAssignPartsSchema>
>;
export type ExamAssignPartsValues = z.output<
  ReturnType<typeof examAssignPartsSchema>
>;

/** Each issue under its full path ("subjects.0.parts.1.title"), the first one kept. */
export function examAssignFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "form";
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}
