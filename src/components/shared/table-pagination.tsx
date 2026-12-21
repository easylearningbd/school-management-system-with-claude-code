"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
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
// page and Back, refresh and shared links all work. A list the server sends
// whole and pages in the browser (Promote Students, where ticks and typed
// rolls must survive a page change) gives onChange instead: the same
// controls, as buttons.

const BOX =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-sm tabular-nums";
const CURRENT =
  "border-primary bg-primary font-semibold text-primary-foreground";
const OTHER =
  "border-border bg-card font-medium text-foreground hover:bg-accent";

export type PageChange = { page: number; perPage: PerPage };

type TablePaginationProps = {
  page: number;
  perPage: PerPage;
  pageCount: number;
  /** Paging in the browser: called instead of opening a URL. */
  onChange?: (next: PageChange) => void;
};

export function TablePagination({
  page,
  perPage,
  pageCount,
  onChange,
}: TablePaginationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  /** A page's link, or its button's action in the browser mode. */
  const targetFor = (target: number): PageTarget =>
    onChange
      ? { onClick: () => onChange({ page: target, perPage }) }
      : { href: pageHref(pathname, searchParams, { page: target, perPage }) };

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
            if (onChange) {
              onChange({ page: 1, perPage: next });
              return;
            }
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
        <StepControl
          label="Previous page"
          target={page > 1 ? targetFor(page - 1) : null}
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
            <PageControl
              key={item}
              target={targetFor(item)}
              label={`Page ${item}`}
              current={item === page}
              className={cn(BOX, item === page ? CURRENT : OTHER)}
            >
              {item}
            </PageControl>
          ),
        )}
        <StepControl
          label="Next page"
          target={page < pageCount ? targetFor(page + 1) : null}
          icon={ChevronRight}
        />
      </nav>
    </div>
  );
}

/** Where a control goes: a URL, or (paging in the browser) an action. */
type PageTarget = { href: string } | { onClick: () => void };

function PageControl({
  target,
  label,
  current = false,
  className,
  children,
}: {
  target: PageTarget;
  label: string;
  current?: boolean;
  className: string;
  children: ReactNode;
}) {
  if ("href" in target) {
    return (
      <Link
        href={target.href}
        scroll={false}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        className={className}
      >
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={target.onClick}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      className={cn(className, "cursor-pointer")}
    >
      {children}
    </button>
  );
}

function StepControl({
  label,
  target,
  icon,
}: {
  label: string;
  /** null at either end of the list. */
  target: PageTarget | null;
  icon: typeof ChevronLeft;
}) {
  const box = cn(BOX, "border-border bg-card px-0 text-foreground");
  if (!target) {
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
    <PageControl
      target={target}
      label={label}
      className={cn(box, "hover:bg-accent")}
    >
      <Icon icon={icon} size={16} />
    </PageControl>
  );
}
