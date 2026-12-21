// The browser checklist of a name + status setup page (A-02 Class, A-03
// Section, A-04 Shift, A-33 Student Category, A-50 Designation), run as the
// admin against the TEST database.
// Every record it makes is named "ZZ Test <run id> …" (or "ZZ Test <label>
// <run id> …" when the spec gives a label); it never edits or
// deletes anything else, and it deletes its own records through the UI at the
// end. The database is only read (test-db.ts), to prove what was saved.
import { createHash } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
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
import { recordCount, recordsNamed, type NameStatusTableName } from "./test-db";

export type NameStatusPageSpec = {
  /** The record's title: "Add Class", "Edit Student Category". */
  title: string;
  /** The page title, breadcrumb and list card, when not `title` ("Category List"). */
  pageTitle?: string;
  singular: string;
  plural: string;
  path: string;
  table: NameStatusTableName;
  /** Row checkboxes and bulk delete (Class, Section; not Shift). */
  selectable: boolean;
  /** The serial column's header, when not "Sr No" ("SL"). */
  serialLabel?: string;
  /** The sidebar group that holds the page, when not "Academic". */
  navGroup?: string;
  /** The page's link in that group. */
  navLabel: string;
  /** A word after "ZZ Test" in every record's name ("Designation"). */
  testLabel?: string;
};

type Status = "Active" | "Inactive";

export function nameStatusChecklist(spec: NameStatusPageSpec): void {
  const label = spec.testLabel === undefined ? "" : `${spec.testLabel} `;
  const prefix = `ZZ Test ${label}${process.env.E2E_RUN_ID}`;
  const name = (suffix: string) => `${prefix} ${suffix}`;
  // "A class", "An exam type", as nameStatusMessages words it.
  const article = /^[aeiou]/i.test(spec.singular) ? "An" : "A";
  const duplicate = `${article} ${spec.singular} with this name already exists`;
  const all = `${spec.path}?perPage=100`;
  const pageTitle = spec.pageTitle ?? spec.title;
  const serialLabel = spec.serialLabel ?? "Sr No";
  const navGroup = spec.navGroup ?? "Academic";
  // Toasts start with the noun in sentence case: "Student category created…".
  const item = spec.singular.charAt(0).toUpperCase() + spec.singular.slice(1);

  // Page parts, found the way a screen reader user finds them.
  const heading = (page: Page) =>
    page.getByRole("heading", { level: 2, name: /^(Add|Edit) / });
  const nameInput = (page: Page) => page.locator("#name");
  const statusSelect = (page: Page) => page.locator("#status");
  const table = (page: Page) =>
    page.getByRole("table", { name: pageTitle, exact: true });
  const row = (page: Page, rowName: string) =>
    table(page)
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: rowName, exact: true }),
      });
  const toast = (page: Page, message: string) =>
    page.locator("[data-sonner-toast]", { hasText: message }).last();
  // The Sr No cell: after the checkbox cell when there is one.
  const serialCell = (r: Locator) =>
    r.getByRole("cell").nth(spec.selectable ? 1 : 0);
  const saved = (suffix = "") => recordsNamed(spec.table, `${prefix}${suffix}`);

  async function open(page: Page, path = all): Promise<void> {
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto(path);
    await expect(heading(page)).toBeVisible();
  }

  async function add(page: Page, rowName: string, status: Status = "Active") {
    await nameInput(page).fill(rowName);
    await statusSelect(page).selectOption({ label: status });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(row(page, rowName)).toBeVisible();
    await expect(nameInput(page)).toHaveValue("");
  }

  async function confirmDelete(page: Page, title: string): Promise<void> {
    const dialog = page.getByRole("alertdialog", { name: title });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async function deleteRow(page: Page, rowName: string): Promise<void> {
    await row(page, rowName)
      .getByRole("button", { name: `Delete ${rowName}` })
      .click();
    await confirmDelete(page, `Delete this ${spec.singular}?`);
    await expect(row(page, rowName)).toHaveCount(0);
  }

  test.describe(`${spec.title} page`, () => {
    test.describe.configure({ mode: "serial" });

    test.afterAll(async ({ browser }) => {
      await cleanUp(browser, spec, prefix);
    });

    test("matches the design: title, breadcrumb, form, table, sidebar", async ({
      page,
    }) => {
      await open(page, spec.path);
      await expect(
        page.getByRole("heading", { level: 1, name: pageTitle }),
      ).toBeVisible();
      const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
      await expect(
        breadcrumb.getByRole("link", { name: "Home", exact: true }),
      ).toHaveAttribute("href", HOME.admin.path);
      await expect(
        breadcrumb.getByText(pageTitle, { exact: true }),
      ).toHaveAttribute("aria-current", "page");

      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
      await expect(nameInput(page)).toHaveAttribute(
        "placeholder",
        "Enter Name",
      );
      await expect(page.locator("label[for=name]")).toHaveText("Name*");
      await expect(page.locator("label[for=status]")).toHaveText("Status*");
      await expect(statusSelect(page)).toHaveValue("ACTIVE");
      await expect(statusSelect(page).locator("option")).toHaveText([
        "Active",
        "Inactive",
      ]);
      await expect(
        page.getByRole("button", { name: "Submit", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);

      await expect(table(page).getByRole("columnheader")).toHaveText(
        spec.selectable
          ? ["", serialLabel, "Name", "Status", "Action"]
          : [serialLabel, "Name", "Status", "Action"],
      );
      await expect(table(page).getByRole("checkbox")).toHaveCount(
        spec.selectable ? await table(page).getByRole("row").count() : 0,
      );
      await expect(
        page.getByRole("combobox", { name: "Rows per page" }),
      ).toHaveValue("10");
      await expect(
        page.getByRole("link", { name: "Page 1", exact: true }),
      ).toHaveAttribute("aria-current", "page");

      // Sidebar: the page's group is open and this page is the current item.
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      await expect(
        nav.getByRole("button", { name: navGroup, exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
      await expect(
        nav.getByRole("link", { name: spec.navLabel, exact: true }),
      ).toHaveAttribute("aria-current", "page");
    });

    test("adds an Active and an Inactive record, each with its pill and a toast", async ({
      page,
    }) => {
      await open(page);
      await nameInput(page).fill(name("A"));
      await page.getByRole("button", { name: "Submit", exact: true }).click();
      await expect(toast(page, `${item} created successfully`)).toBeVisible();
      await expect(row(page, name("A")).getByText("Active")).toBeVisible();
      await expect(nameInput(page)).toHaveValue("");
      await expect(statusSelect(page)).toHaveValue("ACTIVE");
      // Ready for the next one.
      await expect(nameInput(page)).toBeFocused();

      await add(page, name("B"), "Inactive");
      await expect(row(page, name("B")).getByText("Inactive")).toBeVisible();

      await page.reload();
      await expect(row(page, name("A")).getByText("Active")).toBeVisible();
      await expect(row(page, name("B")).getByText("Inactive")).toBeVisible();
      expect(await saved()).toMatchObject([
        { name: name("A"), status: "ACTIVE" },
        { name: name("B"), status: "INACTIVE" },
      ]);
    });

    test("shows the right message for each bad name and saves nothing", async ({
      page,
    }) => {
      await open(page);
      const actions: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST" && request.headers()["next-action"]) {
          actions.push(request.url());
        }
      });
      const submit = page.getByRole("button", { name: "Submit", exact: true });
      const before = await saved();

      // Checked in the browser first: nothing is sent.
      for (const [value, message] of [
        ["", "Name is required"],
        ["     ", "Name is required"],
        ["x".repeat(101), "Name must be 100 characters or less"],
      ] as const) {
        await nameInput(page).fill(value);
        await submit.click();
        await expect(fieldError(page, "name")).toHaveText(message);
        await expect(nameInput(page)).toHaveAttribute("aria-invalid", "true");
      }
      expect(actions).toEqual([]);

      // Duplicates are found by the server: other case, extra spaces.
      for (const value of [
        name("A").toLowerCase(),
        `  ${name("A").replaceAll(" ", "   ")}  `,
      ]) {
        await nameInput(page).fill(value);
        await submit.click();
        await expect(fieldError(page, "name")).toHaveText(duplicate);
        await expect(nameInput(page)).toBeFocused();
      }
      expect(actions).toHaveLength(2);

      await page.reload();
      expect(await saved()).toEqual(before);
    });

    test("accepts a name of exactly 100 characters", async ({ page }) => {
      await open(page);
      const longest = name("L").padEnd(100, "x");
      await add(page, longest);
      await page.reload();
      await expect(row(page, longest)).toBeVisible();
      expect(await saved(" L")).toMatchObject([
        { name: longest, status: "ACTIVE" },
      ]);
    });

    test("shows a spinner while saving and sends the form only once", async ({
      page,
    }) => {
      await open(page);
      let posts = 0;
      await page.route(
        (url) => url.pathname === spec.path,
        async (route) => {
          if (route.request().method() === "POST") {
            posts += 1;
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
          await route.continue();
        },
      );
      await nameInput(page).fill(name("S"));
      const button = page
        .getByRole("form", { name: `Add ${spec.title}` })
        .locator("button[type=submit]");
      await button.click();
      await expect(button).toHaveText("Submitting…");
      await expect(button).toBeDisabled();
      await expect(button).toHaveAttribute("aria-busy", "true");
      // Enter in the field submits the form too: it must not send it again.
      await nameInput(page).press("Enter");
      await expect(row(page, name("S"))).toBeVisible();
      await expect(button).toHaveText("Submit");
      expect(posts).toBe(1);
      expect(await saved(" S")).toHaveLength(1);
    });

    test("edits a record in the left form; Cancel discards the changes", async ({
      page,
    }) => {
      await open(page);
      const [recordA] = await saved(" A");

      // Edit fills the form and highlights the row.
      await row(page, name("A"))
        .getByRole("button", { name: `Edit ${name("A")}` })
        .click();
      await expect(heading(page)).toHaveText(`Edit ${spec.title}`);
      await expect(nameInput(page)).toHaveValue(name("A"));
      await expect(nameInput(page)).toBeFocused();
      await expect(statusSelect(page)).toHaveValue("ACTIVE");
      await expect(row(page, name("A"))).toHaveAttribute(
        "aria-current",
        "true",
      );
      await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
      const update = page.getByRole("button", { name: "Update", exact: true });

      // Another record's name is refused.
      await nameInput(page).fill(name("B").toUpperCase());
      await update.click();
      await expect(fieldError(page, "name")).toHaveText(duplicate);
      expect(await saved(" A")).toEqual([recordA]);

      // Its own name in another case is fine.
      await nameInput(page).fill(name("A").toLowerCase());
      await update.click();
      await expect(toast(page, `${item} updated successfully`)).toBeVisible();
      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
      await expect(row(page, name("A").toLowerCase())).toBeVisible();

      // A new name and status are saved, and the form returns to Add.
      await row(page, name("A").toLowerCase())
        .getByRole("button", { name: `Edit ${name("A").toLowerCase()}` })
        .click();
      await nameInput(page).fill(name("A2"));
      await statusSelect(page).selectOption({ label: "Inactive" });
      await update.click();
      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
      await expect(nameInput(page)).toHaveValue("");
      await expect(statusSelect(page)).toHaveValue("ACTIVE");
      await expect(row(page, name("A2")).getByText("Inactive")).toBeVisible();
      await expect(row(page, name("A2"))).not.toHaveAttribute("aria-current");

      // Cancel throws the changes away.
      await row(page, name("B"))
        .getByRole("button", { name: `Edit ${name("B")}` })
        .click();
      await nameInput(page).fill(name("B changed"));
      await statusSelect(page).selectOption({ label: "Active" });
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
      await expect(nameInput(page)).toHaveValue("");
      await expect(row(page, name("B")).getByText("Inactive")).toBeVisible();

      await page.reload();
      await expect(row(page, name("A2")).getByText("Inactive")).toBeVisible();
      expect(await saved(" A")).toEqual([
        { id: recordA?.id, name: name("A2"), status: "INACTIVE" },
      ]);
      expect(await saved(" B")).toMatchObject([
        { name: name("B"), status: "INACTIVE" },
      ]);
    });

    test("asks before deleting: Cancel and Esc keep the record, Delete removes it", async ({
      page,
    }) => {
      await open(page);
      await add(page, name("D"));
      const deleteButton = row(page, name("D")).getByRole("button", {
        name: `Delete ${name("D")}`,
      });
      const dialog = page.getByRole("alertdialog", {
        name: `Delete this ${spec.singular}?`,
      });

      await deleteButton.click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`“${name("D")}” will be deleted.`);
      await expect(dialog).toContainText("This cannot be undone.");
      await expect(
        dialog.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();

      await deleteButton.click();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(row(page, name("D"))).toBeVisible();
      expect(await saved(" D")).toHaveLength(1);

      await deleteRow(page, name("D"));
      await expect(toast(page, `${item} deleted successfully`)).toBeVisible();
      await page.reload();
      await expect(row(page, name("D"))).toHaveCount(0);
      expect(await saved(" D")).toEqual([]);
    });

    test("a record deleted in another tab can't be updated or deleted again", async ({
      page,
      context,
    }) => {
      await open(page);
      await add(page, name("G1"));
      await add(page, name("G2"));

      // This tab opens G1 for editing; another tab deletes it.
      await row(page, name("G1"))
        .getByRole("button", { name: `Edit ${name("G1")}` })
        .click();
      const other = await context.newPage();
      await other.goto(all);
      await deleteRow(other, name("G1"));

      await statusSelect(page).selectOption({ label: "Inactive" });
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expect(
        toast(page, `This ${spec.singular} no longer exists`),
      ).toBeVisible();
      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
      await expect(row(page, name("G1"))).toHaveCount(0);

      // This tab asks to delete G2; the other tab deletes it first.
      await row(page, name("G2"))
        .getByRole("button", { name: `Delete ${name("G2")}` })
        .click();
      await deleteRow(other, name("G2"));
      await confirmDelete(page, `Delete this ${spec.singular}?`);
      await expect(
        toast(page, `This ${spec.singular} no longer exists`),
      ).toBeVisible();
      await expect(row(page, name("G2"))).toHaveCount(0);
      expect(await saved(" G")).toEqual([]);
      await other.close();
    });

    test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
      page,
    }) => {
      await open(page);
      // Enough rows for a second page of 10. Only test rows are added.
      const missing = Math.max(0, 12 - (await recordCount(spec.table)));
      for (let i = 1; i <= missing; i += 1) {
        await add(page, name(`P${String(i).padStart(2, "0")}`));
      }
      const total = await recordCount(spec.table);
      const pages = Math.ceil(total / 10);
      expect(pages).toBeGreaterThanOrEqual(2);

      await page.goto(spec.path);
      const rows = table(page).getByRole("row");
      await expect(rows).toHaveCount(11); // the header and 10 rows
      await expect(serialCell(rows.nth(1))).toHaveText("1");
      await expect(serialCell(rows.nth(10))).toHaveText("10");

      await page.getByRole("link", { name: "Next page" }).click();
      await expectPath(page, `${spec.path}?page=2`);
      await expect(serialCell(rows.nth(1))).toHaveText("11");
      await expect(
        page.getByRole("link", { name: "Page 2", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await page.reload();
      await expectPath(page, `${spec.path}?page=2`);
      await expect(serialCell(rows.nth(1))).toHaveText("11");

      // A bigger page starts again at page 1 and shows more rows.
      await page
        .getByRole("combobox", { name: "Rows per page" })
        .selectOption("25");
      await expectPath(page, `${spec.path}?perPage=25`);
      await expect(rows).toHaveCount(Math.min(total, 25) + 1);
      await expect(serialCell(rows.last())).toHaveText(
        String(Math.min(total, 25)),
      );
      await page.reload();
      await expect(
        page.getByRole("combobox", { name: "Rows per page" }),
      ).toHaveValue("25");

      // A page past the end shows the last page instead.
      await page.goto(`${spec.path}?page=999`);
      await expectPath(page, `${spec.path}?page=${pages}`);

      // Deleting the only row of the last page moves to the page before.
      const lastPageRows = total - (pages - 1) * 10;
      await expect(table(page).getByRole("rowheader")).toHaveCount(
        lastPageRows,
      );
      const lastNames = await table(page)
        .getByRole("rowheader")
        .allTextContents();
      if (lastNames.every((rowName) => rowName.startsWith(prefix))) {
        for (const rowName of lastNames.slice(0, -1)) {
          await deleteRow(page, rowName);
        }
        await row(page, lastNames.at(-1) ?? "")
          .getByRole("button", { name: `Delete ${lastNames.at(-1)}` })
          .click();
        await confirmDelete(page, `Delete this ${spec.singular}?`);
        await expectPath(
          page,
          pages - 1 === 1 ? spec.path : `${spec.path}?page=${pages - 1}`,
        );
        await expect(rows).toHaveCount(11);
      }
    });

    if (spec.selectable) {
      test("deletes the ticked rows; select-all ticks this page only", async ({
        page,
      }) => {
        await open(page);
        // Two rows of this run to delete together; they also make a page 2.
        await add(page, name("C1"));
        await add(page, name("C2"));
        expect(await recordCount(spec.table)).toBeGreaterThan(10);

        await page.goto(spec.path);
        const selectAll = page.getByRole("checkbox", {
          name: `Select all ${spec.plural} on this page`,
        });
        const bulk = page.getByRole("button", { name: /^Delete Selected/ });
        const rowBoxes = table(page)
          .getByRole("row")
          .getByRole("checkbox", { name: /^Select (?!all )/ });

        // Select-all ticks the 10 rows of page 1 and nothing else. Only
        // ticked: nothing here is deleted, as page 1 holds others' rows.
        await expect(rowBoxes).toHaveCount(10);
        await expect(bulk).toHaveCount(0);
        await selectAll.check();
        for (const box of await rowBoxes.all()) await expect(box).toBeChecked();
        await expect(bulk).toHaveText("Delete Selected (10)");
        await page.getByRole("link", { name: "Page 2", exact: true }).click();
        await expectPath(page, `${spec.path}?page=2`);
        await expect(
          serialCell(table(page).getByRole("row").nth(1)),
        ).toHaveText("11");
        await expect(selectAll).not.toBeChecked();
        await expect(bulk).toHaveCount(0);
        // Back on page 1 the old ticks are gone too.
        await page.getByRole("link", { name: "Page 1", exact: true }).click();
        await expectPath(page, spec.path);
        await expect(
          serialCell(table(page).getByRole("row").nth(1)),
        ).toHaveText("1");
        await expect(selectAll).not.toBeChecked();
        await expect(bulk).toHaveCount(0);

        await page.goto(all);
        await page
          .getByRole("checkbox", { name: `Select ${name("C1")}`, exact: true })
          .check();
        await expect(selectAll).toHaveJSProperty("indeterminate", true);
        await page
          .getByRole("checkbox", { name: `Select ${name("C2")}`, exact: true })
          .check();
        await expect(row(page, name("C1"))).toHaveClass(/bg-primary-soft/);
        await bulk.click();
        const dialog = page.getByRole("alertdialog", {
          name: `Delete 2 ${spec.plural}?`,
        });
        await expect(dialog).toContainText(
          `The 2 ${spec.plural} you selected will be deleted.`,
        );
        await confirmDelete(page, `Delete 2 ${spec.plural}?`);
        await expect(
          toast(page, `2 ${spec.plural} deleted successfully`),
        ).toBeVisible();
        await expect(row(page, name("C1"))).toHaveCount(0);
        await expect(row(page, name("C2"))).toHaveCount(0);
        await expect(bulk).toHaveCount(0);
        await page.reload();
        await expect(row(page, name("C1"))).toHaveCount(0);
        expect(await saved(" C")).toEqual([]);
      });
    } else {
      test("has no row checkboxes or bulk delete, as designed", async ({
        page,
      }) => {
        await open(page);
        await expect(page.getByRole("checkbox")).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: /^Delete Selected/ }),
        ).toHaveCount(0);
      });
    }
  });

  test.describe(`${spec.title} page access`, () => {
    test("signed out: the staff login, then back to the page", async ({
      page,
    }) => {
      await page.goto(spec.path);
      await expectPath(
        page,
        `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(spec.path)}`,
      );
      await page.locator("#email").fill(ACCOUNTS.admin.email);
      await page.locator("#password").fill(ACCOUNTS.admin.password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expectPath(page, spec.path);
      await expect(heading(page)).toHaveText(`Add ${spec.title}`);
    });

    for (const role of ["teacher", "student"] as const satisfies Role[]) {
      test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
        await signInViaApi(page, ACCOUNTS[role]);
        const response = await page.request.get(spec.path, { maxRedirects: 0 });
        expect(response.status()).toBe(307);
        expect(await response.text()).not.toContain(`Add ${spec.title}`);
        await page.goto(spec.path);
        await expectPath(page, HOME[role].path);
      });
    }
  });
}

/**
 * Deletes this run's records through the UI, as the checklist asks, then
 * checks that none is left. Runs even when a test failed.
 */
async function cleanUp(
  browser: Browser,
  spec: NameStatusPageSpec,
  prefix: string,
): Promise<void> {
  const ip = createHash("sha256").update(`${prefix}|${spec.path}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${spec.path}?perPage=100`);
    const mine = page
      .getByRole("rowheader")
      .filter({ hasText: new RegExp(`^${prefix} `) });
    while ((await mine.count()) > 0) {
      const names = await mine.allTextContents();
      if (spec.selectable) {
        for (const rowName of names) {
          await page
            .getByRole("checkbox", { name: `Select ${rowName}`, exact: true })
            .check();
        }
        await page.getByRole("button", { name: /^Delete Selected/ }).click();
      } else {
        await page
          .getByRole("button", { name: `Delete ${names[0]}`, exact: true })
          .click();
      }
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(mine).not.toHaveCount(names.length);
      await showPage(page);
    }
    expect(await recordsNamed(spec.table, prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
