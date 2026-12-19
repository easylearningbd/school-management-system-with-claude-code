import { Diamond } from "lucide-react";
import { PictureSlot, type Picture } from "@/components/shared/picture-slot";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { WEBSITE_PATH } from "@/features/website/entities";
import { SiteSection } from "./section";

type StatementItem = { title: string; text: string };

type StatementSectionProps = {
  title: string;
  items: readonly StatementItem[];
  picture: Picture;
  /** Home's "Learn More" to the About page. */
  learnMore?: boolean;
};

/**
 * "Statement Of <school>": a card with the statements beside a photo. Home
 * shows the mission and the vision; About the mission only (PRD §10.3).
 */
export function StatementSection({
  title,
  items,
  picture,
  learnMore = false,
}: StatementSectionProps) {
  return (
    <SiteSection labelledBy="statement-title">
      <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="rounded-xl border border-border bg-card p-6 shadow-card sm:p-8">
          <h2 id="statement-title" className="text-2xl leading-8 font-bold">
            {title}
          </h2>
          <div className="mt-6 flex flex-col gap-5">
            {items.map((item) => (
              <div key={item.title}>
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <Icon
                    icon={Diamond}
                    size={16}
                    className="fill-primary/20 text-primary"
                  />
                  {item.title}
                </h3>
                <p className="mt-1.5 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
          {learnMore ? (
            <ButtonLink href={WEBSITE_PATH.about} size="lg" className="mt-6">
              Learn More
            </ButtonLink>
          ) : null}
        </div>
        <PictureSlot
          picture={picture}
          className="aspect-4/3 md:aspect-video lg:aspect-4/3"
        />
      </div>
    </SiteSection>
  );
}
