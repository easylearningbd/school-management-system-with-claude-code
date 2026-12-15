import type { ReactNode } from "react";
import { Card } from "@/components/shared/card";
import { TwoPanelPage } from "@/components/shared/two-panel-page";
import { cn } from "@/lib/utils";

// Loading state of a two-panel page (loading-skeleton.html): grey bars where
// the title, the form and the rows will be. Screen readers hear "Loading".

export function SkeletonBar({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block animate-pulse rounded bg-input motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/** The page title and breadcrumb, and "Loading" for screen readers. */
export function SkeletonPage({ children }: { children: ReactNode }) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="flex flex-col gap-4 md:gap-6"
    >
      <p className="sr-only">Loading</p>
      <div className="flex flex-col gap-2">
        <SkeletonBar className="h-7 w-40" />
        <SkeletonBar className="h-4 w-28" />
      </div>
      {children}
    </div>
  );
}

/** A table card: its title, the header row and five rows. */
export function TableCardSkeleton() {
  return (
    <Card>
      <div className="border-b border-border px-6 py-5">
        <SkeletonBar className="h-5 w-24" />
      </div>
      <div className="h-11 border-b border-border bg-muted" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="flex items-center gap-6 border-b border-border px-4 py-4 last:border-b-0"
        >
          <SkeletonBar className="h-3 w-8" />
          <SkeletonBar className="h-3 w-1/4" />
          <SkeletonBar className="h-5 w-16 rounded-full" />
          <SkeletonBar className="ml-auto h-8 w-[72px] rounded-lg" />
        </div>
      ))}
    </Card>
  );
}

export function TwoPanelSkeleton() {
  return (
    <SkeletonPage>
      <TwoPanelPage
        aside={
          <Card>
            <div className="border-b border-border px-6 py-5">
              <SkeletonBar className="h-5 w-32" />
            </div>
            <div className="flex flex-col gap-4 p-6">
              {[0, 1].map((field) => (
                <div key={field} className="flex flex-col gap-2">
                  <SkeletonBar className="h-4 w-16" />
                  <SkeletonBar className="h-10 w-full rounded-lg" />
                </div>
              ))}
              <SkeletonBar className="ml-auto h-9 w-24 rounded-lg" />
            </div>
          </Card>
        }
      >
        <TableCardSkeleton />
      </TwoPanelPage>
    </SkeletonPage>
  );
}

/** Loading state of a list page with one table card (Guardian List.png). */
export function ListSkeleton() {
  return (
    <SkeletonPage>
      <TableCardSkeleton />
    </SkeletonPage>
  );
}
