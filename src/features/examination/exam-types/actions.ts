"use server";

// A-18 Exam Type: admin only (PRD §2.2). Each action checks the role first;
// the shared name + status helpers then validate with the form's schema,
// refuse a name in use (BR-G1), write and refresh the list.
// Exam Type 2.png has no row checkboxes, so there is no bulk delete.
import type { ActionResult } from "@/lib/action-result";
import {
  createNameStatus,
  deleteNameStatus,
  updateNameStatus,
} from "@/lib/name-status-crud";
import { requireRole } from "@/lib/permissions";
import { EXAM_TYPES } from "./resource";

type Saved = ActionResult<{ id: number }>;

export async function createExamType(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(EXAM_TYPES, input);
}

export async function updateExamType(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(EXAM_TYPES, id, input);
}

// A real delete. Once exam routine and exam assign use exam types,
// EXAM_TYPES gets an in-use check (BR-G3) and their foreign keys will refuse
// it too.
export async function deleteExamType(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(EXAM_TYPES, id);
}
