import { Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton, IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type RowActionsProps = {
  /** The row's name, read out with each button: "Edit One", "Delete One". */
  name: string;
  /** A page to open (list pages) or a click (two-panel pages). */
  edit: { href: string } | { onClick: () => void };
  onDelete: () => void;
  disabled?: boolean;
  /** More buttons after the trash, as a design draws them (Staff 2.png). */
  more?: ReactNode;
  /** Buttons before the pencil (Exam Routine: view and PDF). */
  leading?: ReactNode;
};

/** The outlined pencil and trash buttons of a table row (Class.png). */
export function RowActions({
  name,
  edit,
  onDelete,
  disabled,
  more,
  leading,
}: RowActionsProps) {
  const pencil = <Icon icon={Pencil} size={16} />;
  return (
    <div className="inline-flex items-center gap-2">
      {leading}
      {"href" in edit ? (
        <IconLink label={`Edit ${name}`} icon={pencil} href={edit.href} />
      ) : (
        <IconButton
          label={`Edit ${name}`}
          icon={pencil}
          disabled={disabled}
          onClick={edit.onClick}
        />
      )}
      <IconButton
        label={`Delete ${name}`}
        tone="danger"
        icon={<Icon icon={Trash2} size={16} />}
        disabled={disabled}
        onClick={onDelete}
      />
      {more}
    </div>
  );
}
