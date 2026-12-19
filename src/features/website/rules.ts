// Pure parts of the public website's pages (unit-tested): the navbar's active
// link, the slider's and the tabs' keys, and the gallery filter.
import { formatDate, fromIsoDate } from "@/lib/format";
import type { GalleryCategory, GalleryItem } from "./content";

/** Home is active on "/" only; another link on its page and below it. */
export function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** `index` moved by `step` around a ring of `length` items. */
export function wrapIndex(index: number, step: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + step) % length) + length) % length;
}

/**
 * The item a key moves to in a slider or a tab list: the arrows step around
 * the ring, Home and End jump to the ends; other keys move nothing (null).
 */
export function indexForKey(
  key: string,
  index: number,
  length: number,
): number | null {
  switch (key) {
    case "ArrowRight":
      return wrapIndex(index, 1, length);
    case "ArrowLeft":
      return wrapIndex(index, -1, length);
    case "Home":
      return 0;
    case "End":
      return Math.max(length - 1, 0);
    default:
      return null;
  }
}

export const GALLERY_ALL = "All";
export type GalleryFilter = typeof GALLERY_ALL | GalleryCategory;

export function filterGallery(
  items: readonly GalleryItem[],
  filter: GalleryFilter,
): GalleryItem[] {
  return filter === GALLERY_ALL
    ? [...items]
    : items.filter((item) => item.category === filter);
}

/** "10", "Dec" and "2026" of a YYYY-MM-DD date, for an event's date badge. */
export function dateBadge(isoDate: string): {
  day: string;
  month: string;
  year: string;
} {
  const [day = "", month = "", year = ""] = formatDate(
    fromIsoDate(isoDate),
  ).split(" ");
  return { day, month, year };
}
