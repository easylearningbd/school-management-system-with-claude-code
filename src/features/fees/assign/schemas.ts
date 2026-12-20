// Fees Assign add / edit: one schema for the form and the server action.
// Every field also accepts its own output (ids as numbers, null for no
// filter), so the action checks the form's parsed values again. The ticked
// fees and students are id lists; the action decides what each id may be.
import * as z from "zod";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { GENDERS, type GenderValue } from "@/features/students/students/rules";
import { parseRecordId, recordIdSchema } from "@/lib/record";
import { FEES_ASSIGN_MESSAGES as M } from "./rules";

/** More fees or students than this in one save is not a real form. */
export const MAX_ASSIGN_FEES = 100;
export const MAX_ASSIGN_STUDENTS = 1_000;

/** Gender: "" (or null) for no filter. */
const genderSchema = z
  .union([z.enum(GENDERS), z.literal(""), z.null()], {
    error: M.choiceInvalid,
  })
  .optional()
  .transform((value) => (value ? value : null));

/** Student Category: "" (or null) for no filter, else its id. */
const categorySchema = z
  .union([z.string(), z.number(), z.null()], { error: M.choiceInvalid })
  .optional()
  .transform((value, ctx) => {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    if (text === "") return null;
    const id = parseRecordId(text);
    if (id === null) {
      ctx.addIssue({ code: "custom", message: M.choiceInvalid });
      return z.NEVER;
    }
    return id;
  });

/** The ticked ids: at least one, each once. */
function tickedIds(message: string, max: number) {
  return z
    .array(recordIdSchema, { error: message })
    .max(max, { error: message })
    .transform((ids) => [...new Set(ids)])
    .refine((ids) => ids.length > 0, { error: message });
}

export const feesAssignSchema = z.object({
  feesGroupId: selectedId(M.selectGroup),
  classId: selectedId(M.selectClass),
  sectionId: selectedId(M.selectSection),
  gender: genderSchema,
  studentCategoryId: categorySchema,
  feesMasterIds: tickedIds(M.selectFees, MAX_ASSIGN_FEES),
  studentIds: tickedIds(M.selectStudents, MAX_ASSIGN_STUDENTS),
});

export type FeesAssignInput = z.input<typeof feesAssignSchema>;
export type FeesAssignValues = z.output<typeof feesAssignSchema>;

/** The form's fields, in the order a server message should focus them. */
export const FEES_ASSIGN_FIELDS = [
  "feesGroupId",
  "classId",
  "sectionId",
  "gender",
  "studentCategoryId",
  "feesMasterIds",
  "studentIds",
] as const;

/** What a save did: the assign, and the fees it added, removed and skipped. */
export type FeesAssignSaved = {
  id: number;
  added: number;
  removed: number;
  skipped: number;
};

/** One row of the list (Fees Assign 2.png), ready to show. */
export type FeesAssignRow = {
  id: number;
  group: string;
  /** "Three (B)" */
  classSection: string;
  /** The Student Category filter's name, or "N/A". */
  category: string;
  /** "Male", "Female" or "N/A". */
  gender: string;
  /** How many students have its fees (the delete dialog says so). */
  students: number;
};

/** One line of the Students List modal: a student's fee. */
export type FeesAssignViewRow = {
  id: number;
  admissionNo: string;
  studentName: string;
  classSection: string;
  feesType: string;
  guardianName: string;
  mobile: string;
};

/** A fee of the Fees Types table: a fees master of the group. */
export type AssignFee = {
  id: number;
  /** The fees type's name, "(Inactive)" when the master is inactive. */
  name: string;
  /** "120.00" */
  amount: string;
  amountCents: number;
};

/** A student of the Students List table. */
export type AssignStudent = {
  id: number;
  admissionNo: string;
  name: string;
  /** "One (A)", or "—" when not enrolled this session. */
  classSection: string;
  guardianName: string;
  guardianPhone: string;
  gender: GenderValue | null;
  categoryId: number | null;
  inClass: boolean;
  assigned: boolean;
};

export type AssignChoice = { id: number; label: string };

/** An assign of the session, so the Add page can open it instead. */
export type ExistingAssign = {
  id: number;
  feesGroupId: number;
  classId: number;
  sectionId: number;
};

/** The edit page's saved values. */
export type FeesAssignForEdit = {
  id: number;
  feesGroupId: number;
  classId: number;
  sectionId: number;
  gender: GenderValue | null;
  studentCategoryId: number | null;
  feesMasterIds: number[];
  studentIds: number[];
};
