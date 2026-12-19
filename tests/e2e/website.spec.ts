// P-01 Home and P-02 About (PRD §4.2): the public layout, the hero slider,
// the Explore tabs, the gallery filter, the phone menu, the active link and
// the page widths (P-03 Online Admission's too; its form is tested in
// online-admission.spec.ts). No sign-in needed, and nothing is written.
import type { Locator, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  showPage,
  signInViaApi,
  test,
} from "./support";

const WIDTHS = [1280, 768, 375] as const;
const PAGES = [
  { path: "/", title: "Sunrise School" },
  { path: "/about", title: "About Us · Sunrise School" },
  { path: "/online-admission", title: "Online Admission · Sunrise School" },
] as const;

const carousel = (page: Page) =>
  page.getByRole("region", { name: "Highlights" });

/**
 * Opens the home page and waits for the slider to start playing, which also
 * means the page is hydrated (the server renders it paused).
 */
async function openHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(carousel(page).locator("[aria-live]")).toHaveAttribute(
    "aria-live",
    "off",
  );
}

/** Slide `n` of 3 is the one showing. */
async function expectSlide(page: Page, n: number): Promise<void> {
  await expect(
    page.locator('[aria-roledescription="slide"][aria-hidden="false"]'),
  ).toHaveAttribute("aria-label", `${n} of 3`);
}

async function expectNoSideScroll(page: Page): Promise<void> {
  const [scrollWidth, clientWidth] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(scrollWidth, "page width").toBeLessThanOrEqual(clientWidth);
}

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" });

test.describe("layout", () => {
  for (const { path, title } of PAGES) {
    for (const width of WIDTHS) {
      test(`${path} at ${width} px: title, no sideways scrolling`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await expect(page).toHaveTitle(title);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expectNoSideScroll(page);
        await expect(
          page.getByText(/© \d{4} Sunrise School\. All Rights Reserved\./),
        ).toBeVisible();
      });
    }
  }

  test("the active link follows the page; links without a page are unavailable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openHome(page);
    const nav = mainNav(page);
    await expect(
      nav.getByRole("link", { name: "Home", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      nav.getByRole("link", { name: "About", exact: true }),
    ).not.toHaveAttribute("aria-current", "page");
    for (const name of ["News", "Events", "Notices", "Contact Us"]) {
      const link = nav.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("aria-disabled", "true");
      await expect(link).not.toHaveAttribute("href");
    }
    await expect(page.locator('a[href="#"]')).toHaveCount(0);

    await nav.getByRole("link", { name: "About", exact: true }).click();
    await expectPath(page, "/about");
    await expect(
      nav.getByRole("link", { name: "About", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Home/About Us");
  });

  test("on a phone the top bar keeps only the social links and Login", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/about");
    await expect(page.locator('a[href^="tel:"]')).toBeHidden();
    await expect(page.locator('a[href^="mailto:"]')).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Switch theme" }),
    ).toBeHidden();
    await expect(
      page.getByRole("link", { name: "Login", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Social media" }).first(),
    ).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator('a[href^="tel:"]')).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
  });

  test("the phone menu opens, closes on a link and on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openHome(page);
    const openButton = page.getByRole("button", { name: "Open menu" });
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(mainNav(page)).toHaveCount(0);

    await openButton.click();
    await expect(menu).toBeVisible();
    await expect(openButton).toHaveAttribute("aria-expanded", "true");
    await expect(
      menu.getByRole("link", { name: "Home", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await menu.getByRole("link", { name: "About", exact: true }).click();
    await expectPath(page, "/about");
    await expect(menu).toBeHidden();

    await openButton.click();
    await expect(
      menu.getByRole("link", { name: "About", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
  });

  test("Login, Online Admission and the footer's Our Missions go to their pages", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Login", exact: true }),
    ).toHaveAttribute("href", "/login");
    await expect(
      page.getByRole("link", { name: "Online Admission" }),
    ).toHaveAttribute("href", "/online-admission");
    await expect(
      page.getByRole("link", { name: "Our Missions" }),
    ).toHaveAttribute("href", "/about");
    await expect(
      page.getByRole("link", { name: "Privacy Policy" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  test("back to top shows after scrolling and goes to the top", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/about");
    const button = page.getByRole("button", { name: "Back to top" });
    await expect(button).toBeHidden();
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(button).toBeVisible();
    await button.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(button).toBeHidden();
  });

  test("the admin's View website opens / in a new tab", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, "/admin/dashboard");
    const link = page.getByRole("link", { name: /View website/ });
    await expect(link).toHaveAttribute("href", "/");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  });
});

test.describe("home", () => {
  test("the sections come in the design's order", async ({ page }) => {
    await page.goto("/");
    const headings = await page
      .getByRole("heading", { level: 2 })
      .allTextContents();
    const sections = [
      "Statement Of Sunrise School",
      "Study at Sunrise School",
      "Explore Sunrise School",
      "Excellence In Teaching And Learning",
      "What's Coming Up?",
      "Latest From Our Blog",
      "Our Gallery",
    ];
    expect(headings.filter((text) => sections.includes(text))).toEqual(
      sections,
    );
    for (const stat of ["20+", "1200+", "85+", "1500+"]) {
      await expect(page.getByText(stat, { exact: true })).toBeVisible();
    }
    await expect(
      page
        .getByRole("region", { name: "What's Coming Up?" })
        .getByRole("listitem"),
    ).toHaveCount(4);
    await expect(
      page
        .getByRole("region", { name: "Latest From Our Blog" })
        .getByRole("article"),
    ).toHaveCount(4);
    await expect(
      page.getByRole("link", { name: "Learn More" }),
    ).toHaveAttribute("href", "/about");
  });

  test("the slider plays every 6 s and pauses on hover and focus", async ({
    page,
  }) => {
    await page.clock.install();
    await openHome(page);
    const slider = carousel(page);
    await expectSlide(page, 1);
    await page.clock.runFor(6_000);
    await expectSlide(page, 2);

    await slider.hover();
    await expect(slider.locator("[aria-live]")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    await page.clock.runFor(12_000);
    await expectSlide(page, 2);

    // The top bar, outside the slider.
    await page.mouse.move(5, 5);
    await page.clock.runFor(6_000);
    await expectSlide(page, 3);

    await slider.getByRole("button", { name: "Show slide 1" }).focus();
    await page.clock.runFor(12_000);
    await expectSlide(page, 3);
  });

  test("with reduced motion the slider stays put", async ({ page }) => {
    await page.clock.install();
    await openHome(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(carousel(page).locator("[aria-live]")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    await page.clock.runFor(18_000);
    await expectSlide(page, 1);
  });

  test("the dots and the arrow, Home and End keys move the slider", async ({
    page,
  }) => {
    await openHome(page);
    const slider = carousel(page);
    const third = slider.getByRole("button", { name: "Show slide 3" });
    await third.click();
    await expectSlide(page, 3);
    await expect(third).toHaveAttribute("aria-current", "true");
    // Only the slide showing can be reached.
    await expect(slider.getByRole("link", { name: "Read More" })).toHaveCount(
      1,
    );

    await slider.focus();
    await slider.press("ArrowRight");
    await expectSlide(page, 1);
    await slider.press("ArrowLeft");
    await expectSlide(page, 3);
    await slider.press("Home");
    await expectSlide(page, 1);
    await slider.press("End");
    await expectSlide(page, 3);
    await slider.press("ArrowLeft");
    await expectSlide(page, 2);
    await expect(
      slider.getByRole("link", { name: "Read More" }),
    ).toHaveAttribute("href", "/about");
  });

  test("the Explore tabs switch the text, with the arrow keys too", async ({
    page,
  }) => {
    await openHome(page);
    const tablist = page.getByRole("tablist", {
      name: "Explore Sunrise School",
    });
    const tab = (name: string): Locator => tablist.getByRole("tab", { name });
    const panel = page.getByRole("tabpanel");
    await expect(tab("Campus Life")).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("heading")).toHaveText("Campus Life");

    await tab("Academic").click();
    await expect(tab("Academic")).toHaveAttribute("aria-selected", "true");
    await expect(tab("Campus Life")).toHaveAttribute("aria-selected", "false");
    await expect(panel.getByRole("heading")).toHaveText("Academic");

    await tab("Academic").press("ArrowRight");
    await expect(tab("Athletics")).toBeFocused();
    await expect(panel.getByRole("heading")).toHaveText("Athletics");
    await tab("Athletics").press("End");
    await expect(tab("School")).toBeFocused();
    await tab("School").press("ArrowRight");
    await expect(tab("Campus Life")).toBeFocused();
    await expect(panel.getByRole("heading")).toHaveText("Campus Life");
    await tab("Campus Life").press("ArrowLeft");
    await expect(tab("School")).toHaveAttribute("aria-selected", "true");
  });

  test("the gallery buttons filter the pictures", async ({ page }) => {
    await openHome(page);
    const gallery = page.getByRole("region", { name: "Our Gallery" });
    const filters = gallery.getByRole("group", { name: "Filter pictures" });
    const pictures = gallery.getByRole("listitem");
    await expect(filters.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(pictures).toHaveCount(12);

    await filters.getByRole("button", { name: "Awards" }).click();
    await expect(
      filters.getByRole("button", { name: "Awards" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(filters.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(pictures).toHaveCount(3);
    await expect(gallery.getByText("Showing 3 pictures")).toBeAttached();
    for (const category of await pictures
      .locator("figcaption span:last-child")
      .allTextContents()) {
      expect(category).toBe("Awards");
    }

    await filters.getByRole("button", { name: "All" }).click();
    await expect(pictures).toHaveCount(12);
  });
});

test.describe("about", () => {
  test("banner, mission, study cards, feature rows and 8 teachers", async ({
    page,
  }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "About Us",
    );
    const statement = page.getByRole("region", {
      name: "Statement Of Sunrise School",
    });
    await expect(
      statement.getByRole("heading", { name: "Mission Statement" }),
    ).toBeVisible();
    await expect(
      statement.getByRole("heading", { name: "Vision Statement" }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("region", { name: "Study at Sunrise School" })
        .getByRole("listitem"),
    ).toHaveCount(3);
    for (const name of [
      "Special Campus Tour",
      "Graduation",
      "Powerful Alumni",
    ]) {
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
    }
    const teachers = page
      .getByRole("region", { name: "Our Featured Teachers" })
      .getByRole("article");
    await expect(teachers).toHaveCount(8);
  });

  test("the teachers sit 4, 2 and 1 to a row", async ({ page }) => {
    const rows = { 1280: 4, 768: 2, 375: 1 } as const;
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/about");
      const tops = await page
        .getByRole("region", { name: "Our Featured Teachers" })
        .getByRole("article")
        .evaluateAll((cards) =>
          cards.map((card) => Math.round(card.getBoundingClientRect().top)),
        );
      const firstRow = tops.filter((top) => top === tops[0]).length;
      expect(firstRow, `${width} px`).toBe(rows[width]);
    }
  });
});
