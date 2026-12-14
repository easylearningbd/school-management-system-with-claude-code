// Server-side pagination for list pages (PRD §4.1 "Show 10 Per Page", §8.2).
// The page and page size live in the URL (?page=2&perPage=25), so a refresh
// or a shared link keeps the place. Pure functions: server, client and tests.

export const PER_PAGE_OPTIONS = [10, 25, 50, 100] as const;
export type PerPage = (typeof PER_PAGE_OPTIONS)[number];
export const DEFAULT_PER_PAGE: PerPage = 10;

export type PageRequest = { page: number; perPage: PerPage };

/** One page of a list, as the server sends it to the table. */
export type ListPage<Row> = {
  rows: Row[];
  total: number;
  page: number;
  perPage: PerPage;
  pageCount: number;
};

/** The query of a Next.js page, as its searchParams prop gives it. */
export type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isPerPage(value: number): value is PerPage {
  return (PER_PAGE_OPTIONS as readonly number[]).includes(value);
}

/** Reads ?page= and ?perPage=. Anything else falls back to page 1 of 10. */
export function parsePageRequest(params: SearchParams): PageRequest {
  const pageText = single(params.page) ?? "";
  const page = /^[1-9]\d{0,5}$/.test(pageText) ? Number(pageText) : 1;
  const perPageValue = Number(single(params.perPage));
  const perPage = isPerPage(perPageValue) ? perPageValue : DEFAULT_PER_PAGE;
  return { page, perPage };
}

/** How many pages `total` rows fill. An empty list still has page 1. */
export function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** The Sr No of the first row on `page`: numbering runs on across pages. */
export function firstSerial(page: number, perPage: number): number {
  return (page - 1) * perPage + 1;
}

export type PageItem = number | "gap";

/**
 * The page buttons to show: every page when there are at most 7, otherwise
 * the first, the last and the current page's neighbours, with gaps between.
 * Always 7 items then, so the buttons don't jump around while paging.
 */
export function pageItems(current: number, count: number): PageItem[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "gap", count];
  if (current >= count - 3) {
    return [1, "gap", count - 4, count - 3, count - 2, count - 1, count];
  }
  return [1, "gap", current - 1, current, current + 1, "gap", count];
}

/** A page's searchParams prop as a query string object. */
export function toSearchParams(params: SearchParams): URLSearchParams {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) query.append(key, item);
    }
  }
  return query;
}

/**
 * The link to `target`, keeping any other query parameter. Defaults are left
 * out, so page 1 of 10 is the bare path.
 */
export function pageHref(
  pathname: string,
  current: URLSearchParams | string,
  target: PageRequest,
): string {
  const query = new URLSearchParams(current);
  if (target.page === 1) query.delete("page");
  else query.set("page", String(target.page));
  if (target.perPage === DEFAULT_PER_PAGE) query.delete("perPage");
  else query.set("perPage", String(target.perPage));
  const search = query.toString();
  return search ? `${pathname}?${search}` : pathname;
}
