"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import {
  PER_PAGE_OPTIONS,
  pageHref,
  pageItems,
  parsePageRequest,
  type PerPage,
} from "@/lib/pagination";
import { cn } from "@/lib/utils";

// "Show [10] Per Page" and the page buttons under a table (Class.png).
// Everything is a link with ?page= and ?perPage=, so the server renders the
// page and Back, refresh and shared links all work.

const BOX =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-sm tabular-nums";

type TablePaginationProps = {
  page: number;
  perPage: PerPage;
  pageCount: number;
};

export function TablePagination({
  page,
  perPage,
  pageCount,
}: TablePaginationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const hrefFor = (target: number) =>
    pageHref(pathname, searchParams, { page: target, perPage });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span aria-hidden="true">Show</span>
        <Select
          aria-label="Rows per page"
          boxClassName="w-[76px]"
          value={perPage}
          onChange={(event) => {
            const { perPage: next } = parsePageRequest({
              perPage: event.target.value,
            });
            router.push(
              pageHref(pathname, searchParams, { page: 1, perPage: next }),
              { scroll: false },
            );
          }}
        >
          {PER_PAGE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <span aria-hidden="true">Per Page</span>
      </div>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        <StepLink
          label="Previous page"
          href={page > 1 ? hrefFor(page - 1) : null}
          icon={ChevronLeft}
        />
        {pageItems(page, pageCount).map((item, index) =>
          item === "gap" ? (
            <span
              key={`gap-${index}`}
              aria-hidden="true"
              className="px-1 text-sm text-muted-foreground"
            >
              …
            </span>
          ) : (
            <Link
              key={item}
              href={hrefFor(item)}
              scroll={false}
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
              className={cn(
                BOX,
                item === page
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-border bg-card font-medium text-foreground hover:bg-accent",
              )}
            >
              {item}
            </Link>
          ),
        )}
        <StepLink
          label="Next page"
          href={page < pageCount ? hrefFor(page + 1) : null}
          icon={ChevronRight}
        />
      </nav>
    </div>
  );
}

function StepLink({
  label,
  href,
  icon,
}: {
  label: string;
  /** null at either end of the list. */
  href: string | null;
  icon: typeof ChevronLeft;
}) {
  const box = cn(BOX, "border-border bg-card px-0 text-foreground");
  if (!href) {
    return (
      <span
        role="link"
        aria-label={label}
        aria-disabled="true"
        className={cn(box, "opacity-50")}
      >
        <Icon icon={icon} size={16} />
      </span>
    );
  }
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      className={cn(box, "hover:bg-accent")}
    >
      <Icon icon={icon} size={16} />
    </Link>
  );
}
