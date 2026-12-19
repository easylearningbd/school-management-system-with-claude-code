import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/** A photo slot: a placeholder with the caption until `src` is given. */
export type Picture = {
  /** The placeholder's text and the photo's alt text. */
  caption: string;
  /** A file under public/website/, e.g. "/website/campus.jpg". */
  src?: string;
};

type PictureSlotProps = {
  picture: Picture;
  /** Size and shape, e.g. "aspect-[4/3]"; the slot fills its width. */
  className?: string;
  /** A background behind text: hidden from screen readers, no caption. */
  decorative?: boolean;
  /** next/image `sizes` for a real photo. */
  sizes?: string;
};

/**
 * A photo, or until one is given (content.ts) the design's picture slot
 * (home.html `data-picture-slot`): a muted box with a border, an image icon
 * and the caption.
 */
export function PictureSlot({
  picture,
  className,
  decorative = false,
  sizes = "(min-width: 1024px) 50vw, 100vw",
}: PictureSlotProps) {
  const box = cn(
    "relative w-full overflow-hidden rounded-xl border border-border bg-muted",
    className,
  );
  if (picture.src) {
    return (
      <div className={box} aria-hidden={decorative || undefined}>
        <Image
          src={picture.src}
          alt={decorative ? "" : picture.caption}
          fill
          sizes={sizes}
          className="object-cover"
        />
      </div>
    );
  }
  // No photo behind text yet: the band's own dark colour shows (a muted box
  // under the dark overlay reads as grey).
  if (decorative) return null;
  return (
    <div
      role="img"
      aria-label={picture.caption}
      data-picture-slot=""
      className={cn(
        box,
        "flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-foreground",
      )}
    >
      <ImageIcon
        aria-hidden="true"
        className="size-6 text-muted-foreground"
        strokeWidth={1.75}
      />
      <span aria-hidden="true">{picture.caption}</span>
    </div>
  );
}
