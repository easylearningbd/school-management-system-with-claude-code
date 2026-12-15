// A-07 Subject list and A-08 Create / Edit Subject (PRD §4.3), run as the
// admin against the TEST database. Every subject it makes is named
// "ZZ Test <run id> …" with a code starting "ZZ-<RUN ID>"; it never edits or
// deletes anything else, and deletes its own subjects through the UI at the
// end. The database is only read (test-db.ts).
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
import { subjectCount, subjectsCoded } from "./test-db";

const LIST = "/admin/academic/subjects";
const NEW = `${LIST}/new`;

const RUN = process.env.E2E_RUN_ID ?? "";
const namePrefix = `ZZ Test ${RUN}`;
const codePrefix = `ZZ-${RUN.toUpperCase()}`;
const name = (suffix: string) => `${namePrefix} ${suffix}`;
/** A code of this run, at most 20 characters ("ZZ-<run>-<suffix>"). */
const code = (suffix: string) => `${codePrefix}-${suffix}`;

type Subject = {
  name: string;
  code: string;
  category?: "Mandatory" | "Optional";
  type?: "Theory" | "Practical";
  status?: "Active" | "Inactive";
};

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const table = (page: Page) =>
  page.getByRole("table", { name: "Subject", exact: true });
const row = (page: Page, subjectCode: string) =>
  table(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("cell", { name: subjectCode, exact: true }),
    });
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, label: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: label, exact: true });
const rowLabel = (subject: Subject) => `${subject.name} (${subject.code})`;
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

async function signIn(page: Page, path: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await page.goto(path);
}

async function fill(page: Page, subject: Subject): Promise<void> {
  await field(page, "name").fill(subject.name);
  await field(page, "code").fill(subject.code);
  await field(page, "category").selectOption({
    label: subject.category ?? "Mandatory",
  });
  await field(page, "type").selectOption({ label: subject.type ?? "Theory" });
  await field(page, "status").selectOption({
    label: subject.status ?? "Active",
  });
}

/** Creates a subject on the Create page and waits for the list. */
async function add(page: Page, subject: Subject): Promise<void> {
  await page.goto(NEW);
  await fill(page, subject);
  await submit(page).click();
  await expectPath(page, LIST);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function confirmDelete(page: Page): Promise<void> {
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this subject?",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Subject pages", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("matches the designs: the list and the Create page", async ({
    page,
  }) => {
    await signIn(page, LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Subject" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Subject", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "Sr No",
      "Name",
      "Code",
      "Type",
      "Status",
      "Action",
    ]);
    const main = page.getByRole("main");
    await expect(main.getByRole("checkbox")).toHaveCount(0);
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(
      nav(page).getByRole("link", { name: "Subjects", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Create Subject" }),
    ).toBeVisible();
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home", "Subject"]);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("form", { name: "Create Subject" }),
    ).toBeVisible();
    for (const [id, label] of [
      ["name", "Name*"],
      ["code", "Code*"],
      ["category", "Category*"],
      ["type", "Type*"],
      ["status", "Status*"],
    ]) {
      await expect(page.locator(`label[for=${id}]`)).toHaveText(label);
    }
    await expect(field(page, "name")).toHaveAttribute(
      "placeholder",
      "Enter Name",
    );
    await expect(field(page, "code")).toHaveAttribute(
      "placeholder",
      "Enter Code",
    );
    await expect(field(page, "category")).toHaveValue("MANDATORY");
    await expect(field(page, "category").locator("option")).toHaveText([
      "Mandatory",
      "Optional",
    ]);
    await expect(field(page, "type")).toHaveValue("THEORY");
    await expect(field(page, "type").locator("option")).toHaveText([
      "Theory",
      "Practical",
    ]);
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      LIST,
    );
    await expect(submit(page)).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Subjects", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("adds each Category and Type, with a toast; the list shows them newest first", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const subjects: Subject[] = [
      {
        name: name("MT"),
        code: code("MT"),
        category: "Mandatory",
        type: "Theory",
      },
      {
        name: name("MP"),
        code: code("MP"),
        category: "Mandatory",
        type: "Practical",
      },
      {
        name: name("OT"),
        code: code("OT"),
        category: "Optional",
        type: "Theory",
      },
      {
        name: name("OP"),
        code: code("OP"),
        category: "Optional",
        type: "Practical",
        status: "Inactive",
      },
    ];
    for (const subject of subjects) await add(page, subject);

    // Newest first: OP, OT, MP, MT at the top of page 1.
    const rows = table(page).getByRole("row");
    await expect(rows.nth(1).getByRole("rowheader")).toHaveText(name("OP"));
    await expect(rows.nth(4).getByRole("rowheader")).toHaveText(name("MT"));
    const cells = row(page, code("OP")).getByRole("cell");
    await expect(cells.nth(0)).toHaveText("1");
    await expect(cells.nth(1)).toHaveText(code("OP"));
    await expect(cells.nth(2)).toHaveText("Practical");
    await expect(cells.nth(3)).toHaveText("Inactive");
    await expect(row(page, code("MT")).getByRole("cell").nth(2)).toHaveText(
      "Theory",
    );

    await page.reload();
    await expect(row(page, code("OT"))).toBeVisible();
    expect(await subjectsCoded(codePrefix)).toMatchObject([
      {
        code: code("MT"),
        category: "MANDATORY",
        type: "THEORY",
        status: "ACTIVE",
      },
      { code: code("MP"), category: "MANDATORY", type: "PRACTICAL" },
      { code: code("OT"), category: "OPTIONAL", type: "THEORY" },
      {
        code: code("OP"),
        category: "OPTIONAL",
        type: "PRACTICAL",
        status: "INACTIVE",
      },
    ]);
  });

  test("checks each field: messages under the fields, nothing saved", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const actions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        actions.push(request.url());
      }
    });
    const before = await subjectsCoded(codePrefix);

    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");
    await expect(fieldError(page, "code")).toHaveText("Code is required");
    await expect(field(page, "name")).toBeFocused();
    await expect(field(page, "code")).toHaveAttribute("aria-invalid", "true");

    for (const [id, value, message] of [
      ["name", "   ", "Name is required"],
      ["name", "x".repeat(101), "Name must be 100 characters or less"],
      ["code", "   ", "Code is required"],
      ["code", "A".repeat(21), "Code must be 20 characters or less"],
      [
        "code",
        "MATH 101",
        "Code can only contain letters, numbers and hyphens",
      ],
      [
        "code",
        "math_101",
        "Code can only contain letters, numbers and hyphens",
      ],
    ] as const) {
      await field(page, id).fill(value);
      await submit(page).click();
      await expect(fieldError(page, id)).toHaveText(message);
    }
    expect(actions).toEqual([]);

    // The code is saved in upper case; another case or spaces still clash.
    await fill(page, {
      name: name("Case"),
      code: `  ${code("101").toLowerCase()} `,
    });
    await submit(page).click();
    await expectPath(page, LIST);
    await expect(row(page, code("101"))).toBeVisible();
    for (const value of [code("101").toLowerCase(), ` ${code("101")}  `]) {
      await page.goto(NEW);
      await fill(page, { name: name("Clash"), code: value });
      await submit(page).click();
      await expect(fieldError(page, "code")).toHaveText(
        "A subject with this code already exists",
      );
      await expect(field(page, "code")).toBeFocused();
      await expectPath(page, NEW);
    }
    // Names may repeat: only the code is unique.
    await add(page, { name: name("Case"), code: code("102") });
    expect(await subjectsCoded(codePrefix)).toEqual([
      ...before,
      expect.objectContaining({ name: name("Case"), code: code("101") }),
      expect.objectContaining({ name: name("Case"), code: code("102") }),
    ]);
  });

  test("shows a spinner while saving and sends the form only once", async ({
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
    await fill(page, { name: name("S"), code: code("S") });
    await submit(page).click();
    const busy = page.getByRole("button", { name: "Submitting…" });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    // Enter in a field submits the form too: it must not send it again.
    await field(page, "name").press("Enter");
    await expectPath(page, LIST);
    expect(posts).toBe(1);
    expect(await subjectsCoded(code("S"))).toHaveLength(1);
  });

  test("edit is filled in; another subject's code is refused; Cancel discards", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const [mt] = await subjectsCoded(code("MT"));
    const subject = { name: name("MT"), code: code("MT") };
    await page.getByRole("link", { name: `Edit ${rowLabel(subject)}` }).click();
    await expectPath(page, `${LIST}/${mt?.id}/edit`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Subject" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByText("Edit", { exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      nav(page).getByRole("link", { name: "Subjects", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(field(page, "name")).toHaveValue(name("MT"));
    await expect(field(page, "code")).toHaveValue(code("MT"));
    await expect(field(page, "category")).toHaveValue("MANDATORY");
    await expect(field(page, "type")).toHaveValue("THEORY");
    await expect(field(page, "status")).toHaveValue("ACTIVE");

    // Another subject's code, in another case, is refused.
    await field(page, "code").fill(code("MP").toLowerCase());
    await submit(page, "Update").click();
    await expect(fieldError(page, "code")).toHaveText(
      "A subject with this code already exists",
    );
    expect(await subjectsCoded(code("MT"))).toEqual([mt]);

    // Its own code in lower case is fine; the other fields change.
    await field(page, "code").fill(code("MT").toLowerCase());
    await field(page, "name").fill(name("MT2"));
    await field(page, "category").selectOption({ label: "Optional" });
    await field(page, "type").selectOption({ label: "Practical" });
    await field(page, "status").selectOption({ label: "Inactive" });
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Subject updated successfully")).toBeVisible();
    await expect(row(page, code("MT")).getByRole("rowheader")).toHaveText(
      name("MT2"),
    );
    expect(await subjectsCoded(code("MT"))).toEqual([
      {
        id: mt?.id,
        name: name("MT2"),
        code: code("MT"),
        category: "OPTIONAL",
        type: "PRACTICAL",
        status: "INACTIVE",
      },
    ]);

    // Cancel goes back to the list and saves nothing.
    await page.goto(`${LIST}/${mt?.id}/edit`);
    await field(page, "name").fill(name("Changed"));
    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
    await expect(row(page, code("MT")).getByRole("rowheader")).toHaveText(
      name("MT2"),
    );
    expect((await subjectsCoded(code("MT")))[0]?.name).toBe(name("MT2"));
  });

  test("unknown and invalid ids show the 404 page", async ({ page }) => {
    await signIn(page, LIST);
    for (const id of ["999999", "abc", "0", "-1"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
      await expect(field(page, "code")).toHaveCount(0);
    }
  });

  test("asks before deleting: Cancel keeps the subject, Delete removes it", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const subject = { name: name("OT"), code: code("OT") };
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this subject?",
    });
    const button = page.getByRole("button", {
      name: `Delete ${rowLabel(subject)}`,
    });

    await button.click();
    await expect(dialog).toContainText(
      `“${rowLabel(subject)}” will be deleted.`,
    );
    await expect(dialog).toContainText("This cannot be undone.");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, code("OT"))).toBeVisible();
    expect(await subjectsCoded(code("OT"))).toHaveLength(1);

    await button.click();
    await confirmDelete(page);
    await expect(toast(page, "Subject deleted successfully")).toBeVisible();
    await expect(row(page, code("OT"))).toHaveCount(0);
    await page.reload();
    await expect(row(page, code("OT"))).toHaveCount(0);
    expect(await subjectsCoded(code("OT"))).toEqual([]);
  });

  test("a subject deleted in another tab can't be updated or deleted again", async ({
    page,
    context,
  }) => {
    await signIn(page, LIST);
    const g1 = { name: name("G1"), code: code("G1") };
    const g2 = { name: name("G2"), code: code("G2") };
    await add(page, g1);
    await add(page, g2);

    await page.getByRole("link", { name: `Edit ${rowLabel(g1)}` }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Subject" }),
    ).toBeVisible();
    const other = await context.newPage();
    await other.goto(LIST);
    await other.getByRole("button", { name: `Delete ${rowLabel(g1)}` }).click();
    await confirmDelete(other);
    await expect(row(other, g1.code)).toHaveCount(0);

    await field(page, "status").selectOption({ label: "Inactive" });
    await submit(page, "Update").click();
    await expect(toast(page, "This subject no longer exists")).toBeVisible();
    await expectPath(page, LIST);
    await expect(row(page, g1.code)).toHaveCount(0);

    // This tab asks to delete G2; the other tab deletes it first.
    await page.getByRole("button", { name: `Delete ${rowLabel(g2)}` }).click();
    await other.reload();
    await other.getByRole("button", { name: `Delete ${rowLabel(g2)}` }).click();
    await confirmDelete(other);
    await confirmDelete(page);
    await expect(toast(page, "This subject no longer exists")).toBeVisible();
    await expect(row(page, g2.code)).toHaveCount(0);
    await other.close();
    expect(await subjectsCoded(code("G"))).toEqual([]);
  });

  test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const missing = Math.max(0, 12 - (await subjectCount()));
    for (let i = 1; i <= missing; i += 1) {
      const suffix = `P${String(i).padStart(2, "0")}`;
      await add(page, { name: name(suffix), code: code(suffix) });
    }
    const total = await subjectCount();
    expect(total).toBeGreaterThan(10);

    await page.goto(LIST);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).getByRole("cell").first();
    await expect(rows).toHaveCount(11);
    await expect(serial(1)).toHaveText("1");
    await expect(serial(10)).toHaveText("10");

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

test.describe("Subject pages: access", () => {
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
    await page.goto(
      `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(NEW)}`,
    );
    await page.locator("#email").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(ACCOUNTS.admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Create Subject" }),
    ).toBeVisible();
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const path of paths) {
        const response = await page.request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(307);
        expect(await response.text()).not.toContain("Enter Code");
        await page.goto(path);
        await expectPath(page, HOME[role].path);
      }
    });
  }
});

/**
 * Deletes this run's subjects through the UI, then checks that none is left.
 * Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${codePrefix}|subjects`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${LIST}?perPage=100`);
    const mine = table(page)
      .getByRole("row")
      .filter({
        has: page.getByRole("cell", { name: new RegExp(`^${codePrefix}-`) }),
      });
    while ((await mine.count()) > 0) {
      const before = await mine.count();
      await mine
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page);
      await expect(mine).toHaveCount(before - 1);
    }
    expect(await subjectsCoded(codePrefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
