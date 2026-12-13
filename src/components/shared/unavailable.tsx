import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Controls for features that are not built yet keep the design's look but do
// nothing: no navigation, no 404s. They say why in a tooltip.
export const UNAVAILABLE_TITLE = "Not available yet";

/** Props that turn any element into an unavailable control. */
export const unavailableProps = {
  "aria-disabled": true,
  title: UNAVAILABLE_TITLE,
} as const;

type UnavailableLinkProps = {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
};

/**
 * A link whose page does not exist yet. It has no href, so it cannot be
 * followed or focused, but it still reads as a (disabled) link.
 */
export function UnavailableLink({
  children,
  className,
  ...props
}: UnavailableLinkProps) {
  return (
    <span
      role="link"
      {...unavailableProps}
      {...props}
      className={cn("cursor-not-allowed", className)}
    >
      {children}
    </span>
  );
}
