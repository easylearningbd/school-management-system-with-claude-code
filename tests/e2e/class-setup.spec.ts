// A-05 Class Setup list and A-06 Class Setup add / edit (PRD §4.3), run as
// the admin against the TEST database. Its classes and sections are named
// "ZZ Test CS<run id> …" (not "ZZ Test <run id> …", which the Class and
// Section checklists clean up); it never edits or deletes anything else, and
// it deletes its own records through the UI at the end: setups first, then
// classes and sections. The database is only read (test-db.ts).
// It runs after the Class and Section pages' checklist (playwright.config.ts),
// which counts their rows.
import { createHash } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  fieldError,
  HOME,
  LOGIN_PAGE,
  showPage,
  signInViaApi,
  test,
  type Role,
} from "./support";
import {
  classSetupCount,
  classSetupLinkCount,
  classSetupOf,
  recordsNamed,
} from "./test-db";

const LIST = "/admin/academic/class-setup";
const NEW = `${LIST}/new`;
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";

const prefix = `ZZ Test CS${process.env.E2E_RUN_ID}`;
const name = (suffix: string) => `${prefix} ${suffix}`;
const CLASS_1 = name("Class 1");
const CLASS_2 = name("Class 2");
const CLASS_OFF = name("Class Off");
const SEC_1 = name("Sec 1");
const SEC_2 = name("Sec 2");

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const table = (page: Page) =>
  page.getByRole("table", { name: "Class Setup", exact: true });
const row = (page: Page, className: string) =>
  page.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: className, exact: true }),
  });
const classSelect = (page: Page) => page.locator("#classId");
const statusSelect = (page: Page) => page.locator("#status");
const sectionBox = (page: Page, label: string) =>
  page.getByRole("checkbox", { name: label, exact: true });
const submit = (page: Page, label: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: label, exact: true });
const editLink = (page: Page, className: string) =>
  page.getByRole("link", { name: `Edit ${className} class setup` });
const deleteButton = (page: Page, className: string) =>
  page.getByRole("button", { name: `Delete ${className} class setup` });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

async function signIn(page: Page, path: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await page.goto(path);
}

/** The label of each option of the Class select. */
function classOptions(page: Page): Promise<string[]> {
  return classSelect(page)
    .locator("option")
    .allTextContents()
    .then((labels) => labels.map((label) => label.trim()));
}

/** Adds a record on the Class or Section page (its own two-panel form). */
async function addNameStatus(
  page: Page,
  path: string,
  recordName: string,
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  if (!page.url().endsWith(`${path}?perPage=100`)) {
    await page.goto(`${path}?perPage=100`);
  }
  await page.locator("#name").fill(recordName);
  await page.locator("#status").selectOption({ label: status });
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    page.getByRole("rowheader", { name: recordName, exact: true }),
  ).toBeVisible();
  await expect(page.locator("#name")).toHaveValue("");
}

/** Adds a setup on the Add page and waits for the list. */
async function addSetup(
  page: Page,
  className: string,
  sections: string[],
): Promise<void> {
  await page.goto(NEW);
  await classSelect(page).selectOption({ label: className });
  for (const section of sections) await sectionBox(page, section).check();
  await submit(page).click();
  await expectPath(page, LIST);
  await expect(toast(page, "Class setup created successfully")).toBeVisible();
}

async function confirmDelete(page: Page, title: string): Promise<void> {
  const dialog = page.getByRole("alertdialog", { name: title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Class Setup pages", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its test classes and sections on the Class and Section pages", async ({
    page,
  }) => {
    await signIn(page, `${CLASSES}?perPage=100`);
    await addNameStatus(page, CLASSES, CLASS_1);
    await addNameStatus(page, CLASSES, CLASS_2);
    await addNameStatus(page, CLASSES, CLASS_OFF, "Inactive");
    await addNameStatus(page, SECTIONS, SEC_1);
    await addNameStatus(page, SECTIONS, SEC_2);
    expect(await recordsNamed("class", prefix)).toMatchObject([
      { name: CLASS_1, status: "ACTIVE" },
      { name: CLASS_2, status: "ACTIVE" },
      { name: CLASS_OFF, status: "INACTIVE" },
    ]);
    expect(await recordsNamed("section", prefix)).toHaveLength(2);
  });

  test("matches the designs: the list and the Add page", async ({ page }) => {
    await signIn(page, LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Class Setup" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Home" }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(
      breadcrumb.getByText("Class Setup", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "Sr No",
      "Class",
      "Sections",
      "Status",
      "Action",
    ]);
    // No row checkboxes and no search, as designed.
    const main = page.getByRole("main");
    await expect(main.getByRole("checkbox")).toHaveCount(0);
    await expect(main.getByRole("searchbox")).toHaveCount(0);
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(
      nav(page).getByRole("link", { name: "Class setup", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Class Setup" }),
    ).toBeVisible();
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Class Setup",
    ]);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("form", { name: "Class Setup" })).toBeVisible();
    await expect(page.locator("label[for=classId]")).toHaveText("Class*");
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(page.locator("fieldset legend")).toHaveText("Section*");
    await expect(classSelect(page)).toHaveValue("");
    expect((await classOptions(page))[0]).toBe("Select Class");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(statusSelect(page).locator("option")).toHaveText([
      "Active",
      "Inactive",
    ]);
    await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      LIST,
    );
    await expect(submit(page)).toBeVisible();
    // The sidebar still shows Class Setup as the current page.
    await expect(
      nav(page).getByRole("link", { name: "Class setup", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
  });

  test("offers only active classes without a setup, and active sections", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const options = await classOptions(page);
    expect(options).toEqual(expect.arrayContaining([CLASS_1, CLASS_2]));
    expect(options).not.toContain(CLASS_OFF);
    // The demo classes already have a setup.
    expect(options).not.toContain("One");
    await expect(sectionBox(page, SEC_1)).not.toBeChecked();
    await expect(sectionBox(page, SEC_2)).not.toBeChecked();
  });

  test("an empty form shows its messages and sends nothing", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const actions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        actions.push(request.url());
      }
    });
    await submit(page).click();
    await expect(fieldError(page, "classId")).toHaveText("Class is required");
    await expect(fieldError(page, "sectionIds")).toHaveText(
      "Select at least one section",
    );
    await expect(classSelect(page)).toBeFocused();
    await expect(classSelect(page)).toHaveAttribute("aria-invalid", "true");

    // A class alone is not enough.
    await classSelect(page).selectOption({ label: CLASS_1 });
    await submit(page).click();
    await expect(fieldError(page, "sectionIds")).toHaveText(
      "Select at least one section",
    );
    await expect(
      page.locator("fieldset input[type=checkbox]").first(),
    ).toBeFocused();
    expect(actions).toEqual([]);
    expect(await classSetupOf(CLASS_1)).toBeNull();
  });

  test("adds a setup with two sections: spinner, toast, list with two pills", async ({
    page,
  }) => {
    await signIn(page, NEW);
    let posts = 0;
    await page.route(
      (url) => url.pathname === NEW,
      async (route) => {
        if (route.request().method() === "POST") {
          posts += 1;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        await route.continue();
      },
    );
    await classSelect(page).selectOption({ label: CLASS_1 });
    await sectionBox(page, SEC_2).check();
    await sectionBox(page, SEC_1).check();
    await submit(page).click();
    const busy = page.getByRole("button", { name: "Submitting…" });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expectPath(page, LIST);
    await expect(toast(page, "Class setup created successfully")).toBeVisible();
    expect(posts).toBe(1);

    // Newest first, sections as pills sorted by name.
    const created = row(page, CLASS_1);
    await expect(created.getByRole("listitem")).toHaveText([SEC_1, SEC_2]);
    await expect(created.getByText("Active", { exact: true })).toBeVisible();
    await expect(
      table(page).getByRole("row").nth(1).getByRole("rowheader"),
    ).toHaveText(CLASS_1);

    await page.reload();
    await expect(row(page, CLASS_1).getByRole("listitem")).toHaveText([
      SEC_1,
      SEC_2,
    ]);
    expect(await classSetupOf(CLASS_1)).toMatchObject({
      status: "ACTIVE",
      sections: [SEC_1, SEC_2],
    });

    // A class with a setup is no longer offered.
    await page.goto(NEW);
    expect(await classOptions(page)).not.toContain(CLASS_1);
  });

  test("two tabs set up the same class: the second is told it is taken", async ({
    page,
    context,
  }) => {
    await signIn(page, NEW);
    const other = await context.newPage();
    await other.goto(NEW);
    for (const tab of [page, other]) {
      await classSelect(tab).selectOption({ label: CLASS_2 });
      await sectionBox(tab, SEC_1).check();
    }
    await submit(page).click();
    await expectPath(page, LIST);
    await expect(toast(page, "Class setup created successfully")).toBeVisible();

    await submit(other).click();
    await expect(fieldError(other, "classId")).toHaveText(
      "This class is already set up",
    );
    await expectPath(other, NEW);
    await other.close();
    expect(await classSetupOf(CLASS_2)).toMatchObject({ sections: [SEC_1] });
  });

  test("edit is filled in; unticking a section leaves one pill", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const before = await classSetupOf(CLASS_1);
    await editLink(page, CLASS_1).click();
    await expectPath(page, `${LIST}/${before?.id}/edit`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Class Setup" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Class Setup",
    ]);
    await expect(breadcrumb.getByText("Edit", { exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      nav(page).getByRole("link", { name: "Class setup", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(classSelect(page).locator("option:checked")).toHaveText(
      CLASS_1,
    );
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(sectionBox(page, SEC_1)).toBeChecked();
    await expect(sectionBox(page, SEC_2)).toBeChecked();
    // Its own class, plus the classes without a setup.
    const options = await classOptions(page);
    expect(options).toContain(CLASS_1);
    expect(options).not.toContain(CLASS_2);
    expect(options).not.toContain(CLASS_OFF);

    await sectionBox(page, SEC_2).uncheck();
    await statusSelect(page).selectOption({ label: "Inactive" });
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Class setup updated successfully")).toBeVisible();
    await expect(row(page, CLASS_1).getByRole("listitem")).toHaveText([SEC_1]);
    await expect(
      row(page, CLASS_1).getByText("Inactive", { exact: true }),
    ).toBeVisible();
    expect(await classSetupOf(CLASS_1)).toEqual({
      id: before?.id,
      status: "INACTIVE",
      sections: [SEC_1],
    });
  });

  test("a linked section made inactive stays ticked, marked (Inactive)", async ({
    page,
  }) => {
    // Sec 1 (this run's own record) is made inactive on the Section page.
    await signIn(page, `${SECTIONS}?perPage=100`);
    await page.getByRole("button", { name: `Edit ${SEC_1}` }).click();
    await page.locator("#status").selectOption({ label: "Inactive" });
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(toast(page, "Section updated successfully")).toBeVisible();

    // Not offered for a new setup…
    await page.goto(NEW);
    await expect(sectionBox(page, SEC_2)).toBeVisible();
    await expect(sectionBox(page, SEC_1)).toHaveCount(0);
    await expect(sectionBox(page, `${SEC_1} (Inactive)`)).toHaveCount(0);

    // …but still ticked where it is linked, and kept on Update.
    const setup = await classSetupOf(CLASS_1);
    await page.goto(`${LIST}/${setup?.id}/edit`);
    await expect(sectionBox(page, `${SEC_1} (Inactive)`)).toBeChecked();
    await statusSelect(page).selectOption({ label: "Active" });
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    expect(await classSetupOf(CLASS_1)).toMatchObject({
      status: "ACTIVE",
      sections: [SEC_1],
    });
  });

  test("unknown and invalid ids show the 404 page", async ({ page }) => {
    await signIn(page, LIST);
    for (const id of ["999999", "abc", "0", "1.5"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
      await expect(page.locator("#classId")).toHaveCount(0);
    }
  });

  test("a class or section used in Class Setup can't be deleted (BR-G3)", async ({
    page,
  }) => {
    await signIn(page, `${CLASSES}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${CLASS_1}` }).click();
    await confirmDelete(page, "Delete this class?");
    await expect(
      toast(page, "This class is used in Class Setup and can't be deleted."),
    ).toBeVisible();
    await expect(
      page.getByRole("rowheader", { name: CLASS_1, exact: true }),
    ).toBeVisible();

    // Bulk with one used row: nothing is deleted, the unused one included.
    await page
      .getByRole("checkbox", { name: `Select ${CLASS_1}`, exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: `Select ${CLASS_OFF}`, exact: true })
      .check();
    await page.getByRole("button", { name: "Delete Selected (2)" }).click();
    await confirmDelete(page, "Delete 2 classes?");
    await expect(
      toast(
        page,
        "Some selected classes are used in Class Setup. Nothing was deleted.",
      ),
    ).toBeVisible();
    await page.reload();
    expect(
      (await recordsNamed("class", prefix)).map((record) => record.name),
    ).toEqual([CLASS_1, CLASS_2, CLASS_OFF]);

    await page.goto(`${SECTIONS}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${SEC_1}` }).click();
    await confirmDelete(page, "Delete this section?");
    await expect(
      toast(page, "This section is used in Class Setup and can't be deleted."),
    ).toBeVisible();
    await page
      .getByRole("checkbox", { name: `Select ${SEC_1}`, exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: `Select ${SEC_2}`, exact: true })
      .check();
    await page.getByRole("button", { name: "Delete Selected (2)" }).click();
    await confirmDelete(page, "Delete 2 sections?");
    await expect(
      toast(
        page,
        "Some selected sections are used in Class Setup. Nothing was deleted.",
      ),
    ).toBeVisible();
    expect(await recordsNamed("section", prefix)).toHaveLength(2);
  });

  test("a setup deleted in another tab can't be updated", async ({
    page,
    context,
  }) => {
    await signIn(page, LIST);
    await editLink(page, CLASS_2).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Class Setup" }),
    ).toBeVisible();

    const other = await context.newPage();
    await other.goto(LIST);
    await deleteButton(other, CLASS_2).click();
    await confirmDelete(other, "Delete this class setup?");
    await expect(row(other, CLASS_2)).toHaveCount(0);
    await other.close();

    await sectionBox(page, SEC_2).check();
    await submit(page, "Update").click();
    await expect(
      toast(page, "This class setup no longer exists"),
    ).toBeVisible();
    await expectPath(page, LIST);
    await expect(row(page, CLASS_2)).toHaveCount(0);
    expect(await classSetupOf(CLASS_2)).toBeNull();
  });

  test("deleting a setup asks first, removes its links, keeps the class and sections", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const setup = await classSetupOf(CLASS_1);
    expect(await classSetupLinkCount(setup?.id ?? 0)).toBe(1);
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this class setup?",
    });

    await deleteButton(page, CLASS_1).click();
    await expect(dialog).toContainText(
      `The setup of “${CLASS_1}” will be deleted. The class and its sections are kept.`,
    );
    await expect(dialog).toContainText("This cannot be undone.");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, CLASS_1)).toBeVisible();

    await deleteButton(page, CLASS_1).click();
    await confirmDelete(page, "Delete this class setup?");
    await expect(toast(page, "Class setup deleted successfully")).toBeVisible();
    await expect(row(page, CLASS_1)).toHaveCount(0);
    await page.reload();
    await expect(row(page, CLASS_1)).toHaveCount(0);

    expect(await classSetupOf(CLASS_1)).toBeNull();
    expect(await classSetupLinkCount(setup?.id ?? 0)).toBe(0);
    expect(await recordsNamed("class", prefix)).toHaveLength(3);
    expect(await recordsNamed("section", prefix)).toHaveLength(2);

    // The class can be set up again.
    await page.goto(NEW);
    expect(await classOptions(page)).toContain(CLASS_1);
  });

  test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await signIn(page, `${CLASSES}?perPage=100`);
    // Enough setups for a second page of 10; each needs a class of its own.
    const missing = Math.max(0, 12 - (await classSetupCount()));
    const classNames = Array.from({ length: missing }, (_, i) =>
      name(`P${String(i + 1).padStart(2, "0")}`),
    );
    for (const className of classNames) {
      await addNameStatus(page, CLASSES, className);
    }
    for (const className of classNames) {
      await addSetup(page, className, [SEC_2]);
    }
    const total = await classSetupCount();
    expect(total).toBeGreaterThan(10);

    await page.goto(LIST);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).getByRole("cell").first();
    await expect(rows).toHaveCount(11);
    await expect(serial(1)).toHaveText("1");
    await expect(serial(10)).toHaveText("10");
    if (classNames.length > 0) {
      await expect(rows.nth(1).getByRole("rowheader")).toHaveText(
        classNames.at(-1) ?? "",
      );
    }

    await page.getByRole("link", { name: "Next page" }).click();
    await expectPath(page, `${LIST}?page=2`);
    await expect(serial(1)).toHaveText("11");
    await page.reload();
    await expectPath(page, `${LIST}?page=2`);
    await expect(serial(1)).toHaveText("11");

    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("25");
    await expectPath(page, `${LIST}?perPage=25`);
    await expect(rows).toHaveCount(Math.min(total, 25) + 1);
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("25");
  });
});

test.describe("Class Setup pages: access", () => {
  const paths = [LIST, NEW, `${LIST}/1/edit`];

  test("signed out: the staff login, then back to the page", async ({
    page,
  }) => {
    for (const path of paths) {
      await page.goto(path);
      await expectPath(
        page,
        `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(path)}`,
      );
    }
    await page.locator("#email").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(ACCOUNTS.admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectPath(page, paths.at(-1) ?? "");
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const path of paths) {
        const response = await page.request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(307);
        expect(await response.text()).not.toContain("Select Class");
        await page.goto(path);
        await expectPath(page, HOME[role].path);
      }
    });
  }
});

/**
 * Deletes this run's records through the UI, in the order the checklist asks
 * (setups, then classes, then sections), then checks that none is left.
 * Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${prefix}|class-setup`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);

    await showPage(page, `${LIST}?perPage=100`);
    const setups = page
      .getByRole("rowheader")
      .filter({ hasText: new RegExp(`^${prefix} `) });
    while ((await setups.count()) > 0) {
      const className = (await setups.first().textContent()) ?? "";
      await deleteButton(page, className).click();
      await confirmDelete(page, "Delete this class setup?");
      await expect(row(page, className)).toHaveCount(0);
    }

    for (const path of [CLASSES, SECTIONS]) {
      await showPage(page, `${path}?perPage=100`);
      const mine = page
        .getByRole("rowheader")
        .filter({ hasText: new RegExp(`^${prefix} `) });
      const names = await mine.allTextContents();
      if (names.length === 0) continue;
      for (const recordName of names) {
        await page
          .getByRole("checkbox", { name: `Select ${recordName}`, exact: true })
          .check();
      }
      await page.getByRole("button", { name: /^Delete Selected/ }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(mine).toHaveCount(0);
    }
    expect(await recordsNamed("class", prefix)).toEqual([]);
    expect(await recordsNamed("section", prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
