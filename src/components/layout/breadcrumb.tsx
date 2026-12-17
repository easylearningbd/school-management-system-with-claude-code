import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

export type BreadcrumbItem = { label: string; href?: string };

/**
 * "Home > My Profile": earlier steps link back (or, with no page of their
 * own, are muted text), the last is this page.
 */
export function Breadcrumb({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={`${index}-${item.label}`}>
              <li>
                {item.href && !last ? (
                  <Link
                    href={item.href}
                    className="text-muted-foreground hover:text-link"
                  >
                    {item.label}
                  </Link>
                ) : last ? (
                  <span
                    aria-current="page"
                    className="font-medium text-heading"
                  >
                    {item.label}
                  </span>
                ) : (
                  // A step with no page of its own ("Examination"): muted
                  // like the links, so only this page stands out.
                  <span className="text-muted-foreground">{item.label}</span>
                )}
              </li>
              {last ? null : (
                <li aria-hidden="true" className="text-muted-foreground">
                  <ChevronRight className="size-3.5" strokeWidth={1.75} />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
