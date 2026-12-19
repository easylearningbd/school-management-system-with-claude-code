import { PictureSlot } from "@/components/shared/picture-slot";
import { FEATURED_TEACHERS } from "@/features/website/content";
import { SectionHeading, SiteSection } from "./section";

/**
 * "Our Featured Teachers" (aboutus page.png shows only loading bars, so the
 * card is about.html's): photo, name and subject. Placeholders until real
 * teachers are chosen; 4 per row on desktop, 2 on tablets, 1 on phones.
 */
export function FeaturedTeachers() {
  return (
    <SiteSection labelledBy="teachers-title" tone="muted">
      <SectionHeading id="teachers-title" title={FEATURED_TEACHERS.title} />
      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURED_TEACHERS.teachers.map((teacher, index) => (
          <li key={`${index}-${teacher.subject}`}>
            <article className="h-full overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <PictureSlot
                picture={teacher.picture}
                className="aspect-4/3 rounded-none border-0 border-b"
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              />
              <div className="flex flex-col gap-1 p-4">
                <h3 className="text-base leading-6 font-semibold">
                  {teacher.name}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {teacher.subject}
                </p>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
