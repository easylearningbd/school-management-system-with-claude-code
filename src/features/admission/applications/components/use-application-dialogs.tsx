"use client";

import { useState, type ReactNode } from "react";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { ADMISSION_NOUNS } from "../../entities";
import { ADMISSION_MESSAGES as M } from "../../rules";
import {
  type ApplicationRef,
  ChangeStatusDialog,
} from "./change-status-dialog";

// The two dialogs of an application, shared by the list's rows and the View
// page: Change status, and Delete (which asks first).

type ApplicationDialogsOptions = {
  change: (input: unknown) => Promise<ActionResult>;
  remove: (id: unknown) => Promise<ActionResult>;
  /** The application is gone: deleted now, or by someone else before. */
  onDeleted?: () => void;
};

export function useApplicationDialogs({
  change,
  remove,
  onDeleted,
}: ApplicationDialogsOptions): {
  askStatus: (application: ApplicationRef) => void;
  askDelete: (application: ApplicationRef) => void;
  deleting: boolean;
  dialogs: ReactNode;
} {
  const [changing, setChanging] = useState<ApplicationRef | null>(null);
  const { askOne, deleting, dialog } = useDeleteDialog<ApplicationRef>({
    messages: recordMessages(ADMISSION_NOUNS),
    title: (row) => M.confirmDelete(row.studentName, row.applicationNo),
    describe: () => M.filesDeletedToo,
    remove,
    onGone: onDeleted,
  });
  return {
    askStatus: setChanging,
    askDelete: askOne,
    deleting,
    dialogs: (
      <>
        {dialog}
        <ChangeStatusDialog
          application={changing}
          onClose={() => setChanging(null)}
          change={change}
        />
      </>
    ),
  };
}
