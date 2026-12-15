import { UserRound } from "lucide-react";
import Image from "next/image";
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

type PhotoAvatarProps = {
  /** The photo's URL (/api/files/[id]), or null for the grey default. */
  src: string | null;
  className?: string;
};

/**
 * A 32px round photo in a table row (Guardian List.png), or the grey person
 * when there is none. Decorative: the name always appears next to it.
 * Unoptimized: the photo comes from /api/files, which checks who asks, so
 * it must not pass through the shared image optimizer cache.
 */
export function PhotoAvatar({ src, className }: PhotoAvatarProps) {
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={32}
        height={32}
        unoptimized
        className={cn(
          "size-8 flex-none rounded-full bg-muted object-cover",
          className,
        )}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 flex-none items-center justify-center rounded-full bg-muted text-muted-foreground",
        className,
      )}
    >
      <UserRound className="size-4" strokeWidth={1.75} />
    </span>
  );
}
