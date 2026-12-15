"use client";

import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FieldControlProps } from "@/components/shared/form-field";
import { Icon } from "@/components/ui/icon";
import { IMAGE_ACCEPT, imageProblem } from "@/lib/file-type";
import { cn } from "@/lib/utils";

// An image upload field (Guardian Create.png): "Choose image…" with a Browse
// button, then a 100×100 preview (BR-G5). On an edit page the saved image
// shows until a new one is chosen; it is kept unless one is. The form's
// schema checks the file (type by content, size); this only previews it.

type ImageFieldProps = FieldControlProps & {
  /** The form field's name, also on the hidden file input. */
  name: string;
  /** The field's label, for the preview's alt text. */
  label: string;
  /** The file chosen now, if any. */
  value: File | undefined;
  onChange: (file: File) => void;
  onBlur?: () => void;
  /** The saved image's URL (edit page), or null for none. */
  currentSrc?: string | null;
};

type Preview = { file: File; url: string };

export function ImageField({
  id,
  invalid,
  "aria-describedby": describedBy,
  name,
  label,
  value,
  onChange,
  onBlur,
  currentSrc = null,
}: ImageFieldProps) {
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
    if ((await imageProblem(file)) === null) {
      setPreview({ file, url: URL.createObjectURL(file) });
    }
  }

  // The preview of the file chosen now; with none chosen, the saved image.
  const shown =
    value === undefined
      ? currentSrc
      : preview?.file === value && !invalid
        ? preview.url
        : null;
  const fileNameId = `${id}-file`;

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        name={name}
        accept={IMAGE_ACCEPT}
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
      <button
        type="button"
        id={id}
        // A button can't be aria-invalid; the error is in its description.
        aria-describedby={[fileNameId, describedBy].filter(Boolean).join(" ")}
        onClick={() => input.current?.click()}
        onBlur={onBlur}
        className={cn(
          "flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border bg-card pr-1 pl-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          invalid ? "border-danger" : "border-input",
        )}
      >
        <Icon
          icon={ImageIcon}
          size={16}
          className="flex-none text-muted-foreground"
        />
        <span
          id={fileNameId}
          className={cn(
            "min-w-0 flex-1 truncate",
            value ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {value ? value.name : "Choose image…"}
        </span>
        <span
          aria-hidden="true"
          className="inline-flex h-8 flex-none items-center rounded-md border border-border bg-card px-3 text-xs font-medium text-heading"
        >
          Browse
        </span>
      </button>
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
