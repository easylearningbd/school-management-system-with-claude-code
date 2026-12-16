"use server";

// A-50 Designation: admin only (PRD §2.2). Each action checks the role
// first; the shared name + status helpers then validate with the form's
// schema, refuse a name in use (BR-G1), write and refresh the list.
// Staff Designation 2.png has no row checkboxes, so there is no bulk delete.
import type { ActionResult } from "@/lib/action-result";
import {
  createNameStatus,
  deleteNameStatus,
  updateNameStatus,
} from "@/lib/name-status-crud";
import { requireRole } from "@/lib/permissions";
import { DESIGNATIONS } from "./resource";

type Saved = ActionResult<{ id: number }>;

export async function createDesignation(input: unknown): Promise<Saved> {
  await requireRole("admin");
  return createNameStatus(DESIGNATIONS, input);
}

export async function updateDesignation(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  return updateNameStatus(DESIGNATIONS, id, input);
}

// A real delete. Once staff have designations, DESIGNATIONS gets an in-use
// check (BR-G3) and the foreign key will refuse it too.
export async function deleteDesignation(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteNameStatus(DESIGNATIONS, id);
}
