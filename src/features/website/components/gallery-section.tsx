"use client";

import { useState } from "react";
import { PictureSlot } from "@/components/shared/picture-slot";
import type { GalleryCategory, GalleryItem } from "@/features/website/content";
import {
  GALLERY_ALL,
  filterGallery,
  type GalleryFilter,
} from "@/features/website/rules";
import { cn } from "@/lib/utils";
import { SectionHeading, SiteSection } from "./section";

type GallerySectionProps = {
  title: string;
  intro: string;
  /** The filter buttons after "All", in order. */
  categories: readonly GalleryCategory[];
  items: readonly GalleryItem[];
};

/**
 * "Our Gallery": the filter buttons (pressed = shown) and the pictures of
 * that category; the filter pills are home.html's.
 */
export function GallerySection({
  title,
  intro,
  categories,
  items,
}: GallerySectionProps) {
  const [filter, setFilter] = useState<GalleryFilter>(GALLERY_ALL);
  const filters: readonly GalleryFilter[] = [GALLERY_ALL, ...categories];
  const shown = filterGallery(items, filter);

  return (
    <SiteSection labelledBy="gallery-title">
      <SectionHeading id="gallery-title" title={title} intro={intro} />
      <div
        role="group"
        aria-label="Filter pictures"
        className="mt-8 flex flex-wrap justify-center gap-2"
      >
        {filters.map((option) => {
          const pressed = option === filter;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => setFilter(option)}
              className={cn(
                "h-9 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none",
                pressed
                  ? "border-primary-soft bg-primary-soft text-link"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {`Showing ${shown.length} pictures`}
      </p>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((item) => (
          <li key={item.caption}>
            <figure className="flex flex-col gap-2">
              <PictureSlot
                picture={item}
                className="aspect-4/3"
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              />
              <figcaption className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-heading">{item.caption}</span>
                <span className="flex-none text-xs text-muted-foreground">
                  {item.category}
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
