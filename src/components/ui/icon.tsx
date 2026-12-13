import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type IconProps = {
  icon: LucideIcon;
  /** 20px in navigation and icon buttons, 16px inside text and buttons. */
  size?: 16 | 20;
  className?: string;
};

/** A decorative Lucide icon drawn the way the designs draw them (1.75 stroke). */
export function Icon({ icon: Glyph, size = 20, className }: IconProps) {
  return (
    <Glyph
      aria-hidden="true"
      strokeWidth={1.75}
      className={cn(
        "block flex-none",
        size === 16 ? "size-4" : "size-5",
        className,
      )}
    />
  );
}
