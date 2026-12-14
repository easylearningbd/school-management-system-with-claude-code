import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Select spec: a native select drawn like the 40px text input, with a
// chevron, as the screens draw it (fees-groups.html). Native, so keyboard,
// phone pickers and screen readers work without extra code.
type SelectProps = ComponentProps<"select"> & {
  invalid?: boolean;
  /** Classes for the box, e.g. a fixed width. */
  boxClassName?: string;
};

export function Select({
  invalid = false,
  boxClassName,
  className,
  children,
  ...props
}: SelectProps) {
  return (
    <div className={cn("relative w-full", boxClassName)}>
      <select
        aria-invalid={invalid || undefined}
        className={cn(
          "h-10 w-full cursor-pointer appearance-none rounded-lg border bg-card pr-9 pl-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
          invalid ? "border-danger" : "border-input",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={1.75}
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
