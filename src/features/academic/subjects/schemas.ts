// A-08 Create / Edit Subject form. The same schema runs in the form and again
// in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { nameSchema } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import {
  CODE_MAX_LENGTH,
  CODE_PATTERN,
  normalizeSubjectCode,
  SUBJECT_CATEGORIES,
  SUBJECT_TYPES,
  type SubjectCategoryValue,
  type SubjectTypeValue,
} from "./rules";

export const SUBJECT_MESSAGES = {
  codeRequired: "Code is required",
  codeTooLong: `Code must be ${CODE_MAX_LENGTH} characters or less`,
  codeFormat: "Code can only contain letters, numbers and hyphens",
  duplicateCode: "A subject with this code already exists",
  inUse: "This subject is used in Subject Assign and can't be deleted.",
  someInUse:
    "Some selected subjects are used in Subject Assign. Nothing was deleted.",
  categoryRequired: "Category is required",
  typeRequired: "Type is required",
} as const;

const M = SUBJECT_MESSAGES;

export const subjectSchema = z.object({
  // Trimmed, spaces collapsed; names may repeat (only the code is unique).
  name: nameSchema,
  code: z
    .string({ error: M.codeRequired })
    .transform(normalizeSubjectCode)
    .pipe(
      z
        .string()
        .min(1, M.codeRequired)
        .max(CODE_MAX_LENGTH, M.codeTooLong)
        .regex(CODE_PATTERN, M.codeFormat),
    ),
  category: z.enum(SUBJECT_CATEGORIES, { error: M.categoryRequired }),
  type: z.enum(SUBJECT_TYPES, { error: M.typeRequired }),
  status: statusSchema,
});

export type SubjectInput = z.input<typeof subjectSchema>;
export type SubjectValues = z.output<typeof subjectSchema>;

/** A row of the Subject list (Subject.png): no Category column. */
export type SubjectRow = {
  id: number;
  name: string;
  code: string;
  type: SubjectTypeValue;
  status: RecordStatusValue;
};

/** A subject as the edit page loads it. */
export type SubjectRecord = SubjectRow & { category: SubjectCategoryValue };
