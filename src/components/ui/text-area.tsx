import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// A multi-line text box (Student Edit.png, Previous School Information),
// drawn like TextInput: the same border, focus outline and error border.
type TextAreaProps = ComponentProps<"textarea"> & { invalid?: boolean };

export function TextArea({
  invalid = false,
  className,
  rows = 4,
  ...props
}: TextAreaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full resize-y rounded-lg border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
        invalid ? "border-danger" : "border-input",
        className,
      )}
      {...props}
    />
  );
}
