// P-01 Home: PRD §4.2 (homepage.png). Static content (OQ-30): content.ts.
import type { Metadata } from "next";
import { BlogSection } from "@/features/website/components/blog-section";
import { EventsSection } from "@/features/website/components/events-section";
import { ExcellenceSection } from "@/features/website/components/excellence-section";
import { ExploreSection } from "@/features/website/components/explore-section";
import { GallerySection } from "@/features/website/components/gallery-section";
import { HeroSlider } from "@/features/website/components/hero-slider";
import { StatementSection } from "@/features/website/components/statement-section";
import { StatsStrip } from "@/features/website/components/stats-strip";
import { StudyCards } from "@/features/website/components/study-cards";
import {
  EXPLORE,
  GALLERY,
  GALLERY_CATEGORIES,
  HERO_SLIDES,
  SITE_DESCRIPTION,
  STATEMENT,
} from "@/features/website/content";
import { SCHOOL_INFO } from "@/lib/school";

export const metadata: Metadata = {
  title: { absolute: SCHOOL_INFO.name },
  description: SITE_DESCRIPTION,
};

export default function HomePage() {
  return (
    <>
      {/* The slides' headings are h2s; the page's h1 names the school. */}
      <h1 className="sr-only">{SCHOOL_INFO.name}</h1>
      <HeroSlider slides={HERO_SLIDES} />
      <StatsStrip />
      <StatementSection
        title={STATEMENT.title}
        items={[STATEMENT.mission, STATEMENT.vision]}
        picture={STATEMENT.picture}
        learnMore
      />
      <StudyCards />
      <ExploreSection
        title={EXPLORE.title}
        quote={EXPLORE.quote}
        picture={EXPLORE.picture}
        tabs={EXPLORE.tabs}
      />
      <ExcellenceSection />
      <EventsSection />
      <BlogSection />
      <GallerySection
        title={GALLERY.title}
        intro={GALLERY.intro}
        categories={GALLERY_CATEGORIES}
        items={GALLERY.items}
      />
    </>
  );
}
