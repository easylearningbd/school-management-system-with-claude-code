// A-49 Department (PRD §4 Staff), run as the admin against the TEST database.
// Every department it makes is named "ZZ Test Dept <run id> …"; it never
// edits or deletes anything else, and deletes its own departments through
// the UI at the end. The database is only read (test-db.ts).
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
import { departmentsNamed, recordCount } from "./test-db";

const PATH = "/admin/staff/departments";
const ALL = `${PATH}?perPage=100`;

const prefix = `ZZ Test Dept ${process.env.E2E_RUN_ID}`;
const dept = (suffix: string) => `${prefix} ${suffix}`;
const TEACHER = ACCOUNTS.teacher;
const TEACHER_LABEL = `${TEACHER.name} (${TEACHER.email})`;
const DUPLICATE = "A department with this name already exists";

const heading = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^(Add|Edit) Department$/ });
const nameInput = (page: Page) => page.locator("#name");
const statusSelect = (page: Page) => page.locator("#status");
const managerSelect = (page: Page) => page.locator("#managerUserId");
const submit = (page: Page) =>
  page.getByRole("button", { name: "Submit", exact: true });
const update = (page: Page) =>
  page.getByRole("button", { name: "Update", exact: true });
const table = (page: Page) =>
  page.getByRole("table", { name: "Department", exact: true });
const row = (page: Page, name: string) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
/** The row's cells: SL, Manager, Status, Action (Name is the row header). */
const managerCell = (page: Page, name: string) =>
  row(page, name).getByRole("cell").nth(1);
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const saved = (suffix = "") => departmentsNamed(`${prefix}${suffix}`);

async function open(page: Page, path = ALL): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await showPage(page, path);
  await expect(heading(page)).toBeVisible();
}

async function add(
  page: Page,
  name: string,
  {
    manager,
    status,
  }: { manager?: string; status?: "Active" | "Inactive" } = {},
): Promise<void> {
  await nameInput(page).fill(name);
  if (status) await statusSelect(page).selectOption({ label: status });
  if (manager) await managerSelect(page).selectOption({ label: manager });
  await submit(page).click();
  await expect(row(page, name)).toBeVisible();
  await expect(nameInput(page)).toHaveValue("");
}

async function confirmDelete(page: Page): Promise<void> {
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this department?",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Department page", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("matches the design: title, breadcrumb, form, table, sidebar", async ({
    page,
  }) => {
    const empty = (await recordCount("department")) === 0;
    await open(page, PATH);
    await expect(
      page.getByRole("heading", { level: 1, name: "Department" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Department", { exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await expect(heading(page)).toHaveText("Add Department");
    await expect(page.locator("label[for=name]")).toHaveText("Name*");
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(page.locator("label[for=managerUserId]")).toHaveText(
      "Select Manager",
    );
    await expect(nameInput(page)).toHaveAttribute("placeholder", "Enter Name");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(managerSelect(page)).toHaveValue("");
    // Every teacher account, by name, with the email to tell them apart.
    const managers = await managerSelect(page)
      .locator("option")
      .allTextContents();
    expect(managers[0]).toBe("Select One");
    expect(managers).toContain(TEACHER_LABEL);
    const teachers = managers.slice(1);
    expect(teachers).toEqual(
      [...teachers].sort((a, b) =>
        a.toLowerCase().localeCompare(b.toLowerCase()),
      ),
    );
    await expect(submit(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);

    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Name",
      "Manager",
      "Status",
      "Action",
    ]);
    await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);
    if (empty) await expect(page.getByText("No Data Available")).toBeVisible();
    await expect(
      nav(page).getByRole("button", { name: "Staff", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Departments", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("adds one without a manager (N/A) and one managed by the seeded teacher", async ({
    page,
  }) => {
    await open(page);
    await nameInput(page).fill(dept("A"));
    await submit(page).click();
    await expect(toast(page, "Department created successfully")).toBeVisible();
    await expect(managerCell(page, dept("A"))).toHaveText("N/A");
    await expect(row(page, dept("A")).getByText("Active")).toBeVisible();
    await expect(nameInput(page)).toHaveValue("");
    await expect(nameInput(page)).toBeFocused();

    await add(page, dept("B"), { manager: TEACHER_LABEL });
    await expect(managerCell(page, dept("B"))).toHaveText(TEACHER.name);
    await expect(managerSelect(page)).toHaveValue("");

    // A refresh reads them back from the database.
    await showPage(page);
    await expect(managerCell(page, dept("B"))).toHaveText(TEACHER.name);
    expect(await saved()).toEqual([
      expect.objectContaining({
        name: dept("A"),
        status: "ACTIVE",
        managerEmail: null,
      }),
      expect.objectContaining({
        name: dept("B"),
        status: "ACTIVE",
        managerEmail: TEACHER.email,
      }),
    ]);
  });

  test("checks the name: required, 100 characters at most, no duplicate in another case or spacing", async ({
    page,
  }) => {
    await open(page);
    const actions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        actions.push(request.url());
      }
    });
    const before = await saved();

    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");
    await expect(nameInput(page)).toBeFocused();
    await nameInput(page).fill("   ");
    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");

    const longest = dept("L").padEnd(100, "x");
    await nameInput(page).fill(`${longest}x`);
    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText(
      "Name must be 100 characters or less",
    );
    // The form refused these itself: nothing reached the server.
    expect(actions).toEqual([]);
    expect(await saved()).toEqual(before);

    // The server finds duplicates: another case, extra spaces.
    for (const value of [
      ` ${dept("A").toLowerCase()} `,
      `  ${dept("A").toUpperCase().replaceAll(" ", "   ")}  `,
    ]) {
      await nameInput(page).fill(value);
      await submit(page).click();
      await expect(fieldError(page, "name")).toHaveText(DUPLICATE);
      await expect(nameInput(page)).toBeFocused();
    }
    expect(actions).toHaveLength(2);
    await showPage(page);
    expect(await saved()).toEqual(before);

    // Exactly 100 characters is fine.
    await add(page, longest);
    expect((await saved(" L")).map((d) => d.name)).toEqual([longest]);
  });

  test("edits in the left form: rename, no manager, Inactive; Cancel discards", async ({
    page,
  }) => {
    await open(page);
    const [deptB] = await saved(" B");
    await row(page, dept("B"))
      .getByRole("button", { name: `Edit ${dept("B")}` })
      .click();
    await expect(heading(page)).toHaveText("Edit Department");
    await expect(nameInput(page)).toHaveValue(dept("B"));
    await expect(nameInput(page)).toBeFocused();
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(managerSelect(page).locator("option:checked")).toHaveText(
      TEACHER_LABEL,
    );
    await expect(row(page, dept("B"))).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();

    // Another department's name is refused.
    await nameInput(page).fill(dept("A").toUpperCase());
    await update(page).click();
    await expect(fieldError(page, "name")).toHaveText(DUPLICATE);
    expect(await saved(" B")).toEqual([deptB]);

    await nameInput(page).fill(dept("B2"));
    await managerSelect(page).selectOption({ label: "Select One" });
    await statusSelect(page).selectOption({ label: "Inactive" });
    await update(page).click();
    await expect(toast(page, "Department updated successfully")).toBeVisible();
    await expect(heading(page)).toHaveText("Add Department");
    await expect(nameInput(page)).toHaveValue("");
    await expect(managerSelect(page)).toHaveValue("");
    await expect(row(page, dept("B"))).toHaveCount(0);
    await expect(managerCell(page, dept("B2"))).toHaveText("N/A");
    await expect(row(page, dept("B2")).getByText("Inactive")).toBeVisible();

    // Cancel throws the changes away.
    await row(page, dept("A"))
      .getByRole("button", { name: `Edit ${dept("A")}` })
      .click();
    await nameInput(page).fill(dept("A changed"));
    await managerSelect(page).selectOption({ label: TEACHER_LABEL });
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(heading(page)).toHaveText("Add Department");
    await expect(nameInput(page)).toHaveValue("");

    await showPage(page);
    await expect(managerCell(page, dept("A"))).toHaveText("N/A");
    expect(await saved(" B")).toEqual([
      {
        id: deptB?.id,
        name: dept("B2"),
        status: "INACTIVE",
        managerEmail: null,
      },
    ]);
    expect(await saved(" A")).toEqual([
      expect.objectContaining({ name: dept("A"), managerEmail: null }),
    ]);
  });

  test("pages through the list by name: SL runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await open(page);
    const missing = Math.max(0, 12 - (await recordCount("department")));
    for (let i = 1; i <= missing; i += 1) {
      await add(page, dept(`P${String(i).padStart(2, "0")}`));
    }
    const total = await recordCount("department");
    expect(total).toBeGreaterThan(10);

    // Sorted by name.
    await showPage(page, ALL);
    const mine = await table(page)
      .getByRole("rowheader")
      .filter({ hasText: prefix })
      .allTextContents();
    expect(mine.length).toBeGreaterThan(0);
    expect(mine).toEqual(
      [...mine].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
    );

    await showPage(page, PATH);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).getByRole("cell").first();
    await expect(rows).toHaveCount(11);
    await expect(serial(1)).toHaveText("1");
    await expect(serial(10)).toHaveText("10");

    await page.getByRole("link", { name: "Next page" }).click();
    await expectPath(page, `${PATH}?page=2`);
    await expect(serial(1)).toHaveText("11");
    await showPage(page);
    await expectPath(page, `${PATH}?page=2`);
    await expect(serial(1)).toHaveText("11");

    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("25");
    await expectPath(page, `${PATH}?perPage=25`);
    await expect(rows).toHaveCount(Math.min(total, 25) + 1);
    await showPage(page);
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("25");
  });

  test("asks before deleting: Cancel keeps the department, Delete removes it with a toast", async ({
    page,
  }) => {
    await open(page);
    await add(page, dept("D"));
    const button = row(page, dept("D")).getByRole("button", {
      name: `Delete ${dept("D")}`,
    });
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this department?",
    });

    await button.click();
    await expect(dialog).toContainText(`“${dept("D")}” will be deleted.`);
    await expect(dialog).toContainText("This cannot be undone.");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await saved(" D")).toHaveLength(1);

    await button.click();
    await confirmDelete(page);
    await expect(toast(page, "Department deleted successfully")).toBeVisible();
    await expect(row(page, dept("D"))).toHaveCount(0);
    await showPage(page);
    await expect(row(page, dept("D"))).toHaveCount(0);
    expect(await saved(" D")).toEqual([]);
  });
});

test.describe("Department page access", () => {
  test("signed out: the staff login, then back to the page", async ({
    page,
  }) => {
    await page.goto(PATH);
    await expectPath(
      page,
      `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(PATH)}`,
    );
    await page.locator("#email").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(ACCOUNTS.admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectPath(page, PATH);
    await expect(heading(page)).toHaveText("Add Department");
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard, with no Departments in the menu`, async ({
      page,
    }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      const response = await page.request.get(PATH, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(await response.text()).not.toContain("Add Department");
      await page.goto(PATH);
      await expectPath(page, HOME[role].path);
      await expect(page.getByText(HOME[role].marker).first()).toBeVisible();
      await expect(nav(page).getByText("Departments")).toHaveCount(0);
    });
  }
});

/**
 * Deletes this run's departments through the UI, then checks that none is
 * left. Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${prefix}|departments`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, ALL);
    const mine = table(page)
      .getByRole("rowheader")
      .filter({ hasText: new RegExp(`^${prefix} `) });
    while ((await mine.count()) > 0) {
      const before = await mine.count();
      const name = (await mine.first().textContent()) ?? "";
      await row(page, name)
        .getByRole("button", { name: `Delete ${name}` })
        .click();
      await confirmDelete(page);
      await expect(mine).toHaveCount(before - 1);
    }
    expect(await saved()).toEqual([]);
  } finally {
    await context.close();
  }
}
