"use server";

// A-28 Question Group: admins and teachers alike (OQ-11). Each action checks
// the role first; the shared name + status helpers then validate with the
// form's schema, refuse a name in use (BR-G1), write and refresh the list.
// Both areas' pages are refreshed, and the question pages that offer the
// groups. Question Group 2.png has no row checkboxes, so no bulk delete.
import { revalidatePath } from "next/cache";
import { HOMEWORK_PATH } from "@/features/homework/entities";
import type { ActionResult } from "@/lib/action-result";
import {
  createNameStatus,
  deleteNameStatus,
  updateNameStatus,
} from "@/lib/name-status-crud";
import { requireRole } from "@/lib/permissions";
import { questionGroupResource } from "./resource";

type Saved = ActionResult<{ id: number }>;

/** Every homework page of both areas, the question pages too. */
function refreshBothAreas(): void {
  revalidatePath(HOMEWORK_PATH.admin, "layout");
  revalidatePath(HOMEWORK_PATH.teacher, "layout");
}

export async function createQuestionGroup(input: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const result = await createNameStatus(
    questionGroupResource(user.role),
    input,
  );
  if (result.ok) refreshBothAreas();
  return result;
}

export async function updateQuestionGroup(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const result = await updateNameStatus(
    questionGroupResource(user.role),
    id,
    input,
  );
  if (result.ok) refreshBothAreas();
  return result;
}

// A real delete, unless the group has questions (BR-G3: the in-use check;
// the foreign key refuses it too).
export async function deleteQuestionGroup(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher");
  const result = await deleteNameStatus(questionGroupResource(user.role), id);
  if (result.ok) refreshBothAreas();
  return result;
}
