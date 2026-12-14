import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { UNAVAILABLE_TITLE } from "@/components/shared/unavailable";
import { cn } from "@/lib/utils";

// Buttons spec: docs/design/system/components/Buttons. Hover styles are kept
// apart so an unavailable button can look exactly like the design at rest.
const VARIANTS = {
  primary: {
    base: "border border-primary bg-primary text-primary-foreground",
    hover: "hover:border-primary-hover hover:bg-primary-hover",
  },
  secondary: {
    base: "bg-secondary text-secondary-foreground",
    hover: "hover:bg-input",
  },
  outline: {
    base: "border border-input bg-card text-heading",
    hover: "hover:bg-accent",
  },
  ghost: { base: "text-heading", hover: "hover:bg-accent" },
  /** The confirm button of a delete dialog. */
  destructive: {
    base: "border border-destructive bg-destructive text-destructive-foreground",
    hover: "hover:border-destructive/90 hover:bg-destructive/90",
  },
  /** A delete that still asks first, e.g. "Delete Selected" (students.html). */
  danger: {
    base: "border border-danger-border bg-card text-danger-text",
    hover: "hover:bg-danger-bg",
  },
} as const;

const SIZES = {
  sm: "h-8 px-3",
  md: "h-9 px-4",
  lg: "h-10 px-4",
} as const;

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap";
const INTERACTIVE =
  "cursor-pointer transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none";

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Leading 16px Lucide icon. */
  icon?: ReactNode;
};

/** A link that looks like a Button, for actions that open another page. */
export function ButtonLink({
  variant = "primary",
  size = "md",
  icon,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      data-slot="button"
      className={cn(
        BASE,
        VARIANTS[variant].base,
        SIZES[size],
        INTERACTIVE,
        VARIANTS[variant].hover,
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  /** What the button does, e.g. "Edit One": read out instead of the icon. */
  label: string;
  /** A 16px Lucide icon. */
  icon: ReactNode;
  tone?: "default" | "danger";
};

function iconButtonClass(tone: "default" | "danger", className?: string) {
  return cn(
    "inline-flex size-8 flex-none items-center justify-center rounded-lg border border-border bg-card",
    tone === "danger" ? "text-danger-text" : "text-foreground",
    INTERACTIVE,
    "hover:bg-accent",
    className,
  );
}

/** The 32px outlined icon button of table rows (fees-groups.html). */
export function IconButton({
  label,
  icon,
  tone = "default",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={iconButtonClass(tone, className)}
      {...props}
    >
      {icon}
    </button>
  );
}

type IconLinkProps = Omit<ComponentProps<typeof Link>, "children"> & {
  /** Where the link goes, e.g. "Edit One": read out instead of the icon. */
  label: string;
  /** A 16px Lucide icon. */
  icon: ReactNode;
};

/** An IconButton that opens a page, e.g. a row's edit page. */
export function IconLink({ label, icon, className, ...props }: IconLinkProps) {
  return (
    <Link
      aria-label={label}
      title={label}
      className={iconButtonClass("default", className)}
      {...props}
    >
      {icon}
    </Link>
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Leading 16px Lucide icon. */
  icon?: ReactNode;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  /** The ongoing verb shown while loading, e.g. "Signing in…". */
  loadingText?: string;
  /**
   * The feature behind this button is not built yet. The button keeps the
   * design's look but is disabled, with a "Not available yet" tooltip.
   */
  unavailable?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  loadingText,
  unavailable = false,
  disabled,
  className,
  title,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      data-slot="button"
      disabled={disabled || loading || unavailable}
      aria-busy={loading || undefined}
      title={unavailable ? UNAVAILABLE_TITLE : title}
      className={cn(
        BASE,
        VARIANTS[variant].base,
        SIZES[size],
        unavailable
          ? // pointer-events stay on so the tooltip shows.
            "cursor-not-allowed"
          : [INTERACTIVE, VARIANTS[variant].hover],
        // A loading button keeps full colour: the spinner says it is busy.
        loading && "disabled:opacity-100",
        className,
      )}
      {...props}
    >
      {loading ? (
        <LoaderCircle
          className="size-4 flex-none animate-spin"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
