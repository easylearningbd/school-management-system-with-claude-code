import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

// A labelled radio (Student Create 2.png, Password): a native radio, so
// keyboard and screen readers work as usual, under an 18px circle drawn in
// the primary colour like CheckboxMark.
type RadioProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
};

export function Radio({ label, className, ...props }: RadioProps) {
  return (
    <label
      className={cn(
        "group relative inline-flex min-h-8 items-center gap-2 text-sm text-heading",
        props.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      <input
        type="radio"
        className="absolute top-1/2 left-0 m-0 size-4.5 -translate-y-1/2 cursor-[inherit] opacity-0"
        {...props}
      />
      <span
        aria-hidden="true"
        className="inline-flex size-4.5 flex-none items-center justify-center rounded-full border border-primary bg-card group-has-checked:border-[5px] group-has-focus-visible:outline-2 group-has-focus-visible:outline-offset-2 group-has-focus-visible:outline-primary"
      />
      {label}
    </label>
  );
}
