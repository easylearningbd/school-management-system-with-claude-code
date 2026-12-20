// Fees, part 4: Fees Collect (the search /admin/fees/collect and a
// student's page /admin/fees/collect/[studentId] with the payment modal;
// PRD §4.3 Finance ▸ Fees, BR-F2–BR-F4, OQ-12), run as the admin against
// the TEST database, then the same fees in Student Details ▸ Fees and on
// the students' own S-04 /dashboard/fees. Its records are this run's: a
// class "ZZ Test FC<run> Class 1" with section "… ZZ A" in a Class Setup,
// a department, a designation, the ZZ teacher, a guardian, ZZ Student 1,
// 2 and 3 with logins in the working session, the fees group "ZZ FC<run>
// Fees Group" with ZZ Fee 1 (100.00 due tomorrow, fixed 5.00), ZZ Fee 2
// (45.00 due yesterday, 2.5 %) and ZZ Fee 3 (60.00 due yesterday, fixed
// 5.00), and its assign to students 1 and 2 (student 3 has no fees);
// student 2 pays Fee 1 online. Payments are never deleted, so none of it
// is removed: the fees records stay, with the class, students and staff,
// like the other specs' records. The database is only read (test-db.ts),
// to prove what was saved. Runs last.
import { createHash, randomBytes } from "node:crypto";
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
  feePaymentsOf,
  feesAssignsOf,
  studentFeesOf,
  studentsAdmitted,
} from "./test-db";

const COLLECT = "/admin/fees/collect";
const ASSIGN = "/admin/fees/assign";
const MASTERS = "/admin/fees/masters";
const GROUPS = "/admin/fees/groups";
const TYPES = "/admin/fees/types";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const GUARDIANS = "/admin/guardians";
const STUDENTS = "/admin/students";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test FC${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const DEPT = named("Dept");
const DESIG = named("Desig");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const CLASS_SECTION = `${CLASS} (${SEC_A})`;

// Not "ZZ Fees Group…": fees-assign.spec.ts cleans up every group so named.
const GROUP = `ZZ FC${RUN} Fees Group`;
const FEE_1 = `ZZ Fee 1 FC${RUN}`;
const FEE_2 = `ZZ Fee 2 FC${RUN}`;
const FEE_3 = `ZZ Fee 3 FC${RUN}`;

const RUN_DIGITS = String(
  parseInt(
    createHash("sha256")
      .update(`${RUN}|fees-collect`)
      .digest("hex")
      .slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const TEACHER = {
  code: `ZZFC-001-${RUN_UPPER}`,
  lastName: `FC${RUN} T1`,
  name: named("T1"),
  email: `zz.fc.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 06`,
  password: password(1),
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const GUARDIAN = { name: named("Guardian"), phone: `019 ${RUN_DIGITS} 06` };
const ADMISSION = `ZZFC-${RUN_UPPER}`;
type Kid = {
  admissionNo: string;
  rollNo: string;
  lastName: string;
  email: string;
  password: string;
};
const kid = (n: number): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  rollNo: String(n),
  lastName: `${n} FC${RUN}`,
  email: `zz.fc.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const S1 = kid(1);
const S2 = kid(2);
const S3 = kid(3);
const nameOf = (s: Kid) => `ZZ Student ${s.lastName}`;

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
const YESTERDAY = schoolDay(-1);
const TOMORROW = schoolDay(1);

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
/** "2026-12-20" as the tables show it: "20 Dec 2026". */
function dayText(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const searchTable = (page: Page) =>
  page.getByRole("table", { name: "Fees Collect", exact: true });
const detailsTable = (page: Page) =>
  page.getByRole("table", { name: "Fees Details", exact: true });
const payDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Fees Collect", exact: true });
const payTable = (page: Page) =>
  page.getByRole("table", { name: "Fees to pay", exact: true });
const feeRow = (page: Page, type: string) =>
  detailsTable(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: type, exact: true }) });
const tick = (page: Page, type: string) =>
  page.getByRole("checkbox", { name: `Select ${type}`, exact: true });
const revertButton = (page: Page, type: string) =>
  page.getByRole("button", {
    name: `Revert the payment for ${type}`,
    exact: true,
  });
const collectButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Collect", exact: true });

/** A row's cells as text, the row header included. */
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

/** The open Fees group's links, unavailable ones included (role="link"). */
async function feesLinks(page: Page): Promise<Locator> {
  const toggle = nav(page).getByRole("button", { name: "Fees", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const id = await toggle.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|fees-collect|${tag}`).digest();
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

/** This run's payments: [admission no, type, fine, total, method, ref, reverted]. */
async function savedPayments() {
  return (await feePaymentsOf(GROUP)).map((p) => [
    p.admissionNo,
    p.type,
    p.fine,
    p.totalPaid,
    p.method,
    p.referenceNo,
    p.paymentDate,
    p.reverted ? "reverted" : "active",
  ]);
}

/** This run's fees of a student: [type, paid, status]. */
async function feesOf(s: Kid) {
  return (await studentFeesOf(GROUP))
    .filter((fee) => fee.admissionNo === s.admissionNo)
    .map((fee) => [fee.type, fee.paid, fee.status]);
}

// ------------------------------------------------------------------ Set-up

async function addNameStatus(page: Page, path: string, name: string) {
  await open(page, `${path}?perPage=100`);
  await field(page, "name").fill(name);
  await button(page, "Submit").click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addTeacher(page: Page) {
  await open(page, `${STAFF}/new`);
  await field(page, "staffCode").fill(TEACHER.code);
  await field(page, "designationId").selectOption({ label: DESIG });
  await field(page, "departmentId").selectOption({ label: DEPT });
  await field(page, "firstName").fill("ZZ Test");
  await field(page, "lastName").fill(TEACHER.lastName);
  await field(page, "gender").selectOption({ label: "Male" });
  await field(page, "dateOfBirth").fill("1990-01-02");
  await field(page, "email").fill(TEACHER.email);
  await field(page, "phone").fill(TEACHER.phone);
  await field(page, "basicSalary").fill("10000");
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(TEACHER.password);
  await field(page, "confirmPassword").fill(TEACHER.password);
  await button(page, "Submit").click();
  await expectPath(page, STAFF);
  await expect(toast(page, "Staff created successfully")).toBeVisible();
}

async function addStudent(page: Page, s: Kid) {
  await open(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(s.admissionNo);
  await field(page, "rollNo").fill(s.rollNo);
  await field(page, "firstName").fill("ZZ Student");
  await field(page, "lastName").fill(s.lastName);
  await field(page, "dateOfBirth").fill("2016-02-03");
  await field(page, "gender").selectOption({ label: "Male" });
  await field(page, "departmentId").selectOption({ label: DEPT });
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC_A });
  await field(page, "admissionDate").fill("2026-01-05");
  const guardian = field(page, "guardianId");
  await guardian.click();
  await guardian.fill(GUARDIAN.name);
  await page
    .getByRole("option", {
      name: `${GUARDIAN.name} (${GUARDIAN.phone})`,
      exact: true,
    })
    .click();
  await field(page, "email").fill(s.email);
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(s.password);
  await field(page, "confirmPassword").fill(s.password);
  await button(page, "Submit").click();
  await expectPath(page, STUDENTS);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

async function addMaster(
  page: Page,
  type: string,
  due: string,
  amount: string,
  fine:
    { type: "PERCENTAGE"; percent: string } | { type: "FIXED"; amount: string },
) {
  await open(page, `${MASTERS}/new`);
  await field(page, "feesGroupId").selectOption({ label: GROUP });
  await field(page, "feesTypeId").selectOption({ label: type });
  await field(page, "dueDate").fill(due);
  await field(page, "amount").fill(amount);
  await field(page, "fineType").selectOption(fine.type);
  if (fine.type === "PERCENTAGE") {
    await field(page, "finePercentage").fill(fine.percent);
  } else {
    await field(page, "fineAmount").fill(fine.amount);
  }
  await button(page, "Submit").click();
  await expect(toast(page, "Fees master created successfully")).toBeVisible();
  await expectPath(page, MASTERS);
}

/** Opens ZZ Student 1's page from the search, by admission no. */
async function openStudent(page: Page, s: Kid): Promise<void> {
  await open(page, `${COLLECT}?name=${encodeURIComponent(s.admissionNo)}`);
  await searchTable(page)
    .getByRole("link", { name: `Collect fees of ${nameOf(s)}` })
    .click();
  await expectPath(page, `${COLLECT}/${await studentId(s)}`);
  await page.waitForLoadState("networkidle");
}

/** Ticks `types`, opens the modal and waits for its lines. */
async function openPayment(page: Page, types: string[]): Promise<Locator> {
  for (const type of types) await tick(page, type).check();
  await collectButton(page).click();
  const dialog = payDialog(page);
  await expect(dialog).toBeVisible();
  await expect(payTable(page).locator("tbody tr")).toHaveCount(types.length);
  return dialog;
}

/** The Fees Details card's search (the top bar has one too). */
const feesSearch = (page: Page) =>
  page.getByRole("searchbox", { name: "Search fees by group or type" });
const totalPayable = (page: Page) => page.getByTestId("total-payable");

// ------------------------------------------------- Student Details and S-04

const studentAccount = (s: Kid): Account => ({
  role: "student",
  name: nameOf(s),
  email: s.email,
  password: s.password,
});
const feesTable = (page: Page) =>
  page.getByRole("table", { name: "Fees", exact: true });

type Totals = {
  fees: string;
  paid: string;
  due: string;
  discount: string;
  fine: string;
};

/** The Fees Overview tiles (Student Details ▸ Fees and S-04). */
async function expectOverview(page: Page, totals: Totals): Promise<void> {
  await expect(page.getByRole("main")).toContainText(
    `Fees OverviewTotal Fees${totals.fees}Total Paid${totals.paid}` +
      `Total Due${totals.due}Total Discount${totals.discount}` +
      `Total Fine${totals.fine}`,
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

// ------------------------------------------------------------------ Tests

test.describe("Fees: Collect", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test("makes its class, teacher, students, fees group, types, fees masters and assign", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addTeacher(page);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await open(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await button(page, "Submit").click();
    await expectPath(page, SETUPS);
    await open(page, `${GUARDIANS}/new`);
    await field(page, "name").fill(GUARDIAN.name);
    await field(page, "phone").fill(GUARDIAN.phone);
    await button(page, "Submit").click();
    await expectPath(page, GUARDIANS);
    for (const s of [S1, S2, S3]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(3);

    await addNameStatus(page, GROUPS, GROUP);
    for (const type of [FEE_1, FEE_2, FEE_3]) {
      await addNameStatus(page, TYPES, type);
    }
    await addMaster(page, FEE_1, TOMORROW, "100", {
      type: "FIXED",
      amount: "5",
    });
    await addMaster(page, FEE_2, YESTERDAY, "45", {
      type: "PERCENTAGE",
      percent: "2.5",
    });
    await addMaster(page, FEE_3, YESTERDAY, "60", {
      type: "FIXED",
      amount: "5",
    });

    // All three fees for students 1 and 2; student 3 has none.
    await open(page, `${ASSIGN}/new`);
    await field(page, "feesGroupId").selectOption({ label: GROUP });
    await page.getByRole("checkbox", { name: "Select all fees" }).check();
    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    for (const s of [S1, S2]) {
      await page
        .getByRole("checkbox", { name: `Assign to ${nameOf(s)}`, exact: true })
        .check();
    }
    await button(page, "Submit").click();
    await expect(
      toast(page, "6 fees assigned, 0 skipped (already assigned)"),
    ).toBeVisible();
    await expectPath(page, ASSIGN);
    expect(await feesOf(S1)).toEqual([
      [FEE_1, "0.00", "UNPAID"],
      [FEE_2, "0.00", "UNPAID"],
      [FEE_3, "0.00", "UNPAID"],
    ]);
    expect(await feesOf(S3)).toEqual([]);
  });

  test("the menu: Finance ▸ Fees ▸ Collect opens the search and is current on both pages", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, ASSIGN);
    const links = await feesLinks(page);
    await expect(links).toHaveText([
      "Group",
      "Type",
      "Master",
      "Assign",
      "Collect",
    ]);
    await links.nth(4).click();
    await expectPath(page, COLLECT);
    await expect((await feesLinks(page)).nth(4)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await open(page, `${COLLECT}/${await studentId(S1)}`);
    const onDetails = await feesLinks(page);
    await expect(onDetails.nth(4)).toHaveAttribute("href", COLLECT);
    await expect(onDetails.nth(4)).toHaveAttribute("aria-current", "page");
    await expect(onDetails.nth(3)).not.toHaveAttribute("aria-current", /.*/);
  });

  test("the search as designed: filters in the URL, only students with fees, by class-section, student or admission no", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, COLLECT);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Collect",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Collect$/);
    await expect(
      page.getByRole("main").getByRole("button", { name: /Add/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Filtering", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Choose filters and press Search."),
    ).toBeVisible();
    await expect(searchTable(page).getByRole("columnheader")).toHaveText([
      "Student Name",
      "Admission No",
      "Class (Section)",
      "Guardian Name",
      "Mobile Number",
      "Action",
    ]);

    // Select Student: the class-section's students with fees.
    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    const select = field(page, "studentId");
    await select.click();
    // The combobox's list, not the Class and Section dropdowns' options.
    const studentOptions = page.getByRole("listbox").getByRole("option");
    await expect(studentOptions).toHaveText([
      `${nameOf(S1)} (${S1.admissionNo})`,
      `${nameOf(S2)} (${S2.admissionNo})`,
    ]);
    await page.keyboard.press("Escape");
    await button(page, "Search").click();
    await expect(page).toHaveURL(/\?class=\d+&section=\d+&student=&name=$/);
    const rows = searchTable(page).locator("tbody tr");
    await expect(rows).toHaveCount(2);
    const cells = await cellsOf(rows.first());
    expect(cells.slice(0, 4)).toEqual([
      nameOf(S1),
      S1.admissionNo,
      CLASS_SECTION,
      GUARDIAN.name,
    ]);
    expect(cells[4]?.replace(/\D/g, "")).toBe(
      GUARDIAN.phone.replace(/\D/g, ""),
    );
    expect(cells[5]).toBe("Collect");
    expect(await cellsOf(rows.nth(1))).toContain(nameOf(S2));
    // Refreshed, the search and its rows stay.
    await open(page);
    await expect(rows).toHaveCount(2);
    await expect(field(page, "sectionId")).toHaveValue(/\d+/);

    // One student from the list.
    await select.click();
    await studentOptions
      .filter({ hasText: `${nameOf(S2)} (${S2.admissionNo})` })
      .click();
    await button(page, "Search").click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first().getByRole("rowheader")).toHaveText(nameOf(S2));

    // By admission no, from a fresh page; student 3 has no fees.
    await open(page, COLLECT);
    await field(page, "name").fill(S1.admissionNo);
    await button(page, "Search").click();
    await expect(page).toHaveURL(/student=&name=ZZFC/);
    await expect(rows).toHaveCount(1);
    await expect(rows.first().getByRole("rowheader")).toHaveText(nameOf(S1));
    await field(page, "name").fill(S3.admissionNo);
    await button(page, "Search").click();
    await expect(page.getByText("No Data Available")).toBeVisible();
    await expect(rows).toHaveCount(0);
  });

  test("a student's page as designed: the card, fees by due date, ticks only on unpaid fees, + Collect after a tick", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Collect",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Collect\s*Details$/);
    const card = page.getByRole("main").locator("dl").first();
    await expect(card.locator("dt")).toHaveText([
      "Admission No",
      "Class",
      "Roll No",
      "Guardian Name",
      "Student Name",
      "Section",
      "Date Of Birth",
      "Mobile Number",
    ]);
    const values = (await card.locator("dd").allInnerTexts()).map((t) =>
      t.trim(),
    );
    expect(values.slice(0, 7)).toEqual([
      S1.admissionNo,
      CLASS,
      "1",
      GUARDIAN.name,
      nameOf(S1),
      SEC_A,
      "03 Feb 2016",
    ]);
    expect(values[7]?.replace(/\D/g, "")).toBe(
      GUARDIAN.phone.replace(/\D/g, ""),
    );

    await expect(
      page.getByRole("heading", { name: "Fees Details", exact: true }),
    ).toBeVisible();
    await expect(feesSearch(page)).toHaveAttribute("placeholder", "Search");
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("100");
    await expect(detailsTable(page).getByRole("columnheader")).toHaveText([
      "All",
      "Group",
      "Type",
      "Due Date",
      "Amount ($)",
      "Discount ($)",
      "Tax ($)",
      "Payable ($)",
      "Status",
      "Fine Type",
      "Percentage",
      "Fine ($)",
      "Action",
    ]);
    const body = detailsTable(page).locator("tbody tr");
    await expect(body).toHaveCount(3);
    expect(await cellsOf(body.nth(0))).toEqual([
      "",
      GROUP,
      FEE_2,
      dayText(YESTERDAY),
      "45.00",
      "0.00",
      "0.00",
      "45.00",
      "Unpaid",
      "Percentage",
      "2.5",
      "1.13",
      "",
    ]);
    expect((await cellsOf(body.nth(1))).slice(2, 12)).toEqual([
      FEE_3,
      dayText(YESTERDAY),
      "60.00",
      "0.00",
      "0.00",
      "60.00",
      "Unpaid",
      "Fixed",
      "0",
      "5.00",
    ]);
    expect((await cellsOf(body.nth(2))).slice(2, 12)).toEqual([
      FEE_1,
      dayText(TOMORROW),
      "100.00",
      "0.00",
      "0.00",
      "100.00",
      "Unpaid",
      "Fixed",
      "0",
      "0.00",
    ]);
    await expect(body.nth(0).getByText("Unpaid")).toHaveClass(/danger/);

    // + Collect waits for a tick; All ticks every unpaid fee.
    await expect(collectButton(page)).toBeDisabled();
    await tick(page, FEE_1).check();
    await expect(collectButton(page)).toBeEnabled();
    await tick(page, FEE_1).uncheck();
    await expect(collectButton(page)).toBeDisabled();
    const all = page.getByRole("checkbox", {
      name: "Select all unpaid fees on this page",
    });
    await all.check();
    for (const type of [FEE_1, FEE_2, FEE_3]) {
      await expect(tick(page, type)).toBeChecked();
    }
    // The search narrows the list and clears the ticks.
    await feesSearch(page).fill(FEE_3);
    await expect(body).toHaveCount(1);
    await expect(tick(page, FEE_3)).not.toBeChecked();
    await expect(collectButton(page)).toBeDisabled();

    // Unknown and invalid students are not found.
    for (const path of [`${COLLECT}/999999999`, `${COLLECT}/abc`]) {
      await page.goto(path);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
  });

  test("collects ZZ Fee 1 today: no fine, 100.00, then Paid with Revert and no checkbox", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S1);
    const dialog = await openPayment(page, [FEE_1]);
    await expect(
      dialog.getByRole("heading", { name: "Fees Collect" }),
    ).toBeVisible();
    await expect(field(page, "paymentDate")).toHaveValue(TODAY);
    await expect(dialog.getByRole("radio", { name: "Cash" })).toBeChecked();
    await expect(dialog.getByRole("radio")).toHaveCount(3);
    await expect(field(page, "referenceNo")).toHaveCount(0);
    await expect(payTable(page).getByRole("columnheader")).toHaveText([
      "Group",
      "Type",
      "Due Date",
      "Amount ($)",
      "Discount ($)",
      "Tax ($)",
      "Fine ($)",
      "Total ($)",
    ]);
    expect(await cellsOf(payTable(page).locator("tbody tr").first())).toEqual([
      GROUP,
      FEE_1,
      dayText(TOMORROW),
      "100.00",
      "0.00",
      "0.00",
      "0.00",
      "100.00",
    ]);
    await expect(totalPayable(page)).toHaveText("100.00");

    await dialog.getByRole("button", { name: "Pay", exact: true }).click();
    await expect(toast(page, "Collected $100.00 for 1 fee")).toBeVisible();
    await expect(dialog).toBeHidden();
    const row = feeRow(page, FEE_1);
    await expect(row.getByText("Paid", { exact: true })).toHaveClass(/success/);
    await expect(tick(page, FEE_1)).toHaveCount(0);
    await expect(revertButton(page, FEE_1)).toBeVisible();
    await expect(collectButton(page)).toBeDisabled();
    await open(page);
    await expect(row.getByText("Paid", { exact: true })).toBeVisible();
    await expect(revertButton(page, FEE_1)).toBeVisible();
    expect(await savedPayments()).toEqual([
      [S1.admissionNo, FEE_1, "0.00", "100.00", "CASH", null, TODAY, "active"],
    ]);
    expect(await feesOf(S1)).toContainEqual([FEE_1, "100.00", "PAID"]);
  });

  test("ZZ Fee 2 + ZZ Fee 3: fines 1.13 and 5.00 (none before the due date), a reference for Online or Cheque, a double-clicked Pay saves once", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S1);
    const dialog = await openPayment(page, [FEE_2, FEE_3]);
    const lines = payTable(page).locator("tbody tr");
    expect((await cellsOf(lines.nth(0))).slice(1)).toEqual([
      FEE_2,
      dayText(YESTERDAY),
      "45.00",
      "0.00",
      "0.00",
      "1.13",
      "46.13",
    ]);
    expect((await cellsOf(lines.nth(1))).slice(1)).toEqual([
      FEE_3,
      dayText(YESTERDAY),
      "60.00",
      "0.00",
      "0.00",
      "5.00",
      "65.00",
    ]);
    await expect(totalPayable(page)).toHaveText("111.13");

    // Paid before the due date: no fine.
    await field(page, "paymentDate").fill(schoolDay(-2));
    await expect(totalPayable(page)).toHaveText("105.00");
    await expect(lines.nth(0).locator("td").nth(5)).toHaveText("0.00");
    await expect(lines.nth(1).locator("td").nth(5)).toHaveText("0.00");
    // A future date is refused.
    await field(page, "paymentDate").fill(TOMORROW);
    await expect(fieldError(page, "paymentDate")).toHaveText(
      "Payment Date can't be in the future",
    );
    await field(page, "paymentDate").fill(TODAY);
    await expect(totalPayable(page)).toHaveText("111.13");

    // Online needs its Transaction ID; Cheque asks for the Cheque No.
    await dialog.getByRole("radio", { name: "Online Payment" }).check();
    await expect(page.getByLabel("Transaction ID")).toBeVisible();
    await dialog.getByRole("button", { name: "Pay", exact: true }).click();
    await expect(fieldError(page, "referenceNo")).toHaveText(
      "Transaction ID is required",
    );
    await expect(dialog).toBeVisible();
    await dialog.getByRole("radio", { name: "Cheque" }).check();
    await expect(page.getByLabel("Cheque No")).toBeVisible();
    await expect(page.getByLabel("Transaction ID")).toHaveCount(0);
    await dialog.getByRole("radio", { name: "Cash" }).check();
    await expect(field(page, "referenceNo")).toHaveCount(0);
    expect(await feePaymentsOf(GROUP)).toHaveLength(1);

    await dialog.getByRole("button", { name: "Pay", exact: true }).dblclick();
    await expect(toast(page, "Collected $111.13 for 2 fees")).toBeVisible();
    await expect(dialog).toBeHidden();
    await open(page);
    for (const type of [FEE_2, FEE_3]) {
      await expect(
        feeRow(page, type).getByText("Paid", { exact: true }),
      ).toBeVisible();
    }
    expect(await savedPayments()).toEqual([
      [S1.admissionNo, FEE_1, "0.00", "100.00", "CASH", null, TODAY, "active"],
      [S1.admissionNo, FEE_2, "1.13", "46.13", "CASH", null, TODAY, "active"],
      [S1.admissionNo, FEE_3, "5.00", "65.00", "CASH", null, TODAY, "active"],
    ]);
  });

  test("Revert ZZ Fee 2: the question names it, the fee is Unpaid with a checkbox again, the payment is kept and marked", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S1);
    await revertButton(page, FEE_2).click();
    const confirm = page.getByRole("alertdialog", { name: "Revert payment" });
    await expect(confirm).toContainText(
      `Revert the $46.13 payment for ${FEE_2}? The fee will be Unpaid again.`,
    );
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    expect(await feePaymentsOf(GROUP)).toHaveLength(3);

    await revertButton(page, FEE_2).click();
    await confirm.getByRole("button", { name: "Revert", exact: true }).click();
    await expect(toast(page, "Payment reverted")).toBeVisible();
    const row = feeRow(page, FEE_2);
    await expect(row.getByText("Unpaid", { exact: true })).toBeVisible();
    await expect(tick(page, FEE_2)).toBeVisible();
    await expect(revertButton(page, FEE_2)).toHaveCount(0);
    await open(page);
    await expect(row.getByText("Unpaid", { exact: true })).toBeVisible();
    // Today's fine again.
    await expect(row.locator("td").last()).toHaveText("");
    expect((await cellsOf(row))[11]).toBe("1.13");

    expect(await savedPayments()).toEqual([
      [S1.admissionNo, FEE_1, "0.00", "100.00", "CASH", null, TODAY, "active"],
      [S1.admissionNo, FEE_2, "1.13", "46.13", "CASH", null, TODAY, "reverted"],
      [S1.admissionNo, FEE_3, "5.00", "65.00", "CASH", null, TODAY, "active"],
    ]);
    expect(await feesOf(S1)).toEqual([
      [FEE_1, "100.00", "PAID"],
      [FEE_2, "0.00", "UNPAID"],
      [FEE_3, "65.00", "PAID"],
    ]);
  });

  test("Fees Assign keeps fees with payment history: unticking ZZ Student 1 and deleting the assign are refused", async ({
    page,
  }) => {
    const [assign] = await feesAssignsOf(GROUP);
    if (!assign) throw new Error("no assign");
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${ASSIGN}/${assign.id}/edit`);
    await page
      .getByRole("checkbox", { name: `Assign to ${nameOf(S1)}`, exact: true })
      .uncheck();
    await button(page, "Update").click();
    // Every fee of student 1 has payment history (Fee 2's is reverted): the
    // first one met is named.
    await expect(
      page.locator("[data-sonner-toast]", {
        hasText: new RegExp(
          `${nameOf(S1)}'s (${FEE_1}|${FEE_2}|${FEE_3}) has payment history, so it can't be removed\\.`,
        ),
      }),
    ).toBeVisible();
    await expectPath(page, `${ASSIGN}/${assign.id}/edit`);
    expect(await feesOf(S1)).toHaveLength(3);

    await open(page, `${ASSIGN}?q=${encodeURIComponent(GROUP)}`);
    await button(page, `Delete ${GROUP} – ${CLASS_SECTION}`).click();
    const confirm = page.getByRole("alertdialog", {
      name: `Delete the ${GROUP} assignment for ${CLASS_SECTION}?`,
    });
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(
      toast(
        page,
        "This assignment has fees with payment history, so it can't be deleted.",
      ),
    ).toBeVisible();
    await open(page);
    expect(await feesAssignsOf(GROUP)).toHaveLength(1);
    expect(await feesOf(S2)).toHaveLength(3);
  });

  test("ZZ Student 1: Collect, Student Details ▸ Fees, the Due Fees card and /dashboard/fees show the same fees and totals", async ({
    page,
    browser,
  }) => {
    const id = await studentId(S1);
    // Fee 2 unpaid (today's 2.5 %), Fee 3 paid with its 5.00 fine, Fee 1
    // paid before its due date (no fine).
    const totals: Totals = {
      fees: "$205.00",
      paid: "$165.00",
      due: "$46.13",
      discount: "$0.00",
      fine: "$6.13",
    };
    const fines = [
      [FEE_2, "Unpaid", "1.13"],
      [FEE_3, "Paid", "5.00"],
      [FEE_1, "Paid", "0.00"],
    ];

    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S1);
    expect(
      (await rowsOf(detailsTable(page), 3)).map((r) => [r[2], r[8], r[11]]),
    ).toEqual(fines);

    await open(page, `${STUDENTS}/${id}?tab=fees`);
    await expectOverview(page, totals);
    await expect(page.getByRole("main")).toContainText(
      "Due Fees$46.13Outstanding balance",
    );
    expect(await rowsOf(feesTable(page), 3)).toEqual([
      ["1", GROUP, FEE_2, dayText(YESTERDAY), "45.00", "0.00", "0.00"].concat([
        "45.00",
        "Unpaid",
        "Percentage",
        "2.5",
        "1.13",
      ]),
      ["2", GROUP, FEE_3, dayText(YESTERDAY), "60.00", "0.00", "0.00"].concat([
        "60.00",
        "Paid",
        "Fixed",
        "0",
        "5.00",
      ]),
      ["3", GROUP, FEE_1, dayText(TOMORROW), "100.00", "0.00", "0.00"].concat([
        "100.00",
        "Paid",
        "Fixed",
        "0",
        "0.00",
      ]),
    ]);

    const s1 = await openAs(browser, studentAccount(S1), "s1");
    try {
      await showPage(s1.page, "/dashboard/fees");
      await expectOverview(s1.page, totals);
      const table = feesTable(s1.page);
      await expect(table.getByRole("columnheader")).toHaveText([
        "Type",
        "Due Date",
        "Amount ($) + Tax + Fine Amount",
        "Amount",
        "Status",
        "Percentage",
        "Fine Amount ($)",
        "Discount",
        "Payable ($)",
        "Details",
      ]);
      expect(await rowsOf(table, 3)).toEqual([
        [
          FEE_2,
          dayText(YESTERDAY),
          "45.00 + 0.00 + 1.13",
          "45.00",
          "Unpaid",
        ].concat(["2.5", "1.13", "0.00", "45.00", "—"]),
        [
          FEE_3,
          dayText(YESTERDAY),
          "60.00 + 0.00 + 5.00",
          "60.00",
          "Paid",
        ].concat(["0", "5.00", "0.00", "60.00", "Cash"]),
        [
          FEE_1,
          dayText(TOMORROW),
          "100.00 + 0.00 + 0.00",
          "100.00",
          "Paid",
        ].concat(["0", "0.00", "0.00", "100.00", "Cash"]),
      ]);
      // The breakdown's fine is red when there is one.
      const body = table.locator("tbody tr");
      await expect(
        body.nth(0).locator("td").nth(1).getByText("1.13", { exact: true }),
      ).toHaveClass(/text-danger-text/);
      await expect(
        body.nth(2).locator("td").nth(1).getByText("0.00", { exact: true }),
      ).not.toHaveClass(/text-danger-text/);
      await expect(table.getByRole("button")).toHaveCount(0);
      await expect(table.getByRole("link")).toHaveCount(0);
    } finally {
      await s1.context.close();
    }
  });

  test("an online payment shows its reference on S-04 (cut, the whole on hover); ZZ Student 2 sees only their own fees", async ({
    page,
    browser,
  }) => {
    const reference = `TX-${RUN_UPPER}-9921`;
    await signInViaApi(page, ACCOUNTS.admin);
    await openStudent(page, S2);
    const dialog = await openPayment(page, [FEE_1]);
    await dialog.getByRole("radio", { name: "Online Payment" }).check();
    await page.getByLabel("Transaction ID").fill(`  ${reference}  `);
    await expect(totalPayable(page)).toHaveText("100.00");
    await dialog.getByRole("button", { name: "Pay", exact: true }).click();
    await expect(toast(page, "Collected $100.00 for 1 fee")).toBeVisible();
    expect((await savedPayments()).at(-1)).toEqual([
      S2.admissionNo,
      FEE_1,
      "0.00",
      "100.00",
      "ONLINE",
      reference,
      TODAY,
      "active",
    ]);

    const s2 = await openAs(browser, studentAccount(S2), "s2");
    try {
      // The student comes from the login: another student's id is ignored.
      const other = await studentId(S1);
      await showPage(s2.page, `/dashboard/fees?student=${other}&id=${other}`);
      await expectOverview(s2.page, {
        fees: "$205.00",
        paid: "$100.00",
        due: "$111.13",
        discount: "$0.00",
        fine: "$6.13",
      });
      const rows = await rowsOf(feesTable(s2.page), 3);
      expect(rows.map((r) => [r[0], r[4], r[9]])).toEqual([
        [FEE_2, "Unpaid", "—"],
        [FEE_3, "Unpaid", "—"],
        [FEE_1, "Paid", `Online Payment #${reference.slice(0, 8)}…`],
      ]);
      await expect(
        feesTable(s2.page).getByText(
          `Online Payment #${reference.slice(0, 8)}…`,
        ),
      ).toHaveAttribute("title", `Online Payment #${reference}`);
      await expect(s2.page.getByText(nameOf(S1))).toHaveCount(0);
    } finally {
      await s2.context.close();
    }
  });

  test("the ZZ teacher and a student are sent to their own dashboards", async ({
    browser,
    page,
  }) => {
    const id = await studentId(S1);
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher");
    try {
      for (const path of [COLLECT, `${COLLECT}/${id}`]) {
        await showPage(teacher.page, path);
        await expectDashboard(teacher.page, "teacher", TEACHER_ACCOUNT);
      }
    } finally {
      await teacher.context.close();
    }
    await signInViaApi(page, ACCOUNTS.student);
    for (const path of [COLLECT, `${COLLECT}/${id}`]) {
      await showPage(page, path);
      await expectDashboard(page, "student", ACCOUNTS.student);
    }
  });
});
