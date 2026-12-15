import Link from "next/link";
import {
  DETAILS_TAB_PARAM,
  DETAILS_TABS,
  type DetailsTab,
} from "@/features/students/students/rules";
import { cn } from "@/lib/utils";

// The details page's tab bar (Student Details Profile.png): links, since
// each tab is its own URL (?tab=) and only the open one is loaded. The
// design's Siblings tab is left out: Student Edit shows the siblings.

type DetailsTabNavProps = {
  /** The details page, e.g. /admin/students/12. */
  path: string;
  current: DetailsTab;
};

export function DetailsTabNav({ path, current }: DetailsTabNavProps) {
  return (
    <nav
      aria-label="Student details"
      className="overflow-x-auto rounded-lg bg-primary-soft p-1"
    >
      <ul className="flex min-w-max gap-1">
        {DETAILS_TABS.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key} className="flex-1">
              <Link
                href={
                  tab.key === "profile"
                    ? path
                    : `${path}?${DETAILS_TAB_PARAM}=${tab.key}`
                }
                // The page keeps its place: only the panel below changes.
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center justify-center rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-card",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
