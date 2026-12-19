"use client";

import { Download, FileText, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import type { FieldControlProps } from "@/components/shared/form-field";
import { Icon } from "@/components/ui/icon";
import { DOCUMENT_ACCEPT } from "@/lib/file-type";
import { cn } from "@/lib/utils";

// The drop-zone look of a document field (Homework Add Document.png): a
// dashed box with an "Add file" button and "or drop a file to upload". A
// file dropped on the box counts as chosen, like one picked with the
// button. The chosen (or saved) file shows by its name, with a download
// link for a saved one and a trash button when the form allows removing
// it. Like FileField, it only shows the file: the form's schema checks it
// (type by content, size).

export type FileDropZoneProps = FieldControlProps & {
  /** The form field's name, also on the hidden file input. */
  name: string;
  /** The field's label, for the buttons' names. */
  label: string;
  /** The file chosen now, if any. */
  value: File | undefined;
  onChange: (file: File) => void;
  onBlur?: () => void;
  /** The saved file's name, shown until a new one is chosen. */
  currentName?: string | null;
  /** The saved file's download link. */
  currentHref?: string | null;
  /** Shows a trash button while a file is chosen or saved. */
  onRemove?: () => void;
  /** Shows the saved file only, with no Add file (a locked form). */
  readOnly?: boolean;
  /** What the file picker offers: every document type by default. */
  accept?: string;
};

const ACTION_BUTTON =
  "inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-md border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function FileDropZone({
  id,
  invalid,
  "aria-describedby": describedBy,
  name,
  label,
  value,
  onChange,
  onBlur,
  currentName = null,
  currentHref = null,
  onRemove,
  readOnly = false,
  accept = DOCUMENT_ACCEPT,
}: FileDropZoneProps) {
  const input = useRef<HTMLInputElement>(null);
  // A file is being dragged over the box.
  const [over, setOver] = useState(false);
  const fileName = value?.name ?? currentName;
  const fileNameId = `${id}-file`;

  function onDragOver(event: DragEvent<HTMLDivElement>): void {
    if (readOnly || !event.dataTransfer.types.includes("Files")) return;
    // Without this the browser opens the file instead of dropping it here.
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setOver(true);
  }

  function onDrop(event: DragEvent<HTMLDivElement>): void {
    setOver(false);
    if (readOnly) return;
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) onChange(file);
  }

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        "flex min-h-36 flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-5 text-center transition-colors duration-150 motion-reduce:transition-none",
        invalid ? "border-danger" : "border-input",
        over ? "border-primary bg-primary-soft" : "bg-card",
        readOnly && "bg-muted",
      )}
    >
      <input
        ref={input}
        disabled={readOnly}
        type="file"
        name={name}
        accept={accept}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, so choosing the same file again still counts as a change.
          event.target.value = "";
          // Cancelling the picker keeps the current choice.
          if (file) onChange(file);
        }}
      />
      {fileName ? (
        <div className="flex w-full max-w-full min-w-0 items-center gap-2 rounded-lg border border-border bg-card py-1 pr-1 pl-3 text-left text-sm">
          <Icon
            icon={FileText}
            size={16}
            className="flex-none text-muted-foreground"
          />
          <span
            id={fileNameId}
            className="min-w-0 flex-1 truncate text-foreground"
          >
            {fileName}
          </span>
          {value === undefined && currentHref ? (
            <a
              href={currentHref}
              aria-label={`Download ${label}`}
              title={`Download ${label}`}
              className={cn(
                ACTION_BUTTON,
                "text-muted-foreground hover:text-heading",
              )}
            >
              <Icon icon={Download} size={16} />
            </a>
          ) : null}
          {onRemove && !readOnly ? (
            <button
              type="button"
              aria-label={`Remove ${label}`}
              title={`Remove ${label}`}
              onClick={onRemove}
              className={cn(
                ACTION_BUTTON,
                "text-danger-text hover:bg-danger-bg",
              )}
            >
              <Icon icon={Trash2} size={16} />
            </button>
          ) : null}
        </div>
      ) : null}
      {readOnly ? (
        fileName ? null : (
          <span id={id} className="text-sm text-muted-foreground">
            No file
          </span>
        )
      ) : (
        <>
          <button
            type="button"
            id={id}
            // A button can't be aria-invalid; the error is in its description.
            aria-describedby={[fileName ? fileNameId : null, describedBy]
              .filter(Boolean)
              .join(" ")}
            onClick={() => input.current?.click()}
            onBlur={onBlur}
            className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-heading hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {fileName ? "Change file" : "Add file"}
          </button>
          <p className="text-sm text-muted-foreground">
            or drop a file to upload
          </p>
        </>
      )}
    </div>
  );
}
