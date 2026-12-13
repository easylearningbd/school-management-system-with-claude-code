import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

// Text inputs spec: the 40px bordered box (".fld" in the screens) carries the
// focus outline and the error border; the input inside stays unstyled.
export type TextInputProps = ComponentProps<"input"> & {
  invalid?: boolean;
  /** Control at the right edge, e.g. the show-password button. */
  trailing?: ReactNode;
};

export function TextInput({
  invalid = false,
  trailing,
  className,
  ...props
}: TextInputProps) {
  return (
    <div
      data-slot="input"
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary",
        // A disabled field reads as fixed: muted box, muted text.
        "has-disabled:cursor-not-allowed has-disabled:bg-muted",
        invalid ? "border-danger" : "border-input",
        trailing ? "gap-1 pr-1" : null,
      )}
    >
      <input
        aria-invalid={invalid || undefined}
        className={cn(
          "h-9 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-foreground outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:text-muted-foreground",
          className,
        )}
        {...props}
      />
      {trailing}
    </div>
  );
}
