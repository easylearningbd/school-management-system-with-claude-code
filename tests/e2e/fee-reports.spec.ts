// Admin fee reports (PRD §4.3 Reports ▸ Report): A-60 Due Fees
// /admin/reports/due-fees (BR-F5) and A-61 Fees Collection
// /admin/reports/fees-collection, run as the admin against the TEST
// database. They read the fees, payments and logins fees-collect.spec.ts
// left in this run (fees-collect-data.ts): its class and section, ZZ
// Student 1 and 2, ZZ Fee 1–3 and their payments (one reverted). Nothing
// is added, changed or deleted; the database is only read (test-db.ts) to
// count what an unfiltered report must list. Runs after fees-collect.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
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
  type Account,
} from "./support";
import {
  ADMISSION,
  CLASS,
  CLASS_SECTION,
  FEE_1,
  FEE_2,
  FEE_3,
  GROUP,
  type Kid,
  nameOf,
  ONLINE_REFERENCE,
  RUN,
  S1,
  S2,
  SEC_A,
  studentAccount,
  TEACHER_ACCOUNT,
} from "./fees-collect-data";
import { activePaymentCount, dueFeeCount, studentsAdmitted } from "./test-db";

const DUE_FEES = "/admin/reports/due-fees";
const FEES_COLLECTION = "/admin/reports/fees-collection";
const STUDENTS = "/admin/students";

/** The school's date `days` from today ("2026-12-19"), in its time zone. */
function schoolDay(days: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + days * 86_400_000));
}
const TODAY = schoolDay(0);
/** Fees Collection's default From: the 1st of this month. */
const MONTH_START = `${TODAY.slice(0, 8)}01`;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** "2026-12-20" as the sheets show it: "20 Dec 2026". */
function dayText(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** A URL that ends with `text` (the path, or the last of the query). */
const endsWith = (text: string) =>
  new RegExp(`${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const dueTable = (page: Page) =>
  page.getByRole("table", { name: "Due fees", exact: true });
const collectionTable = (page: Page) =>
  page.getByRole("table", { name: "Fees collection", exact: true });
const methodTable = (page: Page) =>
  page.getByRole("table", { name: "By payment method", exact: true });
/**
 * The sheet's header shown (the screen's, or the print copy's), by its
 * title in capitals: not the card's own header ("Due Fees").
 */
const sheetHeader = (page: Page, title: string) =>
  page
    .locator("header")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .filter({ visible: true });
/** A date box of Fees Collection's Date cell, not its calendar button. */
const dateBox = (page: Page, name: "From date" | "To date") =>
  page.getByRole("textbox", { name, exact: true });
/** The Filtering card's labels: its fields' and the Date cell's legend. */
const filterLabels = (page: Page) =>
  page.getByRole("form", { name: "Filtering" }).locator("label, legend");
const summary = (page: Page) =>
  page.locator('dl[aria-label="Summary"]').filter({ visible: true });
const noData = (page: Page) =>
  page.getByText("No Data Available").filter({ visible: true });

/** A row's cells as text, the row header included. */
async function cellsOf(row: Locator): Promise<string[]> {
  return (await row.locator("th, td").allInnerTexts()).map((text) =>
    text.replace(/\s+/g, " ").trim(),
  );
}

/** A table's body rows as text, once there are `count` of them. */
async function rowsOf(table: Locator, count: number): Promise<string[][]> {
  const body = table.locator("tbody tr");
  await expect(body).toHaveCount(count);
  const rows: string[][] = [];
  for (let i = 0; i < count; i += 1) rows.push(await cellsOf(body.nth(i)));
  return rows;
}

/** Opens `path` and lets the page hydrate before anything is clicked. */
async function open(page: Page, path?: string): Promise<void> {
  await showPage(page, path);
  await page.waitForLoadState("networkidle");
}

/** The open Report group's links. */
async function reportLinks(page: Page): Promise<Locator> {
  const toggle = nav(page).getByRole("button", { name: "Report", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const id = await toggle.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|fee-reports|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

async function studentId(s: Kid): Promise<number> {
  const record = (await studentsAdmitted(ADMISSION)).find(
    (r) => r.admissionNo === s.admissionNo,
  );
  if (!record) throw new Error(`no student ${s.admissionNo}`);
  return record.id;
}

/** How many pages a saved PDF has (its /Type /Page objects). */
function pdfPageCount(bytes: Buffer): number {
  return (bytes.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) ?? [])
    .length;
}

/** The run's class and section in the Filtering card. */
async function chooseClassSection(page: Page): Promise<void> {
  await field(page, "class").selectOption({ label: CLASS });
  await field(page, "section").selectOption({ label: SEC_A });
}

// The run's due fees: student 1's Fee 2 (its payment reverted) and
// student 2's Fee 2 and Fee 3, all due the day before, with today's fines.
const RUN_DUE_ROWS = [
  [nameOf(S1), S1.admissionNo, CLASS_SECTION, FEE_2, "45.00 + 1.13"],
  [nameOf(S2), S2.admissionNo, CLASS_SECTION, FEE_2, "45.00 + 1.13"],
  [nameOf(S2), S2.admissionNo, CLASS_SECTION, FEE_3, "60.00 + 5.00"],
];

test.describe("Reports: Due Fees", () => {
  test("the menu: Reports ▸ Report ▸ Due Fees, Fees Collection, open with the page current", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, DUE_FEES);
    const links = await reportLinks(page);
    await expect(links).toHaveText(["Due Fees", "Fees Collection"]);
    await expect(links.nth(0)).toHaveAttribute("aria-current", "page");
    await expect(links.nth(1)).not.toHaveAttribute("aria-current", /.*/);
    // The Reports section comes right after Finance.
    await expect(nav(page)).toContainText(/Finance[\s\S]*Reports[\s\S]*Staff/);

    await links.nth(1).click();
    await expectPath(page, FEES_COLLECTION);
    const onCollection = await reportLinks(page);
    await expect(onCollection.nth(1)).toHaveAttribute("aria-current", "page");
    await expect(onCollection.nth(0)).not.toHaveAttribute("aria-current", /.*/);
  });

  test("as designed, with no filter: every overdue unpaid fee of the session, the run's among them", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, DUE_FEES);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Due Fees",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Due Fees/);
    await expect(filterLabels(page)).toHaveText([
      "Class",
      "Section",
      "Select Fees Type",
    ]);
    await expect(field(page, "class")).toHaveValue("");
    await expect(field(page, "section")).toBeDisabled();
    await expect(field(page, "type")).toHaveValue("");
    await expect(button(page, "Reset")).toBeVisible();
    await expect(button(page, "Search")).toBeVisible();
    await expect(button(page, "Print Now")).toBeVisible();
    await expect(button(page, "Pdf Download")).toBeVisible();

    const table = dueTable(page);
    await expect(table.getByRole("columnheader")).toHaveText([
      "#",
      "Name",
      "Admission No",
      "Class (Section)",
      "Fees Type",
      "Amount ($)",
    ]);
    const count = await dueFeeCount(GROUP, TODAY);
    const header = sheetHeader(page, "DUE FEES");
    await expect(header).toContainText("Class: All");
    await expect(header).toContainText("Fees Type: All");
    await expect(header).toContainText(`Total Records: ${count}`);
    await expect(header).toContainText("Printed At: ");
    // The run's three, in order (by class, section, student, due date).
    const runRows = (await rowsOf(table, count))
      .filter((row) => row[3] === CLASS_SECTION)
      .map((row) => row.slice(1));
    expect(runRows).toEqual(RUN_DUE_ROWS);
  });

  test("filtered by class, section and fees type: the matching rows, the red fine, the summary; Reset clears them", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, DUE_FEES);
    await chooseClassSection(page);
    await button(page, "Search").click();
    await expect(page).toHaveURL(/\?class=\d+&section=\d+$/);
    const table = dueTable(page);
    expect(await rowsOf(table, 3)).toEqual(
      RUN_DUE_ROWS.map((row, index) => [String(index + 1), ...row]),
    );
    const header = sheetHeader(page, "DUE FEES");
    await expect(header).toContainText(`Class: ${CLASS_SECTION}`);
    await expect(header).toContainText("Total Records: 3");
    await expect(summary(page)).toHaveText(
      "Total Amount ($)150.00Total Fine ($)7.26Grand Total Due ($)157.26",
    );
    // The fine as the design's red "+ 5.00".
    const fine = table.locator("tbody tr").nth(2).getByTitle("Fine");
    await expect(fine).toHaveText("+ 5.00");
    await expect(fine).toHaveClass(/\bbg-danger\b/);
    await expect(fine).toHaveClass(/\btext-destructive-foreground\b/);

    // Fees Type: only that type's rows.
    await field(page, "type").selectOption({ label: FEE_3 });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/\?class=\d+&section=\d+&type=\d+$/);
    expect(await rowsOf(table, 1)).toEqual([["1", ...(RUN_DUE_ROWS[2] ?? [])]]);
    await expect(header).toContainText(`Fees Type: ${FEE_3}`);
    await expect(header).toContainText("Total Records: 1");
    await expect(summary(page)).toHaveText(
      "Total Amount ($)60.00Total Fine ($)5.00Grand Total Due ($)65.00",
    );
    // The filters stay after a refresh.
    await open(page);
    await expect(field(page, "class")).toHaveValue(/\d+/);
    await expect(field(page, "section")).toHaveValue(/\d+/);
    await expect(table.locator("tbody tr")).toHaveCount(1);

    // A class alone means all its sections.
    await field(page, "class").selectOption({ label: CLASS });
    await field(page, "type").selectOption({ label: FEE_2 });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/\?class=\d+&type=\d+$/);
    expect((await rowsOf(table, 2)).map((row) => row[1])).toEqual([
      nameOf(S1),
      nameOf(S2),
    ]);
    await expect(header).toContainText(`Class: ${CLASS}Fees Type: ${FEE_2}`);

    await button(page, "Reset").click();
    await expect(page).toHaveURL(endsWith(DUE_FEES));
    await expect(field(page, "class")).toHaveValue("");
    await expect(field(page, "type")).toHaveValue("");
    await expect(header).toContainText("Class: All");
    await expect(table.locator("tbody tr")).toHaveCount(
      await dueFeeCount(GROUP, TODAY),
    );
  });

  test("the totals match Total Due in Student Details ▸ Fees of the same students", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    // Students 1 and 2 owe only overdue fees: $46.13 + $111.13.
    for (const [s, due] of [
      [S1, "$46.13"],
      [S2, "$111.13"],
    ] as const) {
      await open(page, `${STUDENTS}/${await studentId(s)}?tab=fees`);
      await expect(page.getByRole("main")).toContainText(`Total Due${due}`);
    }
    await open(page, DUE_FEES);
    await chooseClassSection(page);
    await button(page, "Search").click();
    await expect(dueTable(page).locator("tbody tr")).toHaveCount(3);
    await expect(summary(page)).toContainText("Grand Total Due ($)157.26");
  });

  test("Print Now shows only the sheet with its header; Pdf Download saves every row on A4 pages", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, DUE_FEES);
    const count = await dueFeeCount(GROUP, TODAY);
    await expect(dueTable(page).locator("tbody tr")).toHaveCount(count);

    // Printed, only the sheet shows, with its header and every row.
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
    await expect(page.getByRole("form", { name: "Filtering" })).toBeHidden();
    await expect(button(page, "Print Now")).toBeHidden();
    await expect(nav(page)).toBeHidden();
    await expect(sheetHeader(page, "DUE FEES")).toContainText(
      `Total Records: ${count}`,
    );
    await expect(dueTable(page).locator("tbody tr")).toHaveCount(count);
    await page.emulateMedia({ media: "screen" });

    const download = page.waitForEvent("download");
    await button(page, "Pdf Download").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`due-fees-${TODAY}.pdf`);
    const bytes = await readFile(await file.path());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    // A portrait page holds fewer than 26 rows: a long list goes on.
    expect(pdfPageCount(bytes)).toBeGreaterThanOrEqual(
      Math.max(1, Math.ceil(count / 26)),
    );
  });

  test("a filter with no due fee shows No Data Available", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, DUE_FEES);
    await chooseClassSection(page);
    // Both students paid ZZ Fee 1.
    await field(page, "type").selectOption({ label: FEE_1 });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/&type=\d+$/);
    await expect(noData(page)).toBeVisible();
    await expect(dueTable(page)).toHaveCount(0);
    await expect(summary(page)).toHaveCount(0);
    await expect(sheetHeader(page, "DUE FEES")).toContainText(
      "Total Records: 0",
    );
  });
});

// The run's payments in its class-section, all made on the run's day:
// student 1's Fee 1 and Fee 3 in cash (the reverted Fee 2 payment isn't
// listed) and student 2's Fee 1 online.
const RUN_PAYMENT_ROWS = [
  [nameOf(S1), S1.admissionNo, CLASS_SECTION, FEE_1, "Cash", "—"].concat([
    "100.00",
    "0.00",
    "100.00",
  ]),
  [nameOf(S1), S1.admissionNo, CLASS_SECTION, FEE_3, "Cash", "—"].concat([
    "60.00",
    "5.00",
    "65.00",
  ]),
  [nameOf(S2), S2.admissionNo, CLASS_SECTION, FEE_1, "Online Payment"].concat([
    ONLINE_REFERENCE,
    "100.00",
    "0.00",
    "100.00",
  ]),
];

test.describe("Reports: Fees Collection", () => {
  test("as designed, this month by default: the active payments, the run's among them, not the reverted one", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, FEES_COLLECTION);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Collection",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Collection/);
    await expect(filterLabels(page)).toHaveText(["Class", "Section", "Date"]);
    await expect(field(page, "class")).toHaveValue("");
    await expect(dateBox(page, "From date")).toHaveValue(MONTH_START);
    await expect(dateBox(page, "To date")).toHaveValue(TODAY);
    await expect(button(page, "Reset")).toBeVisible();
    await expect(button(page, "Search")).toBeVisible();

    const table = collectionTable(page);
    await expect(table.getByRole("columnheader")).toHaveText([
      "#",
      "Payment Date",
      "Name",
      "Admission No",
      "Class (Section)",
      "Fees Type",
      "Payment Method",
      "Reference No",
      "Amount ($)",
      "Fine ($)",
      "Total ($)",
    ]);
    const count = await activePaymentCount(MONTH_START, TODAY);
    const header = sheetHeader(page, "FEES COLLECTION");
    await expect(header).toContainText("Class: All");
    await expect(header).toContainText(
      `Date: ${dayText(MONTH_START)} – ${dayText(TODAY)}`,
    );
    await expect(header).toContainText(`Total Records: ${count}`);
    await expect(header).toContainText("Printed At: ");
    const rows = await rowsOf(table, count);
    // Newest first: today's at the top.
    expect(rows[0]?.[1]).toBe(dayText(TODAY));
    const runRows = rows
      .filter((row) => row[4] === CLASS_SECTION)
      .map((row) => row.slice(1));
    expect(runRows).toEqual(
      RUN_PAYMENT_ROWS.map((row) => [dayText(TODAY), ...row]),
    );
  });

  test("filtered by the run's class-section: its payments, the summary and the method breakdown; Reset clears", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, FEES_COLLECTION);
    await chooseClassSection(page);
    await button(page, "Search").click();
    await expect(page).toHaveURL(endsWith(`&from=${MONTH_START}&to=${TODAY}`));
    await expect(page).toHaveURL(/\?class=\d+&section=\d+&from=/);
    expect(await rowsOf(collectionTable(page), 3)).toEqual(
      RUN_PAYMENT_ROWS.map((row, index) => [
        String(index + 1),
        dayText(TODAY),
        ...row,
      ]),
    );
    const header = sheetHeader(page, "FEES COLLECTION");
    await expect(header).toContainText(`Class: ${CLASS_SECTION}`);
    await expect(header).toContainText("Total Records: 3");
    await expect(summary(page)).toHaveText(
      "Total Amount ($)260.00Total Fine ($)5.00Grand Total Collected ($)265.00",
    );
    await expect(methodTable(page).getByRole("columnheader")).toHaveText([
      "Payment Method",
      "Count",
      "Total ($)",
    ]);
    expect(await rowsOf(methodTable(page), 3)).toEqual([
      ["Cash", "2", "165.00"],
      ["Online Payment", "1", "100.00"],
      ["Cheque", "0", "0.00"],
    ]);

    // A day without the run's payments: No Data Available.
    const yesterday = schoolDay(-1);
    await dateBox(page, "From date").fill(yesterday);
    await dateBox(page, "To date").fill(yesterday);
    await button(page, "Search").click();
    await expect(page).toHaveURL(endsWith(`&to=${yesterday}`));
    await expect(noData(page)).toBeVisible();
    await expect(collectionTable(page)).toHaveCount(0);
    await expect(methodTable(page)).toHaveCount(0);
    await expect(header).toContainText("Total Records: 0");

    // Reset: the bare page, every class, this month.
    await button(page, "Reset").click();
    await expect(page).toHaveURL(endsWith(FEES_COLLECTION));
    await expect(field(page, "class")).toHaveValue("");
    await expect(dateBox(page, "From date")).toHaveValue(MONTH_START);
    await expect(dateBox(page, "To date")).toHaveValue(TODAY);
    await expect(header).toContainText("Class: All");
  });

  test("a wrong date range is refused with its message, in the form and in the URL", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, FEES_COLLECTION);
    const from = dateBox(page, "From date");
    const to = dateBox(page, "To date");
    const error = fieldError(page, "date");
    const tries: [string, string, string][] = [
      ["", TODAY, "From date is required"],
      [TODAY, "", "To date is required"],
      [TODAY, schoolDay(-1), "To date can't be before From date"],
      [schoolDay(-400), TODAY, "The date range can be at most 1 year"],
      [MONTH_START, schoolDay(1), "To date can't be in the future"],
    ];
    for (const [fromDate, toDate, message] of tries) {
      await from.fill(fromDate);
      await to.fill(toDate);
      await button(page, "Search").click();
      await expect(error).toHaveText(message);
      await expect(page).toHaveURL(endsWith(FEES_COLLECTION));
    }
    // From the URL: the message, and no report.
    await open(page, `${FEES_COLLECTION}?from=${TODAY}&to=${schoolDay(1)}`);
    await expect(error).toHaveText("To date can't be in the future");
    await expect(button(page, "Print Now")).toHaveCount(0);
    await button(page, "Reset").click();
    await expect(page).toHaveURL(endsWith(FEES_COLLECTION));
    await expect(error).toHaveCount(0);
    await expect(button(page, "Print Now")).toBeVisible();
  });

  test("Print Now shows only the sheet with its header; Pdf Download saves it on A4 landscape", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, FEES_COLLECTION);
    await chooseClassSection(page);
    await button(page, "Search").click();
    await expect(collectionTable(page).locator("tbody tr")).toHaveCount(3);

    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
    await expect(page.getByRole("form", { name: "Filtering" })).toBeHidden();
    await expect(button(page, "Print Now")).toBeHidden();
    await expect(nav(page)).toBeHidden();
    await expect(sheetHeader(page, "FEES COLLECTION")).toContainText(
      `Class: ${CLASS_SECTION}`,
    );
    await expect(collectionTable(page).locator("tbody tr")).toHaveCount(3);
    await expect(methodTable(page).locator("tbody tr")).toHaveCount(3);
    await page.emulateMedia({ media: "screen" });

    const download = page.waitForEvent("download");
    await button(page, "Pdf Download").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(
      `fees-collection-${MONTH_START}-to-${TODAY}.pdf`,
    );
    const bytes = await readFile(await file.path());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdfPageCount(bytes)).toBeGreaterThanOrEqual(1);
  });
});

test.describe("Reports: who can open them", () => {
  test("the ZZ teacher and a ZZ student are sent to their own dashboards", async ({
    browser,
  }) => {
    for (const [who, role] of [
      [TEACHER_ACCOUNT, "teacher"],
      [studentAccount(S1), "student"],
    ] as const) {
      const as = await openAs(browser, who, role);
      try {
        for (const path of [DUE_FEES, FEES_COLLECTION]) {
          await showPage(as.page, path);
          await expectDashboard(as.page, role, who);
        }
      } finally {
        await as.context.close();
      }
    }
  });
});
