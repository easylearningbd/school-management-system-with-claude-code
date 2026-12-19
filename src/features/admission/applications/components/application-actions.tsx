"use client";

import { ArrowLeft, ListChecks, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import { ADMISSION_PATH } from "../../entities";
import type { ApplicationRef } from "./change-status-dialog";
import { useApplicationDialogs } from "./use-application-dialogs";

// The View page's buttons (A-35): Change status, Delete (asks first, then
// goes back to the list) and Back.

type ApplicationActionsProps = {
  application: ApplicationRef;
  change: (input: unknown) => Promise<ActionResult>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function ApplicationActions({
  application,
  change,
  remove,
}: ApplicationActionsProps) {
  const router = useRouter();
  const { askStatus, askDelete, deleting, dialogs } = useApplicationDialogs({
    change,
    remove,
    // Deleted now, or already gone: either way the page has nothing to show.
    onDeleted: () => router.replace(ADMISSION_PATH.list),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        icon={<Icon icon={ListChecks} size={16} />}
        disabled={deleting}
        onClick={() => askStatus(application)}
      >
        Change status
      </Button>
      <Button
        type="button"
        variant="danger"
        icon={<Icon icon={Trash2} size={16} />}
        loading={deleting}
        onClick={() => askDelete(application)}
      >
        Delete
      </Button>
      <ButtonLink
        href={ADMISSION_PATH.list}
        variant="outline"
        icon={<Icon icon={ArrowLeft} size={16} />}
      >
        Back
      </ButtonLink>
      {dialogs}
    </div>
  );
}
