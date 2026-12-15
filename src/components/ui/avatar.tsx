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

const PHOTO_SIZES = {
  // A table row (Guardian List.png).
  sm: { box: "size-8", icon: "size-4", px: 32 },
  // The student details header (Student Details Profile.png).
  xl: { box: "size-22", icon: "size-10", px: 88 },
} as const;

type PhotoAvatarProps = {
  /** The photo's URL (/api/files/[id]), or null for the grey default. */
  src: string | null;
  size?: keyof typeof PHOTO_SIZES;
  className?: string;
};

/**
 * A round photo (32px in a table row, 88px on a details page), or the grey person
 * when there is none. Decorative: the name always appears next to it.
 * Unoptimized: the photo comes from /api/files, which checks who asks, so
 * it must not pass through the shared image optimizer cache.
 */
export function PhotoAvatar({ src, size = "sm", className }: PhotoAvatarProps) {
  const { box, icon, px } = PHOTO_SIZES[size];
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={px}
        height={px}
        unoptimized
        className={cn(
          "flex-none rounded-full bg-muted object-cover",
          box,
          className,
        )}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full bg-muted text-muted-foreground",
        box,
        className,
      )}
    >
      <UserRound className={icon} strokeWidth={1.75} />
    </span>
  );
}
