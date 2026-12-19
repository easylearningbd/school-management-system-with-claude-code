import { Clock } from "lucide-react";
import { PictureSlot } from "@/components/shared/picture-slot";
import { Icon } from "@/components/ui/icon";
import { EVENTS } from "@/features/website/content";
import { dateBadge } from "@/features/website/rules";
import { formatShortClockTime } from "@/lib/format";
import { SectionHeading, SiteSection } from "./section";

/** "What's Coming Up?": a photo and four events with date badges (static, OQ-30). */
export function EventsSection() {
  return (
    <SiteSection labelledBy="events-title">
      <SectionHeading
        id="events-title"
        title={EVENTS.title}
        intro={EVENTS.intro}
      />
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <PictureSlot
          picture={EVENTS.picture}
          className="aspect-4/3 md:aspect-video lg:aspect-auto lg:h-full"
        />
        <ol className="flex flex-col gap-4">
          {EVENTS.items.map((event) => {
            const badge = dateBadge(event.date);
            return (
              <li
                key={`${event.date} ${event.title}`}
                className="flex overflow-hidden rounded-xl border border-border bg-card shadow-card"
              >
                <time
                  dateTime={event.date}
                  className="flex w-20 flex-none flex-col items-center justify-center bg-primary py-4 text-primary-foreground"
                >
                  <span className="font-display text-3xl leading-none font-extrabold">
                    {badge.day}
                  </span>
                  <span className="mt-1 text-xs font-medium">
                    {badge.month} {badge.year}
                  </span>
                </time>
                <div className="flex min-w-0 flex-col justify-center gap-1 p-4">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Icon icon={Clock} size={16} />
                    <span>
                      <time dateTime={event.start}>
                        {formatShortClockTime(event.start)}
                      </time>
                      {" – "}
                      <time dateTime={event.end}>
                        {formatShortClockTime(event.end)}
                      </time>
                    </span>
                  </p>
                  <h3 className="text-base leading-6 font-semibold">
                    {event.title}
                  </h3>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </SiteSection>
  );
}
