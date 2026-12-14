import { Card } from "@/components/shared/card";
import { TwoPanelPage } from "@/components/shared/two-panel-page";
import { cn } from "@/lib/utils";

// Loading state of a two-panel page (loading-skeleton.html): grey bars where
// the title, the form and the rows will be. Screen readers hear "Loading".

function Bar({ className }: { className: string }) {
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

export function TwoPanelSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="flex flex-col gap-4 md:gap-6"
    >
      <p className="sr-only">Loading</p>
      <div className="flex flex-col gap-2">
        <Bar className="h-7 w-40" />
        <Bar className="h-4 w-28" />
      </div>
      <TwoPanelPage
        aside={
          <Card>
            <div className="border-b border-border px-6 py-5">
              <Bar className="h-5 w-32" />
            </div>
            <div className="flex flex-col gap-4 p-6">
              {[0, 1].map((field) => (
                <div key={field} className="flex flex-col gap-2">
                  <Bar className="h-4 w-16" />
                  <Bar className="h-10 w-full rounded-lg" />
                </div>
              ))}
              <Bar className="ml-auto h-9 w-24 rounded-lg" />
            </div>
          </Card>
        }
      >
        <Card>
          <div className="border-b border-border px-6 py-5">
            <Bar className="h-5 w-24" />
          </div>
          <div className="h-11 border-b border-border bg-muted" />
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center gap-6 border-b border-border px-4 py-4 last:border-b-0"
            >
              <Bar className="h-3 w-8" />
              <Bar className="h-3 w-1/4" />
              <Bar className="h-5 w-16 rounded-full" />
              <Bar className="ml-auto h-8 w-[72px] rounded-lg" />
            </div>
          ))}
        </Card>
      </TwoPanelPage>
    </div>
  );
}
