// Public website (PRD §4.2): the navbar's active link, the slider's and the
// tabs' keys, the gallery filter, the event date badge, and the content the
// pages promise (OQ-30: static content in content.ts).
import { describe, expect, it } from "vitest";
import {
  ABOUT,
  BLOG,
  EVENTS,
  EXCELLENCE,
  EXPLORE,
  FEATURED_TEACHERS,
  GALLERY,
  GALLERY_CATEGORIES,
  HERO_SLIDES,
  SOCIAL_LINKS,
  STATS,
  STATEMENT,
  STUDY,
  type Picture,
} from "@/features/website/content";
import {
  FOOTER_MENUS,
  FOOTER_PAGES,
  MAIN_NAV,
  WEBSITE_PATH,
} from "@/features/website/entities";
import {
  GALLERY_ALL,
  dateBadge,
  filterGallery,
  indexForKey,
  isActiveLink,
  wrapIndex,
} from "@/features/website/rules";
import { SCHOOL_INFO } from "@/lib/school";

describe("isActiveLink", () => {
  it("marks Home on / only", () => {
    expect(isActiveLink("/", "/")).toBe(true);
    expect(isActiveLink("/about", "/")).toBe(false);
  });

  it("marks a page and the pages below it", () => {
    expect(isActiveLink("/about", "/about")).toBe(true);
    expect(isActiveLink("/about/team", "/about")).toBe(true);
    expect(isActiveLink("/aboutus", "/about")).toBe(false);
    expect(isActiveLink("/", "/about")).toBe(false);
  });
});

describe("wrapIndex and indexForKey", () => {
  it("steps around the ring both ways", () => {
    expect(wrapIndex(2, 1, 3)).toBe(0);
    expect(wrapIndex(0, -1, 3)).toBe(2);
    expect(wrapIndex(1, 1, 3)).toBe(2);
    expect(wrapIndex(0, 1, 0)).toBe(0);
  });

  it("moves with the arrows, Home and End; other keys move nothing", () => {
    expect(indexForKey("ArrowRight", 2, 3)).toBe(0);
    expect(indexForKey("ArrowLeft", 0, 3)).toBe(2);
    expect(indexForKey("Home", 2, 4)).toBe(0);
    expect(indexForKey("End", 0, 4)).toBe(3);
    expect(indexForKey("Enter", 1, 4)).toBeNull();
    expect(indexForKey("ArrowDown", 1, 4)).toBeNull();
  });
});

describe("filterGallery", () => {
  it("All shows every picture, a category only its own", () => {
    expect(filterGallery(GALLERY.items, GALLERY_ALL)).toHaveLength(12);
    for (const category of GALLERY_CATEGORIES) {
      const shown = filterGallery(GALLERY.items, category);
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.every((item) => item.category === category)).toBe(true);
    }
  });
});

describe("dateBadge", () => {
  it("splits a date into the badge's day, month and year", () => {
    expect(dateBadge("2026-12-10")).toEqual({
      day: "10",
      month: "Dec",
      year: "2026",
    });
    expect(dateBadge("2027-01-05")).toEqual({
      day: "05",
      month: "Jan",
      year: "2027",
    });
  });
});

describe("links (OQ-30: undesigned pages are unavailable, never #)", () => {
  it("the navbar lists the design's links; only Home and About have pages", () => {
    expect(MAIN_NAV.map((link) => link.label)).toEqual([
      "Home",
      "About",
      "News",
      "Events",
      "Notices",
      "Contact Us",
    ]);
    expect(
      MAIN_NAV.filter((link) => link.href).map((link) => link.href),
    ).toEqual([WEBSITE_PATH.home, WEBSITE_PATH.about]);
  });

  it("the footer's columns follow the design; Our Missions opens About", () => {
    expect(FOOTER_MENUS.map((link) => link.label)).toEqual([
      "Home",
      "About",
      "News",
      "Events",
    ]);
    expect(FOOTER_PAGES).toEqual([
      { label: "Privacy Policy" },
      { label: "Support Policy" },
      { label: "Terms & Conditions" },
      { label: "Our Missions", href: WEBSITE_PATH.about },
    ]);
  });

  it("no link anywhere is '#'", () => {
    const hrefs = [
      ...MAIN_NAV,
      ...FOOTER_MENUS,
      ...FOOTER_PAGES,
      ...SOCIAL_LINKS,
    ]
      .map((link) => link.href)
      .filter((href) => href !== undefined);
    expect(hrefs.every((href) => href !== "#" && href.length > 0)).toBe(true);
  });
});

describe("content (homepage.png, aboutus page.png)", () => {
  it("names the school from SCHOOL_INFO, never the template's name", () => {
    expect(STATEMENT.title).toBe(`Statement Of ${SCHOOL_INFO.name}`);
    expect(STUDY.title).toBe(`Study at ${SCHOOL_INFO.name}`);
    expect(EXPLORE.title).toBe(`Explore ${SCHOOL_INFO.name}`);
    expect(
      JSON.stringify({ STATEMENT, STUDY, EXPLORE, ABOUT, BLOG }),
    ).not.toMatch(/Radar|NESTSCHOOL/i);
  });

  it("has the sections' counts as designed", () => {
    expect(HERO_SLIDES).toHaveLength(3);
    expect(STATS.map((stat) => `${stat.value} ${stat.label}`)).toEqual([
      "20+ Curriculum",
      "1200+ Students",
      "85+ Expert Teachers",
      "1500+ Users",
    ]);
    expect(STUDY.cards.map((card) => card.title)).toEqual([
      "Qualified Teachers",
      "Modern Facilities",
      "Holistic Development",
    ]);
    expect(EXPLORE.tabs.map((tab) => tab.label)).toEqual([
      "Campus Life",
      "Academic",
      "Athletics",
      "School",
    ]);
    expect(EXCELLENCE.items).toHaveLength(4);
    expect(EVENTS.items).toHaveLength(4);
    expect(BLOG.posts).toHaveLength(4);
    expect(GALLERY.items).toHaveLength(12);
    expect(ABOUT.features.map((feature) => feature.title)).toEqual([
      "Special Campus Tour",
      "Graduation",
      "Powerful Alumni",
    ]);
    expect(FEATURED_TEACHERS.teachers).toHaveLength(8);
  });

  it("the About statement shows the mission text (PRD §10.3)", () => {
    expect(ABOUT.statement.mission.title).toBe("Mission Statement");
    expect(ABOUT.statement.mission.text).toBe(STATEMENT.mission.text);
    expect(ABOUT.statement.mission.text).not.toBe(STATEMENT.vision.text);
  });

  it("featured teachers are placeholders, not invented people", () => {
    expect(
      FEATURED_TEACHERS.teachers.every(
        (teacher) => teacher.name === "Teacher Name",
      ),
    ).toBe(true);
  });

  it("events and posts carry real dates and clock times", () => {
    for (const event of EVENTS.items) {
      expect(event.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(event.start < event.end).toBe(true);
    }
    for (const post of BLOG.posts)
      expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("pictures are placeholders or files under public/website/", () => {
    const pictures: Picture[] = [
      ...HERO_SLIDES.map((slide) => slide.picture),
      STATEMENT.picture,
      STUDY.picture,
      EXPLORE.picture,
      EVENTS.picture,
      ...BLOG.posts.map((post) => post.picture),
      ...GALLERY.items,
      ...ABOUT.features.map((feature) => feature.picture),
      ...FEATURED_TEACHERS.teachers.map((teacher) => teacher.picture),
    ];
    for (const picture of pictures) {
      expect(picture.caption.length).toBeGreaterThan(0);
      if (picture.src) expect(picture.src).toMatch(/^\/website\//);
    }
  });
});
