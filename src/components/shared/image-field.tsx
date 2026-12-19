"use client";

import { Download, FileText, ImageIcon, Trash2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { FileDropZone } from "@/components/shared/file-drop-zone";
import type { FieldControlProps } from "@/components/shared/form-field";
import { Icon } from "@/components/ui/icon";
import { DOCUMENT_ACCEPT, IMAGE_ACCEPT, imageProblem } from "@/lib/file-type";
import { cn } from "@/lib/utils";

// A file upload field (Guardian Create.png, Student Create 2.png): "Choose
// image…" or "Choose file…" with a Browse button. A photo then shows a
// 100×100 preview (BR-G5); a document shows its name. On an edit page the
// saved file shows until a new one is chosen; it is kept unless one is, or
// unless the trash button removes it (Student Edit.png). The form's schema
// checks the file (type by content, size); this only shows it. Homework
// files use the drop-zone look instead (look="dropzone", file-drop-zone.tsx).

type FileFieldProps = FieldControlProps & {
  /** The form field's name, also on the hidden file input. */
  name: string;
  /** The field's label, for the preview's alt text and the buttons. */
  label: string;
  /** A photo (with a preview) or a document (PDF, DOC, DOCX, JPG, PNG). */
  kind?: "image" | "document";
  /** The file chosen now, if any. */
  value: File | undefined;
  onChange: (file: File) => void;
  onBlur?: () => void;
  /** The saved image's URL (edit page), or null for none. */
  currentSrc?: string | null;
  /** The saved file's name, shown until a new one is chosen. */
  currentName?: string | null;
  /** The saved document's download link. */
  currentHref?: string | null;
  /**
   * Shows a trash button while a file is chosen or saved: the form clears
   * the chosen file and marks the saved one for deletion.
   */
  onRemove?: () => void;
  /** Shows the saved file only, with no Browse (a saved document row). */
  readOnly?: boolean;
  /**
   * The box with Browse, or a dashed drop zone with "Add file" (Homework
   * Add Document.png; documents only).
   */
  look?: "field" | "dropzone";
  /** What the drop zone's file picker offers (a leave attachment's types). */
  accept?: string;
};

type Preview = { file: File; url: string };

const PLACEHOLDER = { image: "Choose image…", document: "Choose file…" };

export function FileField({ look = "field", ...props }: FileFieldProps) {
  // A drop zone has no preview: it is for documents (kind and currentSrc
  // are not its props).
  if (look === "dropzone") return <FileDropZone {...props} />;
  return <FileBox {...props} />;
}

function FileBox({
  id,
  invalid,
  "aria-describedby": describedBy,
  name,
  label,
  kind = "image",
  value,
  onChange,
  onBlur,
  currentSrc = null,
  currentName = null,
  currentHref = null,
  onRemove,
  readOnly = false,
  accept,
}: Omit<FileFieldProps, "look">) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);

  // Each preview URL is freed when it is replaced or the field goes away.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function choose(file: File): Promise<void> {
    onChange(file);
    // A file that is not an image gets no preview, only the field's error.
    if (kind === "image" && (await imageProblem(file)) === null) {
      setPreview({ file, url: URL.createObjectURL(file) });
    }
  }

  // The preview of the file chosen now; with none chosen, the saved image.
  const shown =
    kind !== "image"
      ? null
      : value === undefined
        ? currentSrc
        : preview?.file === value && !invalid
          ? preview.url
          : null;
  const fileName = value?.name ?? currentName;
  const hasFile = value !== undefined || currentName !== null || shown !== null;
  const fileNameId = `${id}-file`;
  const box =
    "flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border pr-1 pl-3 text-left text-sm";
  const fileIcon = (
    <Icon
      icon={kind === "image" ? ImageIcon : FileText}
      size={16}
      className="flex-none text-muted-foreground"
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        disabled={readOnly}
        type="file"
        name={name}
        accept={accept ?? (kind === "image" ? IMAGE_ACCEPT : DOCUMENT_ACCEPT)}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, so choosing the same file again still counts as a change.
          event.target.value = "";
          // Cancelling the picker keeps the current choice.
          if (file) void choose(file);
        }}
      />
      <div className="flex items-center gap-2">
        {readOnly ? (
          <span
            id={id}
            className={cn(box, "border-input bg-muted text-foreground")}
          >
            {fileIcon}
            <span id={fileNameId} className="min-w-0 flex-1 truncate">
              {fileName ?? PLACEHOLDER[kind]}
            </span>
          </span>
        ) : (
          <button
            type="button"
            id={id}
            // A button can't be aria-invalid; the error is in its description.
            aria-describedby={[fileNameId, describedBy]
              .filter(Boolean)
              .join(" ")}
            onClick={() => input.current?.click()}
            onBlur={onBlur}
            className={cn(
              box,
              "cursor-pointer bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              invalid ? "border-danger" : "border-input",
            )}
          >
            {fileIcon}
            <span
              id={fileNameId}
              className={cn(
                "min-w-0 flex-1 truncate",
                fileName ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {fileName ?? PLACEHOLDER[kind]}
            </span>
            <span
              aria-hidden="true"
              className="inline-flex h-8 flex-none items-center rounded-md border border-border bg-card px-3 text-xs font-medium text-heading"
            >
              Browse
            </span>
          </button>
        )}
        {value === undefined && currentHref ? (
          <a
            href={currentHref}
            aria-label={`Download ${label}`}
            title={`Download ${label}`}
            className="inline-flex size-10 flex-none items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Icon icon={Download} size={16} />
          </a>
        ) : null}
        {onRemove && hasFile ? (
          <button
            type="button"
            aria-label={`Remove ${label}`}
            title={`Remove ${label}`}
            onClick={onRemove}
            className="inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-danger-text hover:bg-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Icon icon={Trash2} size={16} />
          </button>
        ) : null}
      </div>
      {shown ? (
        <Image
          src={shown}
          alt={value ? `${label}: the image chosen` : `${label}: saved image`}
          width={100}
          height={100}
          unoptimized
          className="size-25 rounded-lg border border-border bg-muted object-cover"
        />
      ) : null}
    </div>
  );
}

/** A photo field: a FileField with a 100×100 preview. */
export function ImageField(props: Omit<FileFieldProps, "kind">) {
  return <FileField {...props} kind="image" />;
}
