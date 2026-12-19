import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Feedback spec: an inline alert with an icon, a title and optional detail.
const TONES = {
  danger: {
    box: "border-danger-border bg-danger-bg text-danger-text",
    Icon: CircleAlert,
  },
  info: { box: "border-info-border bg-info-bg text-info-text", Icon: Info },
  // A yellow note: something to fix, nothing is broken (marks grade gaps).
  warning: {
    box: "border-warning-border bg-warning-bg text-warning-text",
    Icon: TriangleAlert,
  },
  // Something was done, e.g. an online admission was sent (P-03).
  success: {
    box: "border-success-border bg-success-bg text-success-text",
    Icon: CircleCheck,
  },
} as const;

type AlertProps = {
  tone: keyof typeof TONES;
  title: ReactNode;
  children?: ReactNode;
};

export function Alert({ tone, title, children }: AlertProps) {
  const { box, Icon } = TONES[tone];
  return (
    <div
      data-slot="alert"
      // Errors are announced at once, a success politely; info and warning
      // notes are not urgent.
      role={
        tone === "danger" ? "alert" : tone === "success" ? "status" : undefined
      }
      className={cn("flex items-start gap-3 rounded-lg border px-4 py-3", box)}
    >
      <Icon
        className="size-5 flex-none"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-semibold">{title}</p>
        {children ? <div className="text-sm">{children}</div> : null}
      </div>
    </div>
  );
}
