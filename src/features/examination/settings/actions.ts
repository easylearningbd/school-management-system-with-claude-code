"use server";

// A-25 Examination Settings: admin only (PRD §2.2). The role first, then the
// form's schema, then one upsert: the row may be missing (an older database,
// or a hand-deleted row), and saving creates it.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { invalid } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordMessages } from "@/lib/record";
import { EXAMINATION_PATH } from "../entities";
import { EXAM_PASS_MARK_KEY } from "./rules";
import { EXAM_SETTINGS_NOUNS, examSettingsSchema } from "./schemas";

const m = recordMessages(EXAM_SETTINGS_NOUNS);

/** Saves the pass mark; the result holds it as saved ("40.00" → "40"). */
export async function updateExamSettings(
  input: unknown,
): Promise<ActionResult<{ passMark: string }>> {
  await requireRole("admin");
  const parsed = examSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);

  const { passMark } = parsed.data;
  try {
    await prisma.setting.upsert({
      where: { key: EXAM_PASS_MARK_KEY },
      create: { key: EXAM_PASS_MARK_KEY, value: passMark },
      update: { value: passMark },
    });
  } catch (error) {
    logActionError("updateExamSettings", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(EXAMINATION_PATH.settings);
  return { ok: true, data: { passMark } };
}
