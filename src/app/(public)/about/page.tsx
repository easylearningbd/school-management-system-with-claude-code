// P-02 About: PRD §4.2 (aboutus page.png). Static content (OQ-30): content.ts.
import type { Metadata } from "next";
import { PageBanner } from "@/components/layout/page-banner";
import { AboutFeatures } from "@/features/website/components/about-features";
import { FeaturedTeachers } from "@/features/website/components/featured-teachers";
import { StatementSection } from "@/features/website/components/statement-section";
import { StudyCards } from "@/features/website/components/study-cards";
import { ABOUT } from "@/features/website/content";
import { SCHOOL_INFO } from "@/lib/school";

export const metadata: Metadata = {
  title: ABOUT.title,
  description: `About ${SCHOOL_INFO.name}: our mission, our teachers and school life.`,
};

export default function AboutPage() {
  return (
    <>
      {/* The design says "About US"; the page is "About Us". */}
      <PageBanner title={ABOUT.title} />
      <StatementSection
        title={ABOUT.statement.title}
        items={[ABOUT.statement.mission]}
        picture={ABOUT.statement.picture}
      />
      <StudyCards />
      <AboutFeatures />
      <FeaturedTeachers />
    </>
  );
}
