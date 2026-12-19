import { Icon } from "@/components/ui/icon";
import { STUDY } from "@/features/website/content";
import { SectionHeading, SiteSection } from "./section";

/** "Study at <school>": an intro and three cards on a dark photo band (Home and About). */
export function StudyCards() {
  return (
    <SiteSection labelledBy="study-title" tone="dark" picture={STUDY.picture}>
      <SectionHeading
        id="study-title"
        title={STUDY.title}
        intro={STUDY.intro}
        onDark
      />
      <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {STUDY.cards.map((card) => (
          <li
            key={card.title}
            className="rounded-xl border border-border bg-card p-6 shadow-card"
          >
            <span
              aria-hidden="true"
              className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-soft text-link"
            >
              <Icon icon={card.icon} className="size-6" />
            </span>
            <h3 className="mt-5 text-lg font-semibold">{card.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{card.text}</p>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
