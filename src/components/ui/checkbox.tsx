import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

// Choice controls spec: a native checkbox, visually hidden over an 18px box,
// so keyboard, form and screen-reader behaviour stay native.
type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
};

export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <label className="group relative inline-flex min-h-6 cursor-pointer items-start gap-2 self-start">
      <input
        type="checkbox"
        className="absolute m-0 size-[18px] cursor-pointer opacity-0"
        {...props}
      />
      <span className="flex pt-px">
        <span
          aria-hidden="true"
          className="inline-flex size-[18px] flex-none items-center justify-center rounded-[4px] border border-muted-foreground bg-card text-primary-foreground group-has-checked:border-primary group-has-checked:bg-primary group-has-focus-visible:outline-2 group-has-focus-visible:outline-offset-2 group-has-focus-visible:outline-primary"
        >
          <Check
            className="hidden size-3.5 group-has-checked:block"
            strokeWidth={1.75}
          />
        </span>
      </span>
      <span className="text-sm font-medium text-heading">{label}</span>
    </label>
  );
}
