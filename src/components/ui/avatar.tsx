import { cn } from "@/lib/utils";

const SIZES = {
  // Table rows use the small badge type; the top bar and menus use ui-semibold.
  sm: "size-8 text-xs font-medium",
  md: "size-9 text-sm font-semibold",
  lg: "size-10 text-sm font-semibold",
} as const;

type InitialsAvatarProps = {
  initials: string;
  size?: keyof typeof SIZES;
  className?: string;
};

/** A round initials badge. Decorative: the name always appears next to it. */
export function InitialsAvatar({
  initials,
  size = "md",
  className,
}: InitialsAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full bg-primary-soft text-link",
        SIZES[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}
