// Every homework page shows data the others change (a submission locks the
// homework and fills the Submissions page; marks reach the student's
// list), so each save refreshes all three areas' homework pages.
import { revalidatePath } from "next/cache";
import { HOMEWORK_PATH } from "./entities";

/** Both editors' homework pages and the students' (S-06). */
export function refreshHomeworkPages(): void {
  revalidatePath(HOMEWORK_PATH.admin, "layout");
  revalidatePath(HOMEWORK_PATH.teacher, "layout");
  revalidatePath(HOMEWORK_PATH.student, "layout");
}
