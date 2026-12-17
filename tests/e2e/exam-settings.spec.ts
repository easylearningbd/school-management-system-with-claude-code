// A-25 Examination Settings (PRD §4; Examination Settings 2.png) as the
// admin, against the TEST database. The pass mark is noted first and put
// back through the UI at the end, even if a test fails. The database is
// only read (test-db.ts). No other spec changes the pass mark.
import type { Browser, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  fieldError,
  HOME,
  showPage,
  signInViaApi,
  test,
} from "./support";
import { settingValue } from "./test-db";

const PATH = "/admin/examination/settings";
const KEY = "exam_pass_mark";
const SAVED = "Examination settings updated successfully";
const RANGE = "Pass mark must be a number from 0 to 100";
const REQUIRED = "Pass mark is required";

const passMark = (page: Page) => page.locator("#passMark");
const updateButton = (page: Page) =>
  page.getByRole("button", { name: "Update", exact: true });
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();

async function signIn(page: Page): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await showPage(page, PATH);
}

async function savedPassMark(): Promise<string> {
  const value = await settingValue(KEY);
  if (value === null) throw new Error(`no ${KEY} row`);
  return value;
}

/** Types a pass mark and saves it; waits for the toast. */
async function savePassMark(page: Page, value: string): Promise<void> {
  await passMark(page).fill(value);
  await updateButton(page).click();
  await expect(toast(page, SAVED)).toBeVisible();
}

test.describe("Examination Settings page", () => {
  test.describe.configure({ mode: "serial" });
  // The pass mark as it was, to put back exactly.
  let original: string;

  test.beforeAll(async () => {
    original = await savedPassMark();
  });

  test.afterAll(async ({ browser }) => {
    await restore(browser, original);
  });

  test("matches the design: the saved pass mark, Update, the sidebar", async ({
    page,
  }) => {
    await signIn(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Examination Settings" }),
    ).toBeVisible();

    // Home > Examination > Examination Settings: Examination has no page.
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Home" }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(breadcrumb.getByRole("link")).toHaveCount(1);
    await expect(
      breadcrumb.getByText("Examination", { exact: true }),
    ).not.toHaveAttribute("aria-current");
    await expect(
      breadcrumb.getByText("Examination Settings", { exact: true }),
    ).toHaveAttribute("aria-current", "page");

    const form = page.getByRole("form", { name: "Examination Settings" });
    await expect(
      page.getByRole("heading", { level: 2, name: "Examination Settings" }),
    ).toBeVisible();
    await expect(
      // The accessible name: the label without its aria-hidden star.
      form.getByRole("textbox", {
        name: "Average Pass Marks Percentage",
        exact: true,
      }),
    ).toHaveValue(String(Number(original)));
    await expect(passMark(page)).toHaveAttribute("aria-required", "true");
    await expect(form.getByRole("button")).toHaveText(["Update"]);
    // No list and no delete.
    await expect(page.getByRole("table")).toHaveCount(0);

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("button", { name: "Examination", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav.getByRole("link", { name: "Settings", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("refuses 101, abc, 33.333 and an empty field, and saves nothing", async ({
    page,
  }) => {
    await signIn(page);
    for (const [typed, message] of [
      ["101", RANGE],
      ["100.01", RANGE],
      ["abc", RANGE],
      ["33.333", RANGE],
      ["-1", RANGE],
      ["", REQUIRED],
    ] as const) {
      await passMark(page).fill(typed);
      await updateButton(page).click();
      await expect(fieldError(page, "passMark")).toHaveText(message);
      await expect(passMark(page)).toHaveAttribute("aria-invalid", "true");
      await expect(passMark(page)).toBeFocused();
    }
    await expect(toast(page, SAVED)).toHaveCount(0);
    expect(await savedPassMark()).toBe(original);

    await page.reload();
    await expect(passMark(page)).toHaveValue(String(Number(original)));
  });

  test("saves 40 with a toast; it survives a refresh; the original comes back", async ({
    page,
  }) => {
    await signIn(page);
    // Typed with zeros, saved and shown without them.
    await savePassMark(page, "40.00");
    await expect(passMark(page)).toHaveValue("40");
    await expect(fieldError(page, "passMark")).toHaveCount(0);
    expect(await savedPassMark()).toBe("40");

    await page.reload();
    await expect(passMark(page)).toHaveValue("40");

    await savePassMark(page, "33.5");
    expect(await savedPassMark()).toBe("33.5");
    await page.reload();
    await expect(passMark(page)).toHaveValue("33.5");

    await savePassMark(page, original);
    expect(await savedPassMark()).toBe(original);
    await page.reload();
    await expect(passMark(page)).toHaveValue(String(Number(original)));
  });
});

/** Puts the pass mark back as it was, through the UI, if a test left it changed. */
async function restore(browser: Browser, original: string): Promise<void> {
  if ((await settingValue(KEY)) === original) return;
  const page = await browser.newPage();
  try {
    await signIn(page);
    await savePassMark(page, original);
    expect(await savedPassMark()).toBe(original);
  } finally {
    await page.close();
  }
}
