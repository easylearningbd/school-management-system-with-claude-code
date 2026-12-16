// A-49 Add / Edit Department form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { nameSchema } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import { DEPARTMENT_MESSAGES, USER_ID_MAX_LENGTH } from "./rules";

const M = DEPARTMENT_MESSAGES;

export const departmentSchema = z.object({
  // BR-G1: trimmed, inner spaces collapsed, 1-100 characters.
  name: nameSchema,
  status: statusSchema,
  // "Select One" is "": no manager (NULL). Any other id must be a teacher
  // account; the server checks that, as the form can't. null is accepted
  // too: the form sends its parsed values, which the server checks again.
  managerUserId: z
    .string({ error: M.managerGone })
    .trim()
    .max(USER_ID_MAX_LENGTH, M.managerGone)
    .nullish()
    .transform((value) => value || null),
});

export type DepartmentInput = z.input<typeof departmentSchema>;
export type DepartmentValues = z.output<typeof departmentSchema>;

/** A row of the Department table (Staff Department 2.png). */
export type DepartmentRow = {
  id: number;
  name: string;
  status: RecordStatusValue;
  managerUserId: string | null;
  /** The manager's name, or null for none. */
  managerName: string | null;
};

/**
 * A Select Manager option: the account id and "Name (email)". An inactive
 * staff member is offered only to the department they already manage, as
 * "Name (email) (Inactive)".
 */
export type ManagerChoice = { id: string; label: string; inactive: boolean };
