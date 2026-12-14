// The working session (BR-G4): the admin's top-bar switcher and the
// teacher's read-only chip, against the TEST database. The demo seed gives it
// "2026" (current) and "2025". Nothing is written to the database: the
// admin's choice is a cookie of this test's own browser context.
import type { Page } from "@playwright/test";
import { ACCOUNTS, expect, signInViaApi, test } from "./support";
import { academicSessionId } from "./test-db";

const switcher = (page: Page) =>
  page.getByRole("button", { name: /^Academic session, / });
const list = (page: Page) =>
  page.getByRole("listbox", { name: "Academic session" });
const option = (page: Page, year: string) =>
  list(page).getByRole("option", { name: new RegExp(`^Session ${year}`) });

test.describe("Session switcher", () => {
  test("an admin switches the working session; the choice survives a reload", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto("/admin/dashboard");
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2026");
    await expect(page.getByText(/· Session 2026$/).first()).toBeVisible();

    // The list, as designed: the current session ticked and tagged.
    await switcher(page).click();
    await expect(list(page)).toBeVisible();
    await expect(list(page)).toContainText("Switch academic session");
    await expect(option(page, "2026")).toHaveAttribute("aria-selected", "true");
    await expect(option(page, "2026")).toContainText("Current");
    await expect(option(page, "2026")).toBeFocused();
    await expect(option(page, "2025")).toHaveAttribute(
      "aria-selected",
      "false",
    );

    // Esc closes it and gives the focus back.
    await page.keyboard.press("Escape");
    await expect(list(page)).toBeHidden();
    await expect(switcher(page)).toBeFocused();

    // Keyboard: open, move down to 2025, choose it.
    await page.keyboard.press("ArrowDown");
    await expect(option(page, "2026")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(option(page, "2025")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(list(page)).toBeHidden();
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2025");
    await expect(page.getByText(/· Session 2025$/).first()).toBeVisible();

    // A reload, and another admin page, keep the choice.
    await page.reload();
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2025");
    await page.goto("/admin/academic/classes");
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2025");

    // Back to 2026 with the mouse.
    await switcher(page).click();
    await option(page, "2026").click();
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2026");
    await page.reload();
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2026");
  });

  test("a click outside closes the list without switching", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto("/admin/dashboard");
    await switcher(page).click();
    await expect(list(page)).toBeVisible();
    await page.getByText("Teaching staff on roll").click();
    await expect(list(page)).toBeHidden();
    await expect(switcher(page)).toHaveAccessibleName("Academic session, 2026");
  });

  test("a teacher sees the current session and can't switch it", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    // An admin's choice of 2025 must not move a teacher, even if the cookie
    // reached the teacher area.
    await page.context().addCookies([
      {
        name: "working_session",
        value: String(await academicSessionId("2025")),
        url: "http://localhost:3100/teacher",
      },
    ]);
    await page.goto("/teacher/dashboard");
    const header = page.getByRole("banner");
    await expect(header.getByText("2026", { exact: true })).toBeVisible();
    await expect(header.getByText("2025", { exact: true })).toHaveCount(0);
    await expect(switcher(page)).toHaveCount(0);
    await expect(page.getByText(/· Session 2026 ·/).first()).toBeVisible();
  });
});
