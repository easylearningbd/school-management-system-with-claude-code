import type { ReactNode } from "react";
import { PictureSlot, type Picture } from "@/components/shared/picture-slot";
import { cn } from "@/lib/utils";

/** The public pages' content width (home.html: 1248px with 24px sides). */
export const SITE_CONTAINER = "mx-auto w-full max-w-312 px-4 sm:px-6";

type Tone = "white" | "muted" | "dark";

const TONE_CLASS: Record<Tone, string> = {
  white: "bg-card",
  muted: "bg-background",
  // The design's purple sections are our dark slate (--sidebar).
  dark: "on-dark relative isolate overflow-hidden bg-sidebar",
};

type SiteSectionProps = {
  /** The id of the section's heading. */
  labelledBy: string;
  tone?: Tone;
  /** A dark section's photo, behind a dark overlay. */
  picture?: Picture;
  children: ReactNode;
};

/** One band of a public page: its background, padding and content width. */
export function SiteSection({
  labelledBy,
  tone = "white",
  picture,
  children,
}: SiteSectionProps) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn("py-16 md:py-22", TONE_CLASS[tone])}
    >
      {tone === "dark" && picture ? (
        <>
          <PictureSlot
            picture={picture}
            decorative
            className="absolute inset-0 -z-10 h-full rounded-none border-0"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-sidebar/85"
          />
        </>
      ) : null}
      <div className={SITE_CONTAINER}>{children}</div>
    </section>
  );
}

type SectionHeadingProps = {
  id: string;
  title: string;
  intro?: string;
  /** White text on a dark section. */
  onDark?: boolean;
};

/** A section's centred title and intro (homepage.png). */
export function SectionHeading({
  id,
  title,
  intro,
  onDark = false,
}: SectionHeadingProps) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
      <h2
        id={id}
        className={cn(
          "text-2xl leading-8 font-bold md:text-3xl md:leading-9",
          onDark && "text-white",
        )}
      >
        {title}
      </h2>
      {intro ? (
        <p
          className={
            onDark ? "text-sidebar-foreground" : "text-muted-foreground"
          }
        >
          {intro}
        </p>
      ) : null}
    </div>
  );
}
