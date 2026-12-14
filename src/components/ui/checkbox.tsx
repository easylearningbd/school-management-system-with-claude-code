import { Check, Minus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

// Choice controls spec: a native checkbox (so keyboard, forms and screen
// readers work as usual) under an 18px box drawn in the primary colour, as
// Class.png and Class Setup Add 2.png draw it.

/**
 * The drawn box. Put it next to a visually hidden native checkbox inside an
 * element with the `group` class: it follows that checkbox's state.
 */
export function CheckboxMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-4.5 flex-none items-center justify-center rounded-sm border border-primary bg-card text-primary-foreground group-has-checked:bg-primary group-has-indeterminate:bg-primary group-has-focus-visible:outline-2 group-has-focus-visible:outline-offset-2 group-has-focus-visible:outline-primary",
        className,
      )}
    >
      <Check
        className="hidden size-3.5 group-has-checked:block"
        strokeWidth={1.75}
      />
      <Minus
        className="hidden size-3.5 group-has-indeterminate:block"
        strokeWidth={1.75}
      />
    </span>
  );
}

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
};

/** A labelled checkbox, e.g. one section of a Class Setup. */
export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "group relative inline-flex min-h-10 items-center gap-2 text-sm text-heading",
        props.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      <input
        type="checkbox"
        className="absolute top-1/2 left-0 m-0 size-4.5 -translate-y-1/2 cursor-[inherit] opacity-0"
        {...props}
      />
      <CheckboxMark />
      {label}
    </label>
  );
}
