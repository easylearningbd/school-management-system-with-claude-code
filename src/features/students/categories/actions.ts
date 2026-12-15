"use server";

// A-33 Student Category: admin only (PRD §2.2). Each action checks the role
// first; the shared name + status helpers then validate with the form's
// schema, refuse a name in use (BR-G1), write and refresh the list.
// Student Category 2.png has no row checkboxes, so there is no bulk delete.
import type { ActionResult } from "@/lib/action-result";
import {
  createNameStatus,
  deleteNameStatus,
  updateNameStatus,
} from "@/lib/name-status-crud";
import { requireRole } from "@/lib/permissions";
import { STUDENT_CATEGORIES } from "./resource";

type Saved = ActionResult<{ id: number }>;

export async function createStudentCategory(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(STUDENT_CATEGORIES, input);
}

export async function updateStudentCategory(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(STUDENT_CATEGORIES, id, input);
}

// A real delete. A category that students have can't be deleted (BR-G3):
// STUDENT_CATEGORIES checks first, and the foreign key refuses it too.
export async function deleteStudentCategory(
  id: unknown,
): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(STUDENT_CATEGORIES, id);
}
