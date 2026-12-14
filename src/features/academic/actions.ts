"use server";

// Academic setup (PRD §4.3): admin only (PRD §2.2). Each action checks the
// role first; the shared helpers then validate with the form's schema, check
// for duplicate names, write and refresh the list.
// Deletes are real deletes for now: see the note above deleteNameStatus.
import type { ActionResult } from "@/lib/action-result";
import {
  createNameStatus,
  deleteManyNameStatus,
  deleteNameStatus,
  updateNameStatus,
} from "@/lib/name-status-crud";
import { requireRole } from "@/lib/permissions";
import { CLASSES, SECTIONS, SHIFTS } from "./resources";

type Saved = ActionResult<{ id: number }>;
type Deleted = ActionResult<{ count: number }>;

// A-02 Class

export async function createClass(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(CLASSES, input);
}

export async function updateClass(id: unknown, input: unknown): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(CLASSES, id, input);
}

export async function deleteClass(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(CLASSES, id);
}

export async function deleteClasses(ids: unknown): Promise<Deleted> {
  await requireRole("admin");
  return deleteManyNameStatus(CLASSES, ids);
}

// A-03 Section

export async function createSection(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(SECTIONS, input);
}

export async function updateSection(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(SECTIONS, id, input);
}

export async function deleteSection(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(SECTIONS, id);
}

export async function deleteSections(ids: unknown): Promise<Deleted> {
  await requireRole("admin");
  return deleteManyNameStatus(SECTIONS, ids);
}

// A-04 Shift: no bulk delete, as Shift.png has no row checkboxes.

export async function createShift(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(SHIFTS, input);
}

export async function updateShift(id: unknown, input: unknown): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(SHIFTS, id, input);
}

export async function deleteShift(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(SHIFTS, id);
}
