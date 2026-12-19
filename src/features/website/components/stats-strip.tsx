import { Icon } from "@/components/ui/icon";
import { STATS } from "@/features/website/content";
import { cn } from "@/lib/utils";
import { SITE_CONTAINER } from "./section";

/** The strip under the slider: fixed numbers with icons (OQ-30). */
export function StatsStrip() {
  return (
    <section
      aria-label="The school in numbers"
      className="bg-primary text-primary-foreground"
    >
      <ul
        className={cn(
          SITE_CONTAINER,
          "grid grid-cols-2 gap-6 py-8 lg:grid-cols-4",
        )}
      >
        {STATS.map((stat) => (
          <li key={stat.label} className="flex items-center gap-3 md:gap-4">
            <span
              aria-hidden="true"
              className="inline-flex size-10 flex-none items-center justify-center rounded-xl bg-white/15 md:size-12"
            >
              <Icon icon={stat.icon} className="md:size-6" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-display text-2xl leading-none font-extrabold md:text-3xl">
                {stat.value}
              </span>
              <span className="mt-1 text-sm font-medium">{stat.label}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
