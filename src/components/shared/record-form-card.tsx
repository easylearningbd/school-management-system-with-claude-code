"use client";

import { SquareCheckBig } from "lucide-react";
import { useId, type FormEventHandler, type ReactNode } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type RecordFormCardProps = {
  /** "Add Class" or "Edit Class". */
  title: string;
  /** Edit mode: Cancel appears and Submit becomes Update. */
  editing: boolean;
  saving: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancel: () => void;
  children: ReactNode;
};

/**
 * The left card of a two-panel page: "Add Class" with Submit (Class.png), or
 * "Edit Class" with Cancel and Update once a row's pencil is clicked (no
 * design; fees-groups-edit-state.html shows the same idea).
 */
export function RecordFormCard({
  title,
  editing,
  saving,
  onSubmit,
  onCancel,
  children,
}: RecordFormCardProps) {
  const titleId = useId();
  return (
    <Card>
      <CardHeader titleId={titleId} title={title} />
      <form
        noValidate
        onSubmit={onSubmit}
        aria-labelledby={titleId}
        className="flex flex-col gap-4 p-6"
      >
        {children}
        <div className="flex justify-end gap-2 pt-2">
          {editing ? (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="submit"
            icon={<Icon icon={SquareCheckBig} size={16} />}
            loading={saving}
            loadingText={editing ? "Updating…" : "Submitting…"}
          >
            {editing ? "Update" : "Submit"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
