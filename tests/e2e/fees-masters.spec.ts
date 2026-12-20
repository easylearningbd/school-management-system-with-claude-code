// Fees, part 2 (A-45 Fees Master list, A-46 add / edit; PRD §4.3 Finance ▸
// Fees, BR-F1, OQ-14), run as the admin against the TEST database: the
// menu, both pages as designed, the three fine types with the live fine,
// a duplicate pair, edit, search, paging, delete, the in-use groups and
// types, the top bar's session, and the teacher and student sent away.
// Its records are the groups "ZZ Test Group" and "ZZ Test Group 2", the
// types "ZZ Test Type" (ZZ-1) and "ZZ Test Type 2" (ZZ-2), and fees masters
// that use only them; the seeded groups and types are only read. Every
// record is made and deleted through the UI (left-overs of a failed run
// first, then this run's at the end, and in afterAll after a failure). The
// database is only read (test-db.ts), to prove what was saved.
import { createHash } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectDashboard,
  expectPath,
  fieldError,
  showPage,
  signInViaApi,
  test,
} from "./support";
import {
  academicSessionId,
  feesGroups,
  feesMasters,
  feesTypes,
  type FeesMasterDbRecord,
} from "./test-db";

const MASTERS = "/admin/fees/masters";
const NEW = `${MASTERS}/new`;
const GROUPS = "/admin/fees/groups";
const TYPES = "/admin/fees/types";

const G1 = "ZZ Test Group";
const G2 = "ZZ Test Group 2";
const T1 = "ZZ Test Type";
const T2 = "ZZ Test Type 2";
const MY_GROUPS = [G1, G2];
const MY_TYPES: [name: string, code: string][] = [
  [T1, "ZZ-1"],
  [T2, "ZZ-2"],
];

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const table = (page: Page) =>
  page.getByRole("table", { name: "Fees Master", exact: true });
const rowsOf = (page: Page) => table(page).locator("tbody tr");
const noData = (page: Page) => page.getByText("No Data Available");
/** The list card's Search, not the top bar's. */
const searchBox = (page: Page) =>
  page.getByRole("searchbox", { name: "Search fees masters" });
/** A fees master's row: its group cell and its type (the row header). */
const masterRow = (page: Page, group: string, type: string) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: group, exact: true }) })
    .filter({ has: page.getByRole("rowheader", { name: type, exact: true }) });
const nameOf = (group: string, type: string) => `${group} – ${type}`;

/** A row's cells as text: SL, Group, Type, …, Status, Action. */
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

/** Reloads the page: what it shows must come from the database. */
async function refresh(page: Page): Promise<void> {
  await page.reload();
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

/** Picks a session in the top-bar switcher and waits for it. */
async function switchSession(page: Page, year: string): Promise<void> {
  await page.getByRole("button", { name: /^Academic session, / }).click();
  await page
    .getByRole("listbox", { name: "Academic session" })
    .getByRole("option", { name: new RegExp(`^Session ${year}`) })
    .click();
  await expect(
    page.getByRole("button", { name: `Academic session, ${year}` }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
}

type Fine =
  | { type: "NONE" }
  | { type: "PERCENTAGE"; percent: string }
  | { type: "FIXED"; amount: string };

type MasterForm = {
  group: string;
  type: string;
  due: string;
  amount: string;
  fine: Fine;
};

async function fillMaster(page: Page, form: MasterForm): Promise<void> {
  await field(page, "feesGroupId").selectOption({ label: form.group });
  await field(page, "feesTypeId").selectOption({ label: form.type });
  await field(page, "dueDate").fill(form.due);
  await field(page, "amount").fill(form.amount);
  await field(page, "fineType").selectOption(form.fine.type);
  if (form.fine.type === "PERCENTAGE") {
    await field(page, "finePercentage").fill(form.fine.percent);
  }
  if (form.fine.type === "FIXED") {
    await field(page, "fineAmount").fill(form.fine.amount);
  }
}

/** Adds a fees master on /new; the list opens with its row. */
async function addMaster(page: Page, form: MasterForm): Promise<void> {
  await open(page, NEW);
  await fillMaster(page, form);
  await button(page, "Submit").click();
  await expect(toast(page, "Fees master created successfully")).toBeVisible();
  await expectPath(page, MASTERS);
  await expect(masterRow(page, form.group, form.type)).toBeVisible();
}

async function deleteMaster(
  page: Page,
  group: string,
  type: string,
): Promise<void> {
  const name = nameOf(group, type);
  await button(page, `Delete ${name}`).click();
  await confirmIn(page, `Delete the fees master “${name}”?`);
  await expect(toast(page, "Fees master deleted successfully")).toBeVisible();
  await expect(masterRow(page, group, type)).toHaveCount(0);
}

/** This spec's fees masters: any that uses one of its groups or types. */
const myMasters = async (): Promise<FeesMasterDbRecord[]> =>
  (await feesMasters()).filter(
    (m) =>
      MY_GROUPS.includes(m.group) || MY_TYPES.some(([name]) => name === m.type),
  );
const myGroups = async () =>
  (await feesGroups()).filter((g) => MY_GROUPS.includes(g.name));
const myTypes = async () =>
  (await feesTypes()).filter((t) => MY_TYPES.some(([name]) => name === t.name));

test.describe("Fees: Master", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    // A failed run may have left this spec's records behind.
    await cleanUp(browser);
  });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("the menu: Finance ▸ Fees ▸ Master opens the list and is current on /new", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    const links = await feesLinks(page);
    await expect(links).toHaveText([
      "Group",
      "Type",
      "Master",
      "Assign",
      "Collect",
    ]);
    await expect(links.nth(2)).toHaveAttribute("href", MASTERS);
    await expect(links.nth(2)).toHaveAttribute("aria-current", "page");
    await expect(links.nth(3)).toHaveAttribute("href", "/admin/fees/assign");
    await expect(links.nth(4)).toHaveAttribute("href", "/admin/fees/collect");

    await open(page, GROUPS);
    await (await feesLinks(page)).nth(2).click();
    await expectPath(page, MASTERS);

    await open(page, NEW);
    await expect((await feesLinks(page)).nth(2)).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("adds this spec's groups and types", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    // Every row on one page: new ones come last (sorted by id).
    await open(page, `${GROUPS}?perPage=100`);
    for (const name of MY_GROUPS) {
      await field(page, "name").fill(name);
      await button(page, "Submit").click();
      await expect(
        toast(page, "Fees group created successfully"),
      ).toBeVisible();
      await expect(
        page.getByRole("rowheader", { name, exact: true }),
      ).toBeVisible();
    }
    await open(page, `${TYPES}?perPage=100`);
    for (const [name, code] of MY_TYPES) {
      await field(page, "name").fill(name);
      await field(page, "code").fill(code);
      await button(page, "Submit").click();
      await expect(toast(page, "Fees type created successfully")).toBeVisible();
      await expect(
        page.getByRole("rowheader", { name, exact: true }),
      ).toBeVisible();
    }
    expect((await myGroups()).map((g) => g.name).sort()).toEqual(MY_GROUPS);
    expect((await myTypes()).map((t) => [t.name, t.code])).toEqual(MY_TYPES);
  });

  test("Fees Master as designed: the list's card and columns, the add form, every required field", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Master",
    );
    await expect(breadcrumb(page)).toHaveText(/^Home\s*Fees Master$/);
    await expect(searchBox(page)).toHaveAttribute("placeholder", "Search");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Group",
      "Type",
      "Due Date",
      "Amount ($)",
      "Fine Type",
      "Percentage",
      "Fine Amount ($)",
      "Status",
      "Action",
    ]);

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await page.waitForLoadState("networkidle");
    await expect(breadcrumb(page)).toHaveText(/^Home\s*Fees Master\s*Add New$/);
    await expect(
      page.getByRole("heading", { level: 2, name: "Fees Master" }),
    ).toBeVisible();
    await expect(
      field(page, "feesGroupId").locator("option").first(),
    ).toHaveText("Select Fees Group");
    // The design's "Select Section" is fixed.
    await expect(
      field(page, "feesTypeId").locator("option").first(),
    ).toHaveText("Select Fees Type");
    // Active groups and types only, the seeded ones among them.
    await expect(
      field(page, "feesGroupId").getByRole("option", { name: "Monthly fees" }),
    ).toHaveCount(1);
    await expect(
      field(page, "feesTypeId").getByRole("option", {
        name: "December tuition",
      }),
    ).toHaveCount(1);
    await expect(field(page, "dueDate")).toHaveAttribute(
      "placeholder",
      "Enter Due Date",
    );
    await expect(field(page, "amount")).toHaveAttribute(
      "placeholder",
      "Enter Amount",
    );
    await expect(field(page, "fineType")).toHaveValue("NONE");
    await expect(field(page, "fineType").locator("option")).toHaveText([
      "None",
      "Percentage",
      "Fixed",
    ]);
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "finePercentage")).toHaveCount(0);
    await expect(field(page, "fineAmount")).toHaveCount(0);
    await expect(button(page, "Submit")).toBeVisible();
    await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      MASTERS,
    );

    // An empty Submit: every required field says so; nothing is saved.
    await button(page, "Submit").click();
    await expect(fieldError(page, "feesGroupId")).toHaveText(
      "Select a fees group",
    );
    await expect(fieldError(page, "feesTypeId")).toHaveText(
      "Select a fees type",
    );
    await expect(fieldError(page, "dueDate")).toHaveText(
      "Due Date is required",
    );
    await expect(fieldError(page, "amount")).toHaveText("Amount is required");
    for (const [amount, message] of [
      ["0", "Amount must be greater than 0"],
      ["12.345", "Amount can have at most 2 decimals"],
      ["1e3", "Amount must be a number"],
    ]) {
      await field(page, "amount").fill(amount);
      await button(page, "Submit").click();
      await expect(fieldError(page, "amount")).toHaveText(message);
    }

    // Fine Type decides the third row; a new type clears the old values.
    await field(page, "fineType").selectOption("PERCENTAGE");
    await expect(page.getByText("Percentage (%)")).toBeVisible();
    await expect(field(page, "finePercentage")).toBeEditable();
    await expect(field(page, "fineAmount")).not.toBeEditable();
    await button(page, "Submit").click();
    await expect(fieldError(page, "finePercentage")).toHaveText(
      "Percentage is required",
    );
    for (const percent of ["0.5", "101"]) {
      await field(page, "finePercentage").fill(percent);
      await button(page, "Submit").click();
      await expect(fieldError(page, "finePercentage")).toHaveText(
        "Percentage must be between 1 and 100",
      );
    }
    await field(page, "fineType").selectOption("FIXED");
    await expect(field(page, "finePercentage")).toHaveCount(0);
    await expect(field(page, "fineAmount")).toBeEditable();
    await expect(field(page, "fineAmount")).toHaveValue("");
    await field(page, "fineAmount").fill("0");
    await button(page, "Submit").click();
    await expect(fieldError(page, "fineAmount")).toHaveText(
      "Fine Amount must be greater than 0",
    );
    await field(page, "fineAmount").fill("5");
    await field(page, "fineType").selectOption("PERCENTAGE");
    await field(page, "fineType").selectOption("FIXED");
    await expect(field(page, "fineAmount")).toHaveValue("");
    await field(page, "fineType").selectOption("NONE");
    await expect(field(page, "finePercentage")).toHaveCount(0);
    await expect(field(page, "fineAmount")).toHaveCount(0);
    expect(await myMasters()).toEqual([]);

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, MASTERS);
  });

  test("adds a percentage fine with its live Fine Amount, a fixed fine, no fine, and refuses a duplicate pair", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);

    // 120 + 10%: the read-only Fine Amount follows as the admin types.
    await open(page, NEW);
    await fillMaster(page, {
      group: G1,
      type: T1,
      due: "2027-01-14",
      amount: "120",
      fine: { type: "PERCENTAGE", percent: "10" },
    });
    await expect(field(page, "fineAmount")).toHaveValue("12.00");
    await field(page, "finePercentage").fill("2.5");
    await expect(field(page, "fineAmount")).toHaveValue("3.00");
    await field(page, "finePercentage").fill("10");
    await expect(field(page, "fineAmount")).toHaveValue("12.00");
    await button(page, "Submit").click();
    await expect(toast(page, "Fees master created successfully")).toBeVisible();
    await expectPath(page, MASTERS);
    await refresh(page);
    expect((await cellsOf(masterRow(page, G1, T1))).slice(1, 9)).toEqual([
      G1,
      T1,
      "14 Jan 2027",
      "120.00",
      "Percentage",
      "10",
      "12.00",
      "Active",
    ]);

    // Fixed 5 on 1200: the amount with its thousands separator.
    await addMaster(page, {
      group: G1,
      type: T2,
      due: "2027-02-10",
      amount: "1200",
      fine: { type: "FIXED", amount: "5" },
    });
    // None: 0 and 0.00.
    await addMaster(page, {
      group: G2,
      type: T1,
      due: "2027-03-01",
      amount: "45.5",
      fine: { type: "NONE" },
    });
    await refresh(page);
    expect((await cellsOf(masterRow(page, G1, T2))).slice(3, 9)).toEqual([
      "10 Feb 2027",
      "1,200.00",
      "Fixed",
      "0",
      "5.00",
      "Active",
    ]);
    expect((await cellsOf(masterRow(page, G2, T1))).slice(3, 9)).toEqual([
      "01 Mar 2027",
      "45.50",
      "None",
      "0",
      "0.00",
      "Active",
    ]);
    // Newest first.
    const types = await table(page).getByRole("rowheader").allInnerTexts();
    const groups = await rowsOf(page)
      .locator("td:nth-child(2)")
      .allInnerTexts();
    expect(
      groups
        .map((group, i) => `${group.trim()}|${types[i]?.trim()}`)
        .filter((pair) => pair.startsWith("ZZ Test")),
    ).toEqual([`${G2}|${T1}`, `${G1}|${T2}`, `${G1}|${T1}`]);

    // What the database holds: exact decimals, the working session.
    const saved = (await myMasters()).map((m) => [
      m.session,
      m.group,
      m.type,
      m.dueDate,
      m.amount,
      m.fineType,
      m.finePercentage,
      m.fineAmount,
      m.status,
    ]);
    expect(saved).toEqual([
      [
        "2026",
        G1,
        T1,
        "2027-01-14",
        "120.00",
        "PERCENTAGE",
        "10.00",
        "12.00",
        "ACTIVE",
      ],
      [
        "2026",
        G1,
        T2,
        "2027-02-10",
        "1200.00",
        "FIXED",
        "0.00",
        "5.00",
        "ACTIVE",
      ],
      ["2026", G2, T1, "2027-03-01", "45.50", "NONE", "0.00", "0.00", "ACTIVE"],
    ]);

    // The same group and type again in this session.
    await open(page, NEW);
    await fillMaster(page, {
      group: G1,
      type: T1,
      due: "2027-05-01",
      amount: "99",
      fine: { type: "NONE" },
    });
    await button(page, "Submit").click();
    await expect(fieldError(page, "feesTypeId")).toHaveText(
      `${G1} + ${T1} already has a fees master in session 2026.`,
    );
    await expectPath(page, NEW);
    expect(await myMasters()).toHaveLength(3);
  });

  test("edit: the saved values prefilled, the menu current, a new Amount works the percentage fine out again", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    await page
      .getByRole("link", { name: `Edit ${nameOf(G1, T1)}`, exact: true })
      .click();
    const id = (await myMasters()).find(
      (m) => m.group === G1 && m.type === T1,
    )?.id;
    await expectPath(page, `${MASTERS}/${id}/edit`);
    await page.waitForLoadState("networkidle");
    await expect(breadcrumb(page)).toHaveText(/^Home\s*Fees Master\s*Edit$/);
    await expect((await feesLinks(page)).nth(2)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      field(page, "feesGroupId").locator("option:checked"),
    ).toHaveText(G1);
    await expect(
      field(page, "feesTypeId").locator("option:checked"),
    ).toHaveText(T1);
    await expect(field(page, "dueDate")).toHaveValue("2027-01-14");
    await expect(field(page, "amount")).toHaveValue("120.00");
    await expect(field(page, "fineType")).toHaveValue("PERCENTAGE");
    await expect(field(page, "finePercentage")).toHaveValue("10");
    await expect(field(page, "fineAmount")).toHaveValue("12.00");
    await expect(field(page, "status")).toHaveValue("ACTIVE");

    await field(page, "amount").fill("150");
    await expect(field(page, "fineAmount")).toHaveValue("15.00");
    await button(page, "Update").click();
    await expect(toast(page, "Fees master updated successfully")).toBeVisible();
    await expectPath(page, MASTERS);
    await refresh(page);
    expect((await cellsOf(masterRow(page, G1, T1))).slice(4, 8)).toEqual([
      "150.00",
      "Percentage",
      "10",
      "15.00",
    ]);
    expect((await myMasters()).find((m) => m.id === id)).toMatchObject({
      amount: "150.00",
      finePercentage: "10.00",
      fineAmount: "15.00",
    });

    // An unknown id is a 404.
    await open(page, `${MASTERS}/999999999/edit`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });

  test("search by group and by type, rows per page, and No Data Available", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    const search = searchBox(page);

    // A group's name, matched whole: only that group's fees master.
    await search.fill(G2);
    await expectPath(page, `${MASTERS}?q=ZZ+Test+Group+2`);
    await expect(rowsOf(page)).toHaveCount(1);
    await expect(masterRow(page, G2, T1)).toBeVisible();
    await refresh(page);
    await expect(search).toHaveValue(G2);
    await expect(rowsOf(page)).toHaveCount(1);
    await expect(masterRow(page, G2, T1)).toBeVisible();

    // A type's name, in any case and spacing.
    await search.fill("  zz test   TYPE 2 ");
    await expect(masterRow(page, G1, T2)).toBeVisible();
    await expect(rowsOf(page)).toHaveCount(1);

    // A part of a name: "ZZ Test Group" is in both groups' names.
    await search.fill(G1);
    await expect(rowsOf(page)).toHaveCount(3);

    await search.fill("no such fee anywhere");
    await expect(noData(page)).toBeVisible();
    await expect(rowsOf(page).filter({ hasText: "ZZ Test" })).toHaveCount(0);
    await refresh(page);
    await expect(noData(page)).toBeVisible();

    // Rows per page: Show [10] Per Page, kept in the URL.
    await open(page, MASTERS);
    const perPage = page.getByRole("combobox", { name: "Rows per page" });
    await expect(perPage).toHaveValue("10");
    await perPage.selectOption("25");
    await expectPath(page, `${MASTERS}?perPage=25`);
    await refresh(page);
    await expect(perPage).toHaveValue("25");
    const total = (await feesMasters()).filter((m) => m.session === "2026");
    await expect(rowsOf(page)).toHaveCount(Math.min(total.length, 25));
  });

  test("the top bar's session: each session lists only its own fees masters; the same pair is allowed in another", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    const id2026 = (await myMasters()).find(
      (m) => m.group === G1 && m.type === T1,
    )?.id;
    await switchSession(page, "2025");
    await expect(masterRow(page, G1, T1)).toHaveCount(0);
    await expect(masterRow(page, G2, T1)).toHaveCount(0);

    // The pair 2026 has, again in 2025.
    await addMaster(page, {
      group: G1,
      type: T1,
      due: "2026-02-01",
      amount: "100",
      fine: { type: "FIXED", amount: "2.5" },
    });
    await refresh(page);
    expect((await cellsOf(masterRow(page, G1, T1))).slice(3, 8)).toEqual([
      "01 Feb 2026",
      "100.00",
      "Fixed",
      "0",
      "2.50",
    ]);
    await expect(masterRow(page, G1, T2)).toHaveCount(0);
    expect(
      (await myMasters())
        .filter((m) => m.group === G1 && m.type === T1)
        .map((m) => m.session)
        .sort(),
    ).toEqual(["2025", "2026"]);

    // 2026's fees master is not 2025's: its edit page is a 404.
    await open(page, `${MASTERS}/${id2026}/edit`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();

    // Back in 2026: its three, and not 2025's.
    await open(page, MASTERS);
    await switchSession(page, "2026");
    await expect(masterRow(page, G1, T1)).toHaveCount(1);
    await expect(masterRow(page, G1, T1)).toContainText("14 Jan 2027");
    await expect(masterRow(page, G1, T2)).toHaveCount(1);
    await expect(masterRow(page, G2, T1)).toHaveCount(1);
    await expect(table(page).getByText("01 Feb 2026")).toHaveCount(0);

    // 2025's is deleted in 2025.
    await switchSession(page, "2025");
    await deleteMaster(page, G1, T1);
    await refresh(page);
    await expect(masterRow(page, G1, T1)).toHaveCount(0);
    expect((await myMasters()).filter((m) => m.session === "2025")).toEqual([]);
    await switchSession(page, "2026");
    await expect(masterRow(page, G1, T1)).toHaveCount(1);
  });

  test("delete a fees master; a group or type a fees master uses can't be deleted", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    await deleteMaster(page, G2, T1);
    await refresh(page);
    await expect(masterRow(page, G2, T1)).toHaveCount(0);
    expect(
      (await myMasters()).map((m) => `${m.group}|${m.type}`).sort(),
    ).toEqual([`${G1}|${T1}`, `${G1}|${T2}`]);

    await open(page, `${GROUPS}?perPage=100`);
    await button(page, `Delete ${G1}`).click();
    await confirmIn(page, "Delete this fees group?");
    await expect(
      toast(
        page,
        "This fees group is used by fees masters and can't be deleted.",
      ),
    ).toBeVisible();
    await refresh(page);
    await expect(
      page.getByRole("rowheader", { name: G1, exact: true }),
    ).toHaveCount(1);

    await open(page, `${TYPES}?perPage=100`);
    await button(page, `Delete ${T2}`).click();
    await confirmIn(page, "Delete this fees type?");
    await expect(
      toast(
        page,
        "This fees type is used by fees masters and can't be deleted.",
      ),
    ).toBeVisible();
    await refresh(page);
    await expect(
      page.getByRole("rowheader", { name: T2, exact: true }),
    ).toHaveCount(1);
    expect(await myGroups()).toHaveLength(2);
    expect(await myTypes()).toHaveLength(2);
  });

  test("a teacher and a student are sent to their own dashboards", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    for (const path of [MASTERS, NEW]) {
      await showPage(page, path);
      await expectDashboard(page, "teacher", ACCOUNTS.teacher);
    }
    await page.context().clearCookies();
    await signInViaApi(page, ACCOUNTS.student);
    await showPage(page, MASTERS);
    await expectDashboard(page, "student", ACCOUNTS.student);
  });

  test("cleans up: the fees masters, then the types and groups, through the UI", async ({
    browser,
  }) => {
    await cleanUp(browser);
    expect(await myMasters()).toEqual([]);
    expect(await myTypes()).toEqual([]);
    expect(await myGroups()).toEqual([]);
  });
});

/**
 * Deletes this spec's records through the UI: its fees masters in each
 * session (the working session chosen by its cookie), then its types and
 * groups. Records it did not make are never touched.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256")
    .update(`${process.env.E2E_RUN_ID ?? ""}|fees-masters|cleanup`)
    .digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const masters = await myMasters();
    for (const session of [...new Set(masters.map((m) => m.session))]) {
      await context.addCookies([
        {
          name: "working_session",
          value: String(await academicSessionId(session)),
          url: process.env.BETTER_AUTH_URL ?? "http://localhost:3100",
        },
      ]);
      await open(page, `${MASTERS}?perPage=100`);
      for (const m of masters.filter((row) => row.session === session)) {
        await deleteMaster(page, m.group, m.type);
      }
    }
    expect(await myMasters()).toEqual([]);

    const types = await myTypes();
    if (types.length > 0) {
      await open(page, `${TYPES}?perPage=100`);
      for (const { name } of types) {
        await button(page, `Delete ${name}`).click();
        await confirmIn(page, "Delete this fees type?");
        await expect(
          toast(page, "Fees type deleted successfully"),
        ).toBeVisible();
        await expect(
          page.getByRole("rowheader", { name, exact: true }),
        ).toHaveCount(0);
      }
    }
    const groups = await myGroups();
    if (groups.length > 0) {
      await open(page, `${GROUPS}?perPage=100`);
      for (const { name } of groups) {
        await button(page, `Delete ${name}`).click();
        await confirmIn(page, "Delete this fees group?");
        await expect(
          toast(page, "Fees group deleted successfully"),
        ).toBeVisible();
        await expect(
          page.getByRole("rowheader", { name, exact: true }),
        ).toHaveCount(0);
      }
    }
    expect(await myTypes()).toEqual([]);
    expect(await myGroups()).toEqual([]);
  } finally {
    await context.close();
  }
}
