"use client";

import { PencilLine, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { STUDENT_NOUNS, STUDENTS_PATH, studentEditPath } from "../entities";
import { STUDENT_MESSAGES } from "../students/rules";

// The admin's Edit and Delete on a student's details page (A-55). Delete
// asks as the Student List does, then goes back to the list.

type StudentDetailsActionsProps = {
  student: { id: number; name: string };
  remove: (id: unknown) => Promise<ActionResult>;
};

export function StudentDetailsActions({
  student,
  remove,
}: StudentDetailsActionsProps) {
  const router = useRouter();
  const { askOne, deleting, dialog } = useDeleteDialog<typeof student>({
    messages: recordMessages(STUDENT_NOUNS),
    title: (row) => `Delete ${row.name}?`,
    describe: () => STUDENT_MESSAGES.deleteAlso,
    remove,
    // Deleted now, or already gone: either way the page has nothing to show.
    onGone: () => router.replace(STUDENTS_PATH.students),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <ButtonLink
        href={studentEditPath(student.id)}
        variant="outline"
        icon={<Icon icon={PencilLine} size={16} />}
      >
        Edit
      </ButtonLink>
      <Button
        variant="danger"
        icon={<Icon icon={Trash2} size={16} />}
        type="button"
        loading={deleting}
        onClick={() => askOne(student)}
      >
        Delete
      </Button>
      {dialog}
    </div>
  );
}
