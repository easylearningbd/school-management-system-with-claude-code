// Fees, part 1 (A-43 Fees Group, A-44 Fees Type; PRD §4.3 Finance ▸ Fees),
// run as the admin against the TEST database: the menu, both pages as
// designed, add / edit / cancel / duplicate / delete, paging, and the
// teacher and student sent away. Its records are this run's only, named
// "ZZ Test Group <run> …" and "ZZ Test Type <run> …"; the seeded groups and
// types are only read. Every record is deleted through the UI, at the end
// of its test or, after a failure, in afterAll. The database is only read
// (test-db.ts), to prove what was saved.
import { createHash } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  fieldError,
  HOME,
  showPage,
  signInViaApi,
  test,
} from "./support";
import { feesGroups, feesTypes } from "./test-db";

const GROUPS = "/admin/fees/groups";
const TYPES = "/admin/fees/types";

const RUN = process.env.E2E_RUN_ID ?? "";
const GROUP = `ZZ Test Group ${RUN}`;
const TYPE = `ZZ Test Type ${RUN}`;
const CODE = `zz-1-${RUN}`;
const SAVED_CODE = CODE.toUpperCase();

// The base seed (prisma/seed-fees.ts), in its order.
const SEEDED_GROUPS = [
  "Admission Application Fee",
  "Admission Processing Fee",
  "Registration & Assessment Fee",
  "Entrance Exam Fee",
  "New Student Enrollment Fee",
  "Monthly fees",
  "Exam fees",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SEEDED_TYPES: [name: string, code: string][] = [
  ["Admission fee", "ADM"],
  ...MONTHS.map((month): [string, string] => [
    `${month} tuition`,
    `TUI-${month.slice(0, 3).toUpperCase()}`,
  ]),
  ["First term exam fee", "EXM-1"],
  ["Mid term exam fee", "EXM-2"],
  ["Final exam fee", "EXM-3"],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const formTitle = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^(Add|Edit) Fees / });
const table = (page: Page, title: "Fees Group" | "Fees Type") =>
  page.getByRole("table", { name: title, exact: true });
const rowsOf = (page: Page, title: "Fees Group" | "Fees Type") =>
  table(page, title).locator("tbody tr");
/** A group's row: its name, then the "Admission" tag when it has one. */
const groupRow = (page: Page, name: string) =>
  table(page, "Fees Group")
    .getByRole("row")
    .filter({
      has: page
        .getByRole("rowheader")
        .filter({ hasText: new RegExp(`^${escape(name)}\\s*(Admission)?$`) }),
    });
const typeRow = (page: Page, name: string) =>
  table(page, "Fees Type")
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });

/** A row's cells as text: SL, Name, …, Status, Action. */
async function cellsOf(row: Locator): Promise<string[]> {
  return (await row.locator("th, td").allInnerTexts()).map((text) =>
    text.replace(/\s+/g, " ").trim(),
  );
}

/** Opens `path` and lets the page hydrate before anything is clicked. */
async function open(page: Page, path?: string): Promise<void> {
  await showPage(page, path);
  await page.waitForLoadState("networkidle");
}

async function confirmIn(page: Page, title: string): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

/** The open Fees group's links, unavailable ones included (role="link"). */
async function feesLinks(page: Page): Promise<Locator> {
  const toggle = nav(page).getByRole("button", { name: "Fees", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const id = await toggle.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}

async function addGroup(page: Page, name: string): Promise<void> {
  await field(page, "name").fill(name);
  await button(page, "Submit").click();
  await expect(toast(page, "Fees group created successfully")).toBeVisible();
  await expect(groupRow(page, name)).toBeVisible();
}

async function deleteGroup(page: Page, name: string): Promise<void> {
  await button(page, `Delete ${name}`).click();
  await confirmIn(page, "Delete this fees group?");
  await expect(toast(page, "Fees group deleted successfully")).toBeVisible();
  await expect(groupRow(page, name)).toHaveCount(0);
}

async function deleteType(page: Page, name: string): Promise<void> {
  await button(page, `Delete ${name}`).click();
  await confirmIn(page, "Delete this fees type?");
  await expect(toast(page, "Fees type deleted successfully")).toBeVisible();
  await expect(typeRow(page, name)).toHaveCount(0);
}

const myGroups = async () =>
  (await feesGroups()).filter((g) => g.name.startsWith(GROUP));
const myTypes = async () =>
  (await feesTypes()).filter((t) => t.name.startsWith(TYPE));

test.describe("Fees: Group and Type", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("the menu: Finance ▸ Fees ▸ Group, Type, Master, Assign, then Collect unavailable", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, GROUPS);
    const links = await feesLinks(page);
    await expect(links).toHaveText([
      "Group",
      "Type",
      "Master",
      "Assign",
      "Collect",
    ]);
    await expect(links.nth(0)).toHaveAttribute("href", GROUPS);
    await expect(links.nth(0)).toHaveAttribute("aria-current", "page");
    await expect(links.nth(1)).toHaveAttribute("href", TYPES);
    await expect(links.nth(1)).not.toHaveAttribute("aria-current", /.*/);
    await expect(links.nth(2)).toHaveAttribute("href", "/admin/fees/masters");
    await expect(links.nth(3)).toHaveAttribute("href", "/admin/fees/assign");
    await expect(links.nth(4)).toHaveAttribute("aria-disabled", "true");
    await expect(links.nth(4)).toHaveAttribute("title", "Not available yet");
    await expect(links.nth(4)).not.toHaveAttribute("href", /.*/);
    // No Due fees and no Discount items anywhere in the admin's menu.
    await expect(nav(page).getByText(/due fees|discount/i)).toHaveCount(0);

    await links.nth(1).click();
    await expectPath(page, TYPES);
    const onTypes = await feesLinks(page);
    await expect(onTypes.nth(1)).toHaveAttribute("aria-current", "page");
    await expect(onTypes.nth(0)).not.toHaveAttribute("aria-current", /.*/);
  });

  test("Fees Group as designed: the seeded rows in order, the form and the table", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${GROUPS}?perPage=100`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Group",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Group/);
    await expect(formTitle(page)).toHaveText("Add Fees Group");

    // Name, Status, Description, Online Admission Fees ☐ Yes.
    const form = page.getByRole("form", { name: "Add Fees Group" });
    await expect
      .poll(() =>
        form
          .locator("input, select, textarea")
          .evaluateAll((els) => els.map((el) => el.id)),
      )
      .toEqual(["name", "status", "description", "isOnlineAdmissionFee"]);
    await expect(field(page, "name")).toHaveAttribute(
      "placeholder",
      "Enter Name",
    );
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "description")).toHaveAttribute(
      "placeholder",
      "Enter Description",
    );
    const fieldset = form.getByRole("group", { name: "Online Admission Fees" });
    await expect(
      fieldset.getByRole("checkbox", { name: "Yes" }),
    ).not.toBeChecked();
    await expect(button(page, "Submit")).toBeVisible();
    await expect(button(page, "Cancel")).toHaveCount(0);

    await expect(
      table(page, "Fees Group").getByRole("columnheader"),
    ).toHaveText(["SL", "Name", "Description", "Status", "Action"]);

    // The seeded groups, in the seed's order, the first five tagged.
    const names = await table(page, "Fees Group")
      .getByRole("rowheader")
      .allInnerTexts();
    const seeded = names
      .map((text) => text.replace(/\s*Admission$/, "").trim())
      .filter((name) => SEEDED_GROUPS.includes(name));
    expect(seeded).toEqual(SEEDED_GROUPS);
    for (const name of SEEDED_GROUPS) {
      await expect(
        groupRow(page, name).getByText("Admission", { exact: true }),
      ).toHaveCount(SEEDED_GROUPS.indexOf(name) < 5 ? 1 : 0);
    }
    expect((await cellsOf(groupRow(page, "Monthly fees"))).slice(1, 4)).toEqual(
      ["Monthly fees", "Monthly tuition fees", "Active"],
    );
  });

  test("Fees Group: required name, add with Online Admission Fees, edit and cancel, a duplicate, delete", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${GROUPS}?perPage=100`);

    // An empty Submit.
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");
    expect(await myGroups()).toEqual([]);

    // Add with Yes ticked: the Admission tag.
    await field(page, "name").fill(GROUP);
    await field(page, "description").fill("Paid with the online form");
    await page.getByRole("checkbox", { name: "Yes" }).check();
    await button(page, "Submit").click();
    await expect(toast(page, "Fees group created successfully")).toBeVisible();
    const row = groupRow(page, GROUP);
    await expect(row.getByText("Admission", { exact: true })).toBeVisible();
    // The form is ready for the next group.
    await expect(field(page, "name")).toHaveValue("");
    await expect(page.getByRole("checkbox", { name: "Yes" })).not.toBeChecked();
    await open(page);
    expect((await cellsOf(groupRow(page, GROUP))).slice(1, 4)).toEqual([
      `${GROUP} Admission`,
      "Paid with the online form",
      "Active",
    ]);
    expect(await myGroups()).toMatchObject([
      {
        name: GROUP,
        description: "Paid with the online form",
        isOnlineAdmissionFee: true,
        status: "ACTIVE",
      },
    ]);

    // Edit: the form says so and Cancel goes back to Add.
    await button(page, `Edit ${GROUP}`).click();
    await expect(formTitle(page)).toHaveText("Edit Fees Group");
    await expect(field(page, "name")).toHaveValue(GROUP);
    await expect(page.getByRole("checkbox", { name: "Yes" })).toBeChecked();
    await button(page, "Cancel").click();
    await expect(formTitle(page)).toHaveText("Add Fees Group");
    await expect(field(page, "name")).toHaveValue("");

    // Edit and save: untick, a new description, Inactive.
    await button(page, `Edit ${GROUP}`).click();
    await expect(formTitle(page)).toHaveText("Edit Fees Group");
    await page.getByRole("checkbox", { name: "Yes" }).uncheck();
    await field(page, "description").fill("Monthly bus fee");
    await field(page, "status").selectOption("INACTIVE");
    await button(page, "Update").click();
    await expect(toast(page, "Fees group updated successfully")).toBeVisible();
    await expect(formTitle(page)).toHaveText("Add Fees Group");
    await expect(
      groupRow(page, GROUP).getByText("Admission", { exact: true }),
    ).toHaveCount(0);
    await open(page);
    expect((await cellsOf(groupRow(page, GROUP))).slice(1, 4)).toEqual([
      GROUP,
      "Monthly bus fee",
      "Inactive",
    ]);
    expect(await myGroups()).toMatchObject([
      {
        name: GROUP,
        description: "Monthly bus fee",
        isOnlineAdmissionFee: false,
        status: "INACTIVE",
      },
    ]);

    // The same name in another case and spacing.
    await field(page, "name").fill(`  ${GROUP.toUpperCase()} `);
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText(
      "A fees group with this name already exists",
    );
    // A seeded name too.
    await field(page, "name").fill("monthly FEES");
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText(
      "A fees group with this name already exists",
    );
    expect(await myGroups()).toHaveLength(1);

    // A group with no description shows "—"; delete it.
    const temp = `${GROUP} Temp`;
    await addGroup(page, temp);
    expect((await cellsOf(groupRow(page, temp))).slice(1, 4)).toEqual([
      temp,
      "—",
      "Active",
    ]);
    await button(page, `Delete ${temp}`).click();
    const confirm = page.getByRole("alertdialog", {
      name: "Delete this fees group?",
    });
    await expect(confirm).toContainText(`“${temp}” will be deleted.`);
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Fees group deleted successfully")).toBeVisible();
    await expect(groupRow(page, temp)).toHaveCount(0);
    await open(page);
    await expect(groupRow(page, temp)).toHaveCount(0);
    expect((await myGroups()).map((g) => g.name)).toEqual([GROUP]);
  });

  test("Fees Group pages through the list: Show [10] Per Page and the page buttons", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${GROUPS}?perPage=100`);
    // Enough rows for a second page of 10. Only test rows are added.
    const extra: string[] = [];
    const missing = Math.max(0, 11 - (await feesGroups()).length);
    for (let i = 1; i <= missing; i += 1) {
      const name = `${GROUP} P${String(i).padStart(2, "0")}`;
      await addGroup(page, name);
      extra.push(name);
    }
    const total = (await feesGroups()).length;
    expect(total).toBeGreaterThanOrEqual(11);

    await open(page, GROUPS);
    const rows = rowsOf(page, "Fees Group");
    await expect(rows).toHaveCount(10);
    await expect(rows.first().locator("td").first()).toHaveText("1");
    await page.getByRole("link", { name: "Page 2" }).click();
    await expectPath(page, `${GROUPS}?page=2`);
    await expect(rows.first().locator("td").first()).toHaveText("11");
    await expect(page.getByRole("link", { name: "Page 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("25");
    await expectPath(page, `${GROUPS}?perPage=25`);
    await expect(rows).toHaveCount(Math.min(total, 25));
    await open(page);
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("25");

    await open(page, `${GROUPS}?perPage=100`);
    for (const name of extra) await deleteGroup(page, name);
  });

  test("Fees Type as designed: the seeded rows in order, the form and the table", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${TYPES}?perPage=100`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Type",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Type/);
    await expect(formTitle(page)).toHaveText("Add Fees Type");

    // Name, Code, Description, Status.
    const form = page.getByRole("form", { name: "Add Fees Type" });
    await expect
      .poll(() =>
        form
          .locator("input, select, textarea")
          .evaluateAll((els) => els.map((el) => el.id)),
      )
      .toEqual(["name", "code", "description", "status"]);
    await expect(field(page, "code")).toHaveAttribute(
      "placeholder",
      "Enter Code",
    );
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(table(page, "Fees Type").getByRole("columnheader")).toHaveText(
      ["SL", "Name", "Code", "Description", "Status", "Action"],
    );

    // The seeded types, in the seed's order, with their codes.
    const seededNames = SEEDED_TYPES.map(([name]) => name);
    const names = (
      await table(page, "Fees Type").getByRole("rowheader").allInnerTexts()
    ).map((text) => text.trim());
    expect(names.filter((name) => seededNames.includes(name))).toEqual(
      seededNames,
    );
    for (const [name, code] of [SEEDED_TYPES[0], SEEDED_TYPES[1]]) {
      expect((await cellsOf(typeRow(page, name))).slice(1, 3)).toEqual([
        name,
        code,
      ]);
    }
    expect(
      (await cellsOf(typeRow(page, "Final exam fee"))).slice(1, 5),
    ).toEqual([
      "Final exam fee",
      "EXM-3",
      "Final exam fee, payable before the exam starts.",
      "Active",
    ]);

    // 16 seeded types and more: a second page of 10.
    await open(page, TYPES);
    await expect(rowsOf(page, "Fees Type")).toHaveCount(10);
    await page.getByRole("link", { name: "Next page" }).click();
    await expectPath(page, `${TYPES}?page=2`);
    await expect(
      rowsOf(page, "Fees Type").first().locator("td").first(),
    ).toHaveText("11");
  });

  test("Fees Type: a code saved in upper case, no code shown as —, a duplicate code, edit, delete", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${TYPES}?perPage=100`);

    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");

    // " zz-1-<run> " is saved as "ZZ-1-<RUN>".
    await field(page, "name").fill(TYPE);
    await field(page, "code").fill(` ${CODE} `);
    await button(page, "Submit").click();
    await expect(toast(page, "Fees type created successfully")).toBeVisible();
    await expect(field(page, "code")).toHaveValue("");
    await open(page);
    expect((await cellsOf(typeRow(page, TYPE))).slice(1, 5)).toEqual([
      TYPE,
      SAVED_CODE,
      "—",
      "Active",
    ]);

    // Two types with no code: both allowed, both shown as "—".
    const noCode = [`${TYPE} No Code 1`, `${TYPE} No Code 2`];
    for (const name of noCode) {
      await field(page, "name").fill(name);
      await button(page, "Submit").click();
      await expect(toast(page, "Fees type created successfully")).toBeVisible();
      await expect(typeRow(page, name).getByRole("cell").nth(1)).toHaveText(
        "—",
      );
    }

    // A code that isn't letters, numbers and hyphens; then the same code in
    // lower case, and a seeded code.
    await field(page, "name").fill(`${TYPE} Other`);
    await field(page, "code").fill("zz 1");
    await button(page, "Submit").click();
    await expect(fieldError(page, "code")).toHaveText(
      "Code can only use letters, numbers and hyphens",
    );
    await field(page, "code").fill("Z".repeat(21));
    await button(page, "Submit").click();
    await expect(fieldError(page, "code")).toHaveText(
      "Code must be 20 characters or less",
    );
    await field(page, "code").fill(CODE.toLowerCase());
    await button(page, "Submit").click();
    await expect(fieldError(page, "code")).toHaveText(
      "A fees type with this code already exists",
    );
    await field(page, "code").fill("tui-jan");
    await button(page, "Submit").click();
    await expect(fieldError(page, "code")).toHaveText(
      "A fees type with this code already exists",
    );
    // A duplicate name and code are named together.
    await field(page, "name").fill(TYPE.toLowerCase());
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText(
      "A fees type with this name already exists",
    );
    await expect(fieldError(page, "code")).toHaveText(
      "A fees type with this code already exists",
    );
    expect((await myTypes()).map((t) => [t.name, t.code]).sort()).toEqual(
      [
        [TYPE, SAVED_CODE],
        [noCode[0], null],
        [noCode[1], null],
      ].sort(),
    );

    // Edit: the form says so, Cancel goes back; then save a new description
    // and clear the code.
    await field(page, "name").fill("");
    await field(page, "code").fill("");
    await button(page, `Edit ${TYPE}`).click();
    await expect(formTitle(page)).toHaveText("Edit Fees Type");
    await expect(field(page, "code")).toHaveValue(SAVED_CODE);
    await button(page, "Cancel").click();
    await expect(formTitle(page)).toHaveText("Add Fees Type");
    await button(page, `Edit ${TYPE}`).click();
    await field(page, "description").fill("Paid at the start of the year");
    await field(page, "code").fill("");
    await button(page, "Update").click();
    await expect(toast(page, "Fees type updated successfully")).toBeVisible();
    await expect(formTitle(page)).toHaveText("Add Fees Type");
    await open(page);
    expect((await cellsOf(typeRow(page, TYPE))).slice(1, 5)).toEqual([
      TYPE,
      "—",
      "Paid at the start of the year",
      "Active",
    ]);
    expect((await myTypes()).find((t) => t.name === TYPE)).toMatchObject({
      code: null,
      description: "Paid at the start of the year",
    });

    // Delete all three; refreshed, they are gone.
    for (const name of [TYPE, ...noCode]) await deleteType(page, name);
    await open(page);
    for (const name of [TYPE, ...noCode]) {
      await expect(typeRow(page, name)).toHaveCount(0);
    }
    expect(await myTypes()).toEqual([]);
  });

  for (const role of ["teacher", "student"] as const) {
    test(`a ${role} is sent to their own dashboard from both pages`, async ({
      page,
    }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const path of [GROUPS, TYPES]) {
        const response = await page.request.get(path, { maxRedirects: 0 });
        expect(response.status()).toBe(307);
        expect(await response.text()).not.toContain("Add Fees");
        await page.goto(path);
        await expectPath(page, HOME[role].path);
      }
    });
  }
});

/**
 * Deletes this run's groups and types through the UI, then checks none is
 * left. Runs after the tests, even when one failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${RUN}|fees|cleanup`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const groups = await myGroups();
    if (groups.length > 0) {
      await open(page, `${GROUPS}?perPage=100`);
      for (const { name } of groups) await deleteGroup(page, name);
    }
    const types = await myTypes();
    if (types.length > 0) {
      await open(page, `${TYPES}?perPage=100`);
      for (const { name } of types) await deleteType(page, name);
    }
    expect(await myGroups()).toEqual([]);
    expect(await myTypes()).toEqual([]);
  } finally {
    await context.close();
  }
}
