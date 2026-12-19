import { CircleCheck } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { EXCELLENCE } from "@/features/website/content";
import { SectionHeading, SiteSection } from "./section";

/** "Excellence In Teaching And Learning": an intro and four feature boxes. */
export function ExcellenceSection() {
  return (
    <SiteSection labelledBy="excellence-title" tone="muted">
      <SectionHeading
        id="excellence-title"
        title={EXCELLENCE.title}
        intro={EXCELLENCE.intro}
      />
      <ul className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-2">
        {EXCELLENCE.items.map((item) => (
          <li
            key={item}
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 shadow-card"
          >
            <span
              aria-hidden="true"
              className="inline-flex size-10 flex-none items-center justify-center rounded-full bg-primary-soft text-link"
            >
              <Icon icon={CircleCheck} />
            </span>
            <span className="font-display text-lg leading-6 font-semibold text-heading">
              {item}
            </span>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
