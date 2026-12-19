import { PictureSlot } from "@/components/shared/picture-slot";
import { Icon } from "@/components/ui/icon";
import { ABOUT } from "@/features/website/content";
import { cn } from "@/lib/utils";
import { SITE_CONTAINER } from "./section";

/**
 * About's feature rows (aboutus page.png): icon, title and text beside a
 * photo, the photo's side alternating; stacked on phones.
 */
export function AboutFeatures() {
  return (
    <section aria-label="Life at the school" className="bg-card py-16 md:py-22">
      <ul className={cn(SITE_CONTAINER, "flex flex-col gap-12 md:gap-16")}>
        {ABOUT.features.map((feature, index) => (
          <li
            key={feature.title}
            className={cn(
              "grid items-center gap-6 md:gap-12",
              index % 2 === 0
                ? "md:grid-cols-[2fr_3fr]"
                : "md:grid-cols-[3fr_2fr]",
            )}
          >
            <PictureSlot
              picture={feature.picture}
              className={cn("aspect-4/3", index % 2 === 1 && "md:order-2")}
            />
            <div
              className={cn(
                "flex flex-col gap-3",
                index % 2 === 1 && "md:order-1",
              )}
            >
              <span
                aria-hidden="true"
                className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-soft text-link"
              >
                <Icon icon={feature.icon} className="size-6" />
              </span>
              <h2 className="text-2xl leading-8 font-bold md:text-3xl md:leading-9">
                {feature.title}
              </h2>
              <p className="text-foreground">{feature.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
