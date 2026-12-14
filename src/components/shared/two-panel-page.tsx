import type { ReactNode } from "react";

// Two-panel setup pages (PRD §4.1; Class.png, fees-groups.html): the Add
// form on the left, the list on the right. Below 1024px they stack, form
// first (PRD §8.3).
type TwoPanelPageProps = {
  /** The Add / Edit form card. */
  aside: ReactNode;
  /** The list card. */
  children: ReactNode;
};

export function TwoPanelPage({ aside, children }: TwoPanelPageProps) {
  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(260px,1fr)_minmax(0,3fr)]">
      <div className="min-w-0">{aside}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
