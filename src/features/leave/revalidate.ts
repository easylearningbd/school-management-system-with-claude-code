// The pages that show leave requests, after any change to one: the Request
// Log with its forms, and the student's own list and pages.
import { revalidatePath } from "next/cache";
import { LEAVE_PATH } from "./entities";

export function refreshLeavePages(): void {
  revalidatePath(LEAVE_PATH.admin.requests, "layout");
  revalidatePath(LEAVE_PATH.student.list, "layout");
}
