"use client";

import { Info } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { FormFieldset } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Radio } from "@/components/ui/radio";
import { toast } from "@/components/ui/sonner";
import type { ActionResult } from "@/lib/action-result";
import {
  ADMISSION_STATUS_LABEL,
  ADMISSION_STATUSES,
  ADMISSION_MESSAGES as M,
  type AdmissionStatus,
} from "../../rules";

// Change status (A-35, OQ-8): Pending, Approved or Rejected, and Save. The
// server records who decided it and when.

export type ApplicationRef = {
  id: number;
  studentName: string;
  applicationNo: string;
  status: AdmissionStatus;
};

type ChangeStatusDialogProps = {
  /** The application to change, or null when the dialog is closed. */
  application: ApplicationRef | null;
  onClose: () => void;
  change: (input: unknown) => Promise<ActionResult>;
};

export function ChangeStatusDialog({
  application,
  onClose,
  change,
}: ChangeStatusDialogProps) {
  const formId = useId();
  const [saving, setSaving] = useState(false);

  async function save(status: AdmissionStatus): Promise<void> {
    if (!application) return;
    setSaving(true);
    try {
      const result = await change({ id: application.id, status });
      if (result.ok) {
        toast.success(M.statusUpdated);
        onClose();
      } else {
        toast.error(result.error);
        if (result.code === "NOT_FOUND") onClose();
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.statusFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={application !== null}
      title="Change status"
      description={
        application
          ? `${application.studentName} (${application.applicationNo})`
          : undefined
      }
      onClose={() => {
        if (!saving) onClose();
      }}
      className="w-[440px]"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      {application ? (
        // Keyed: each opening starts from the application's own status.
        <StatusForm
          key={`${application.id}-${application.status}`}
          formId={formId}
          initial={application.status}
          onSave={save}
        />
      ) : null}
    </Dialog>
  );
}

function StatusForm({
  formId,
  initial,
  onSave,
}: {
  formId: string;
  initial: AdmissionStatus;
  onSave: (status: AdmissionStatus) => Promise<void>;
}) {
  const [status, setStatus] = useState(initial);
  const fieldId = useId();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSave(status);
  }

  return (
    <form
      id={formId}
      onSubmit={submit}
      className="flex flex-col gap-4 px-6 pb-5"
    >
      <FormFieldset id={fieldId} legend="Status">
        {ADMISSION_STATUSES.map((value) => (
          <Radio
            key={value}
            name="status"
            value={value}
            label={ADMISSION_STATUS_LABEL[value]}
            checked={status === value}
            onChange={() => setStatus(value)}
          />
        ))}
      </FormFieldset>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Icon icon={Info} size={16} className="mt-0.5 flex-none" />
        {M.approvingNote}
      </p>
    </form>
  );
}
