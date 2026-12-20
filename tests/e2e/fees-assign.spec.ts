// Fees, part 3 (A-56 Fees Assign list and its Students List modal, A-57
// add / edit; PRD §4.3 Finance ▸ Fees, BR-F2, BR-F6, OQ-12, OQ-13) and the
// Fees Master lock, run as the admin against the TEST database; then the
// student's fees: Student Details ▸ Fees and its Due Fees card (admin and
// the ZZ teacher, read-only) and S-04 /dashboard/fees (each ZZ student
// their own). Its records are this run's: a class "ZZ Test FA<run> Class
// 1" with section "… ZZ A" in a Class Setup, a department, a designation,
// the ZZ teacher, a guardian, ZZ Student 1 (Male) and ZZ Student 2
// (Female) with logins, all in the working session, and the fees group "ZZ
// Fees Group" with the types "ZZ Fee 1" and "ZZ Fee 2" and their fees
// masters (100.00 due tomorrow with a fixed 5.00 fine; 45.00 due yesterday
// with a 2.5 % fine).
// The fees records are deleted through the UI (left-overs of a failed run
// first, then this run's at the end, and in afterAll after a failure); the
// class, students and staff stay, like the other specs'. The database is
// only read (test-db.ts), to prove what was saved. Runs last.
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
  feesAssignsOf,
  feesGroups,
  feesMasters,
  feesTypes,
  studentFeesOf,
  studentsAdmitted,
} from "./test-db";

const ASSIGN = "/admin/fees/assign";
const NEW = `${ASSIGN}/new`;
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
const prefix = `ZZ Test FA${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const DEPT = named("Dept");
const DESIG = named("Desig");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const CLASS_SECTION = `${CLASS} (${SEC_A})`;

const GROUP = "ZZ Fees Group";
const FEE_1 = "ZZ Fee 1";
const FEE_2 = "ZZ Fee 2";
const MY_TYPES = [FEE_1, FEE_2];

const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|fees-assign`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const TEACHER = {
  code: `ZZFA-001-${RUN_UPPER}`,
  lastName: `FA${RUN} T1`,
  name: named("T1"),
  email: `zz.fa.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 05`,
  password: password(1),
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const GUARDIAN = { name: named("Guardian"), phone: `019 ${RUN_DIGITS} 05` };
const ADMISSION = `ZZFA-${RUN_UPPER}`;
type Kid = {
  admissionNo: string;
  rollNo: string;
  lastName: string;
  gender: "Male" | "Female";
  email: string;
  password: string;
};
const kid = (n: number, gender: Kid["gender"]): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  rollNo: String(n),
  lastName: `${n} FA${RUN}`,
  gender,
  email: `zz.fa.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const S1 = kid(1, "Male");
const S2 = kid(2, "Female");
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
const YESTERDAY = schoolDay(-1);
const TOMORROW = schoolDay(1);

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const listTable = (page: Page) =>
  page.getByRole("table", { name: "Fees Assign", exact: true });
const feesTable = (page: Page) =>
  page.getByRole("table", { name: "Fees Types", exact: true });
const studentsTable = (page: Page) =>
  page.getByRole("table", { name: "Students List", exact: true });
/**
 * A panel of the form: its heading, its table and the table's empty state
 * (the heading's parent; the form's card is a section too).
 */
const panel = (page: Page, heading: string) =>
  page.getByRole("heading", { name: heading, exact: true }).locator("xpath=..");
const assignName = `${GROUP} – ${CLASS_SECTION}`;
const assignRow = (page: Page) =>
  listTable(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: GROUP, exact: true }) })
    .filter({
      has: page.getByRole("cell", { name: CLASS_SECTION, exact: true }),
    });
const studentRow = (page: Page, s: Kid) =>
  studentsTable(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", { name: new RegExp(nameOf(s)) }),
    });
const studentBox = (page: Page, s: Kid) =>
  page.getByRole("checkbox", { name: `Assign to ${nameOf(s)}`, exact: true });
const feeBox = (page: Page, fee: string) =>
  page.getByRole("checkbox", { name: `Assign ${fee}`, exact: true });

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

async function confirmIn(page: Page, title: string): Promise<Locator> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  return confirm;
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
  const ip = createHash("sha256").update(`${RUN}|fees-assign|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

/** This run's student fees, as [admission no, type, amount, paid, status]. */
async function savedFees() {
  return (await studentFeesOf(GROUP))
    .filter((fee) => fee.admissionNo.startsWith(ADMISSION))
    .map((fee) => [
      fee.admissionNo,
      fee.type,
      fee.amount,
      `-${fee.discount}`,
      `+${fee.tax}`,
      fee.paid,
      fee.status,
    ]);
}
const unpaid = (s: Kid, type: string, amount: string) => [
  s.admissionNo,
  type,
  amount,
  "-0.00",
  "+0.00",
  "0.00",
  "UNPAID",
];

// ------------------------------------------------- A student's fees (S-04)

const studentAccount = (s: Kid): Account => ({
  role: "student",
  name: nameOf(s),
  email: s.email,
  password: s.password,
});

async function studentId(s: Kid): Promise<number> {
  const record = (await studentsAdmitted(ADMISSION)).find(
    (r) => r.admissionNo === s.admissionNo,
  );
  if (!record) throw new Error(`no student ${s.admissionNo}`);
  return record.id;
}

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

/**
 * ZZ Student 1's fees as Student Details ▸ Fees and S-04 show them, by due
 * date: ZZ Fee 2 fell due yesterday (2.5 % of 45.00 = 1.13), ZZ Fee 1 falls
 * due later (its fixed 5.00 not yet). The due dates are read back, as the
 * lock test moves ZZ Fee 1's.
 */
async function expectedRows(): Promise<string[][]> {
  const masters = (await feesMasters()).filter((m) => m.group === GROUP);
  const due = (type: string) =>
    dayText(masters.find((m) => m.type === type)?.dueDate ?? "");
  return [
    ["1", GROUP, FEE_2, due(FEE_2), "45.00", "0.00", "0.00", "45.00"].concat([
      "Unpaid",
      "Percentage",
      "2.5",
      "1.13",
    ]),
    ["2", GROUP, FEE_1, due(FEE_1), "100.00", "0.00", "0.00", "100.00"].concat([
      "Unpaid",
      "Fixed",
      "0",
      "0.00",
    ]),
  ];
}
const S1_TOTALS = {
  fees: "$145.00",
  paid: "$0.00",
  due: "$146.13",
  discount: "$0.00",
  fine: "$1.13",
};
const NO_FEES = {
  fees: "$0.00",
  paid: "$0.00",
  due: "$0.00",
  discount: "$0.00",
  fine: "$0.00",
};

const studentFeesTable = (page: Page) =>
  page.getByRole("table", { name: "Fees", exact: true });

/** The Fees Overview and the Fees table (Student Details Fees 2.png). */
async function expectStudentFees(
  page: Page,
  rows: string[][],
  totals: typeof S1_TOTALS,
): Promise<void> {
  await expect(page.getByRole("main")).toContainText(
    `Fees OverviewTotal Fees${totals.fees}Total Paid${totals.paid}` +
      `Total Due${totals.due}Total Discount${totals.discount}` +
      `Total Fine${totals.fine}`,
  );
  const table = studentFeesTable(page);
  await expect(table.getByRole("columnheader")).toHaveText([
    "SL",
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
  ]);
  const body = table.locator("tbody tr");
  await expect(body).toHaveCount(rows.length);
  for (const [index, row] of rows.entries()) {
    await expect.poll(() => cellsOf(body.nth(index))).toEqual(row);
    await expect(body.nth(index).getByText("Unpaid")).toHaveClass(/danger/);
  }
}

/**
 * S-04's Fees Overview and table (Student Dashboard/Fees.png): the same
 * fees as Student Details' `rows`, in the design's columns; unpaid fees
 * have no Details.
 */
async function expectMyFees(
  page: Page,
  rows: string[][],
  totals: typeof S1_TOTALS,
): Promise<void> {
  await expect(page.getByRole("main")).toContainText(
    `Fees OverviewTotal Fees${totals.fees}Total Paid${totals.paid}` +
      `Total Due${totals.due}Total Discount${totals.discount}` +
      `Total Fine${totals.fine}`,
  );
  const table = studentFeesTable(page);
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
  const body = table.locator("tbody tr");
  await expect(body).toHaveCount(rows.length);
  for (const [index, row] of rows.entries()) {
    const [
      ,
      ,
      type,
      due,
      amount,
      discount,
      tax,
      payable,
      status,
      ,
      percent,
      fine,
    ] = row;
    await expect
      .poll(() => cellsOf(body.nth(index)))
      .toEqual([
        type,
        due,
        `${amount} + ${tax} + ${fine}`,
        amount,
        status,
        percent,
        fine,
        discount,
        payable,
        "—",
      ]);
  }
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
  await field(page, "gender").selectOption({ label: s.gender });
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

/** Picks the group, class and section on the add form. */
async function choosePair(page: Page): Promise<void> {
  await field(page, "feesGroupId").selectOption({ label: GROUP });
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC_A });
}

// ------------------------------------------------------------------ Tests

test.describe("Fees: Assign", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test.beforeAll(async ({ browser }) => {
    // A failed run may have left this spec's fees records behind.
    await cleanUp(browser);
  });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, teacher, students, fees group, types and fees masters", async ({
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
    for (const s of [S1, S2]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(2);

    await addNameStatus(page, GROUPS, GROUP);
    for (const type of MY_TYPES) await addNameStatus(page, TYPES, type);
    await addMaster(page, FEE_1, TOMORROW, "100", {
      type: "FIXED",
      amount: "5",
    });
    await addMaster(page, FEE_2, YESTERDAY, "45", {
      type: "PERCENTAGE",
      percent: "2.5",
    });
    expect(
      (await feesMasters())
        .filter((m) => m.group === GROUP)
        .map((m) => [m.type, m.amount, m.fineType, m.fineAmount]),
    ).toEqual([
      [FEE_1, "100.00", "FIXED", "5.00"],
      [FEE_2, "45.00", "PERCENTAGE", "1.13"],
    ]);
  });

  test("the menu: Finance ▸ Fees ▸ Assign opens the list and is current on /new", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, MASTERS);
    await (await feesLinks(page)).nth(3).click();
    await expectPath(page, ASSIGN);
    for (const path of [ASSIGN, NEW]) {
      await open(page, path);
      const links = await feesLinks(page);
      await expect(links.nth(3)).toHaveText("Assign");
      await expect(links.nth(3)).toHaveAttribute("href", ASSIGN);
      await expect(links.nth(3)).toHaveAttribute("aria-current", "page");
      await expect(links.nth(2)).not.toHaveAttribute("aria-current", /.*/);
      await expect(links.nth(4)).toHaveAttribute("href", "/admin/fees/collect");
      await expect(links.nth(4)).not.toHaveAttribute("aria-current", /.*/);
    }
  });

  test("Fees Assign as designed: the list's header and card, the add form and its empty states", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${ASSIGN}?q=${encodeURIComponent(prefix)}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fees Assign",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Assign/);
    const importFees = button(page, "Import Fees");
    await expect(importFees).toBeDisabled();
    await expect(importFees).toHaveAttribute("title", "Not available yet");
    await expect(
      page.getByRole("link", { name: "Add", exact: true }),
    ).toHaveAttribute("href", NEW);
    await expect(
      page.getByRole("searchbox", { name: "Search fees assigns" }),
    ).toHaveValue(prefix);
    await expect(listTable(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Group",
      "Class (Section)",
      "Category",
      "Gender",
      "Students List",
      "Action",
    ]);
    await expect(page.getByText("No Data Available")).toBeVisible();

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await page.waitForLoadState("networkidle");
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Assign\s*Add New/);
    await expect(button(page, "Import")).toBeDisabled();
    await expect(button(page, "Import")).toHaveAttribute(
      "title",
      "Not available yet",
    );
    for (const [id, label] of [
      ["feesGroupId", "Fees Group*"],
      ["classId", "Class*"],
      ["sectionId", "Section*"],
      ["gender", "Gender"],
      ["studentCategoryId", "Student Category"],
    ]) {
      await expect(page.locator(`label[for="${id}"]`)).toHaveText(label);
    }
    // BR-F6: no group for online admission is offered.
    const offered = await field(page, "feesGroupId")
      .locator("option")
      .allInnerTexts();
    expect(offered[0]).toBe("Select Fees Group");
    expect(offered).toContain(GROUP);
    for (const admission of (await feesGroups()).filter(
      (g) => g.isOnlineAdmissionFee,
    )) {
      expect(offered).not.toContain(admission.name);
    }
    await expect(panel(page, "Fees Types")).toContainText(
      "Select a fees group to see its fees.",
    );
    await expect(panel(page, "Students List")).toContainText(
      "Select a class and section to see students.",
    );
    await expect(studentsTable(page).getByRole("columnheader")).toHaveText([
      "All",
      "Admission No",
      "Student Name",
      "Class (Section)",
      "Guardian Name",
      "Mobile Number",
      "Special Discount",
    ]);

    await button(page, "Submit").click();
    await expect(fieldError(page, "feesGroupId")).toHaveText(
      "Select a fees group",
    );
    await expect(fieldError(page, "classId")).toHaveText("Select a class");
    await expect(fieldError(page, "sectionId")).toHaveText("Select a section");
    await expect(fieldError(page, "feesMasterIds")).toHaveText(
      "Select at least one fee",
    );
    await expect(fieldError(page, "studentIds")).toHaveText(
      "Select at least one student",
    );
    expect(await feesAssignsOf(GROUP)).toEqual([]);

    await page.getByRole("link", { name: "Cancel", exact: true }).click();
    await expectPath(page, ASSIGN);
  });

  test("adds ZZ Fees Group for ZZ A: All fees (Total 145.00) × both students", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, NEW);
    await field(page, "feesGroupId").selectOption({ label: GROUP });
    // By due date: ZZ Fee 2 (yesterday) before ZZ Fee 1 (tomorrow).
    await expect(
      feesTable(page).locator("tbody").getByRole("rowheader"),
    ).toHaveText([FEE_2, FEE_1]);
    await expect(feesTable(page).locator("tbody tr")).toHaveText([
      /45\.00/,
      /100\.00/,
    ]);
    const total = feesTable(page).locator("tfoot");
    await expect(total).toHaveText(/Total\s*0\.00/);
    await feeBox(page, FEE_2).check();
    await expect(total).toHaveText(/Total\s*45\.00/);
    await feeBox(page, FEE_2).uncheck();
    await page.getByRole("checkbox", { name: "Select all fees" }).check();
    await expect(feeBox(page, FEE_1)).toBeChecked();
    await expect(feeBox(page, FEE_2)).toBeChecked();
    await expect(total).toHaveText(/Total\s*145\.00/);

    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    await expect(studentsTable(page).getByRole("rowheader")).toHaveText([
      nameOf(S1),
      nameOf(S2),
    ]);
    const cells = await cellsOf(studentRow(page, S1));
    expect(cells.slice(1, 5)).toEqual([
      S1.admissionNo,
      nameOf(S1),
      CLASS_SECTION,
      GUARDIAN.name,
    ]);
    expect(cells[5]?.replace(/\D/g, "")).toBe(
      GUARDIAN.phone.replace(/\D/g, ""),
    );
    expect(cells[6]).toBe("—");

    await field(page, "gender").selectOption({ label: "Male" });
    await expect(studentsTable(page).getByRole("rowheader")).toHaveText([
      nameOf(S1),
    ]);
    await field(page, "gender").selectOption({ label: "Select Gender" });
    await page.getByRole("checkbox", { name: "Select all students" }).check();
    await expect(studentBox(page, S1)).toBeChecked();
    await expect(studentBox(page, S2)).toBeChecked();

    await button(page, "Submit").click();
    await expect(
      toast(page, "4 fees assigned, 0 skipped (already assigned)"),
    ).toBeVisible();
    await expectPath(page, ASSIGN);
    await expect(assignRow(page)).toBeVisible();
    expect(await cellsOf(assignRow(page))).toEqual([
      expect.any(String),
      GROUP,
      CLASS_SECTION,
      "N/A",
      "N/A",
      "",
      "",
    ]);
    await page.reload();
    await expect(assignRow(page)).toHaveCount(1);
    expect(
      (await feesAssignsOf(GROUP)).map((a) => [
        a.class,
        a.section,
        a.gender,
        a.category,
      ]),
    ).toEqual([[CLASS, SEC_A, null, null]]);
    expect(await savedFees()).toEqual([
      unpaid(S1, FEE_1, "100.00"),
      unpaid(S1, FEE_2, "45.00"),
      unpaid(S2, FEE_1, "100.00"),
      unpaid(S2, FEE_2, "45.00"),
    ]);
  });

  test("the eye opens the Students List: one line per student per fee, Close and ✕", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${ASSIGN}?q=${encodeURIComponent(GROUP)}`);
    const eye = page.getByRole("button", {
      name: `View the students of ${assignName}`,
    });
    await eye.click();
    const dialog = page.getByRole("dialog", { name: "Students List" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("columnheader")).toHaveText([
      "Admission No",
      "Student Name",
      "Class (Section)",
      "Fees Type",
      "Guardian Name",
      "Mobile Number",
      "Special Discount",
    ]);
    const rows = dialog.locator("tbody tr");
    await expect(rows).toHaveCount(4);
    const lines = await Promise.all(
      [0, 1, 2, 3].map(async (i) => (await cellsOf(rows.nth(i))).slice(0, 4)),
    );
    expect(lines).toEqual([
      [S1.admissionNo, nameOf(S1), CLASS_SECTION, FEE_2],
      [S1.admissionNo, nameOf(S1), CLASS_SECTION, FEE_1],
      [S2.admissionNo, nameOf(S2), CLASS_SECTION, FEE_2],
      [S2.admissionNo, nameOf(S2), CLASS_SECTION, FEE_1],
    ]);
    expect((await cellsOf(rows.nth(0)))[6]).toBe("—");
    // The footer's Close, then the header's ✕ (both named "Close").
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(dialog).toBeHidden();
    await eye.click();
    await expect(dialog).toBeVisible();
    await expect(rows).toHaveCount(4);
    await dialog.getByRole("button", { name: "Close" }).first().click();
    await expect(dialog).toBeHidden();
  });

  test("Add with the same group, class and section opens that assign's Edit page", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, NEW);
    await choosePair(page);
    await expect(
      toast(
        page,
        `${GROUP} is already assigned to ${CLASS_SECTION}. You're editing it.`,
      ),
    ).toBeVisible();
    const [assign] = await feesAssignsOf(GROUP);
    if (!assign) throw new Error("the assign was not saved");
    await expectPath(page, `${ASSIGN}/${assign.id}/edit`);
    await page.waitForLoadState("networkidle");
    await expect(breadcrumb(page)).toHaveText(/Home\s*Fees Assign\s*Edit/);
    await expect((await feesLinks(page)).nth(3)).toHaveAttribute(
      "aria-current",
      "page",
    );
    for (const id of ["feesGroupId", "classId", "sectionId"]) {
      await expect(field(page, id)).toBeDisabled();
    }
    await expect(field(page, "feesGroupId")).toHaveValue(/\d+/);
    await expect(feeBox(page, FEE_1)).toBeChecked();
    await expect(feeBox(page, FEE_2)).toBeChecked();
    await expect(feesTable(page).locator("tfoot")).toHaveText(
      /Total\s*145\.00/,
    );
    for (const s of [S1, S2]) {
      await expect(studentBox(page, s)).toBeChecked();
      await expect(studentRow(page, s)).toContainText("Assigned");
    }
    await expect(button(page, "Update")).toBeVisible();
  });

  test("Edit: Gender = Female still shows the assigned ZZ Student 1; unticking ZZ Student 2 removes 2", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    const [assign] = await feesAssignsOf(GROUP);
    if (!assign) throw new Error("the assign was not saved");
    await open(page, `${ASSIGN}/${assign.id}/edit`);
    await field(page, "gender").selectOption({ label: "Female" });
    // The badge sits right after the name.
    await expect(studentsTable(page).getByRole("rowheader")).toHaveText([
      new RegExp(`^${nameOf(S1)}\\s*Assigned$`),
      new RegExp(`^${nameOf(S2)}\\s*Assigned$`),
    ]);
    await studentBox(page, S2).uncheck();
    await button(page, "Update").click();
    await expect(
      toast(page, "Fees assign updated: 0 added, 2 removed"),
    ).toBeVisible();
    await expectPath(page, ASSIGN);
    await expect(assignRow(page)).toBeVisible();
    expect(await cellsOf(assignRow(page))).toEqual([
      expect.any(String),
      GROUP,
      CLASS_SECTION,
      "N/A",
      "Female",
      "",
      "",
    ]);
    expect(await savedFees()).toEqual([
      unpaid(S1, FEE_1, "100.00"),
      unpaid(S1, FEE_2, "45.00"),
    ]);
    expect((await feesAssignsOf(GROUP))[0]?.gender).toBe("FEMALE");

    // Opened again: the saved filter, and ZZ Student 2 unticked, not tagged.
    await open(page, `${ASSIGN}/${assign.id}/edit`);
    await expect(field(page, "gender")).toHaveValue("FEMALE");
    await expect(studentBox(page, S1)).toBeChecked();
    await expect(studentBox(page, S2)).not.toBeChecked();
    await expect(studentRow(page, S2)).not.toContainText("Assigned");
  });

  test("a fees master students have: Delete is refused, Group, Type and Amount are locked, Due Date still saves", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${MASTERS}?q=${encodeURIComponent(FEE_1)}`);
    const name = `${GROUP} – ${FEE_1}`;
    await button(page, `Delete ${name}`).click();
    await confirmIn(page, `Delete the fees master “${name}”?`);
    await expect(
      toast(
        page,
        "This fees master is assigned to students and can't be deleted.",
      ),
    ).toBeVisible();
    await page.reload();
    await expect(button(page, `Delete ${name}`)).toBeVisible();

    await page.getByRole("link", { name: `Edit ${name}` }).click();
    await page.waitForLoadState("networkidle");
    for (const id of ["feesGroupId", "feesTypeId", "amount"]) {
      await expect(field(page, id)).toBeDisabled();
    }
    await expect(
      page
        .getByText(
          "This fees master is assigned to students, so its group, type and amount can't change.",
        )
        .first(),
    ).toBeVisible();
    await expect(field(page, "amount")).toHaveValue("100.00");
    const later = schoolDay(2);
    await field(page, "dueDate").fill(later);
    await button(page, "Update").click();
    await expect(toast(page, "Fees master updated successfully")).toBeVisible();
    await expectPath(page, MASTERS);
    const saved = (await feesMasters()).find(
      (m) => m.group === GROUP && m.type === FEE_1,
    );
    expect([saved?.dueDate, saved?.amount]).toEqual([later, "100.00"]);
    // ZZ Fee 2's master has fees too.
    expect((await savedFees()).map((fee) => fee[2])).toEqual([
      "100.00",
      "45.00",
    ]);
  });

  test("delete the assign: the dialog names it and its students, and its fees go", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, `${ASSIGN}?q=${encodeURIComponent(GROUP)}`);
    await button(page, `Delete ${assignName}`).click();
    const confirm = page.getByRole("alertdialog", {
      name: `Delete the ${GROUP} assignment for ${CLASS_SECTION}?`,
    });
    await expect(confirm).toContainText(
      "The unpaid fees of its 1 student will be removed.",
    );
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Fees assign deleted successfully")).toBeVisible();
    await expect(assignRow(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("No Data Available")).toBeVisible();
    expect(await feesAssignsOf(GROUP)).toEqual([]);
    expect(await savedFees()).toEqual([]);
  });

  test("re-assigns both fees to ZZ Student 1 only", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, NEW);
    await choosePair(page);
    await page.getByRole("checkbox", { name: "Select all fees" }).check();
    await studentBox(page, S1).check();
    await expect(studentBox(page, S2)).not.toBeChecked();
    await button(page, "Submit").click();
    await expect(
      toast(page, "2 fees assigned, 0 skipped (already assigned)"),
    ).toBeVisible();
    await expectPath(page, ASSIGN);
    expect(await savedFees()).toEqual([
      unpaid(S1, FEE_1, "100.00"),
      unpaid(S1, FEE_2, "45.00"),
    ]);
  });

  test("Student Details ▸ Fees: by due date with today's fine, the totals and Due Fees $146.13; the ZZ teacher sees the same, read-only", async ({
    page,
    browser,
  }) => {
    const id = await studentId(S1);
    const rows = await expectedRows();
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${STUDENTS}/${id}?tab=fees`);
    await expectStudentFees(page, rows, S1_TOTALS);
    await expect(page.getByRole("main")).toContainText(
      "Due Fees$146.13Outstanding balance",
    );

    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher-fees");
    try {
      await showPage(teacher.page, `/teacher/students/${id}?tab=fees`);
      await expectStudentFees(teacher.page, rows, S1_TOTALS);
      await expect(teacher.page.getByRole("main")).toContainText(
        "Due Fees$146.13Outstanding balance",
      );
      const table = studentFeesTable(teacher.page);
      await expect(table.getByRole("link")).toHaveCount(0);
      await expect(table.getByRole("button")).toHaveCount(0);
    } finally {
      await teacher.context.close();
    }
  });

  test("S-04: ZZ Student 1 sees their own fees at /dashboard/fees; ZZ Student 2 has none", async ({
    browser,
  }) => {
    const rows = await expectedRows();
    const s1 = await openAs(browser, studentAccount(S1), "s1");
    try {
      await showPage(s1.page, "/dashboard/fees");
      await expect(s1.page.getByRole("heading", { level: 1 })).toHaveText(
        "Fees",
      );
      await expect(breadcrumb(s1.page)).toHaveText(/Home\s*Fees/);
      const fees = nav(s1.page).getByRole("link", {
        name: "Fees",
        exact: true,
      });
      await expect(fees).toHaveAttribute("href", "/dashboard/fees");
      await expect(fees).toHaveAttribute("aria-current", "page");
      await expectMyFees(s1.page, rows, S1_TOTALS);
    } finally {
      await s1.context.close();
    }

    const s2 = await openAs(browser, studentAccount(S2), "s2");
    try {
      // The student comes from the login: another student's id is ignored.
      const other = await studentId(S1);
      await showPage(s2.page, `/dashboard/fees?student=${other}&id=${other}`);
      await expectMyFees(s2.page, [], NO_FEES);
      await expect(s2.page.getByText("No Data Available")).toBeVisible();
    } finally {
      await s2.context.close();
    }
  });

  test("the ZZ teacher and a student are sent to their own dashboards", async ({
    browser,
    page,
  }) => {
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher");
    try {
      for (const path of [ASSIGN, NEW, `${ASSIGN}/1/edit`]) {
        await showPage(teacher.page, path);
        await expectDashboard(teacher.page, "teacher", TEACHER_ACCOUNT);
      }
    } finally {
      await teacher.context.close();
    }
    await signInViaApi(page, ACCOUNTS.student);
    await showPage(page, ASSIGN);
    await expectDashboard(page, "student", ACCOUNTS.student);
  });

  test("cleans up: the assigns, then the fees masters, types and group, through the UI", async ({
    browser,
  }) => {
    await cleanUp(browser);
    expect(await feesAssignsOf(GROUP)).toEqual([]);
    expect((await feesMasters()).filter((m) => m.group === GROUP)).toEqual([]);
    expect(
      (await feesTypes()).filter((t) => MY_TYPES.includes(t.name)),
    ).toEqual([]);
    expect((await feesGroups()).filter((g) => g.name === GROUP)).toEqual([]);
  });
});

/**
 * Deletes this spec's fees records through the UI, in the working session:
 * the assigns of "ZZ Fees Group" (and so their student fees), then its fees
 * masters, the types "ZZ Fee 1" and "ZZ Fee 2", and the group. Records it
 * did not make are never touched.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${RUN}|fees-assign|cleanup`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const assigns = await feesAssignsOf(GROUP);
    if (assigns.length > 0) {
      await open(page, `${ASSIGN}?q=${encodeURIComponent(GROUP)}&perPage=100`);
      for (const a of assigns.filter((row) => row.group === GROUP)) {
        const name = `${a.group} – ${a.class} (${a.section})`;
        await button(page, `Delete ${name}`).click();
        await confirmIn(
          page,
          `Delete the ${a.group} assignment for ${a.class} (${a.section})?`,
        );
        await expect(
          toast(page, "Fees assign deleted successfully"),
        ).toBeVisible();
        await expect(button(page, `Delete ${name}`)).toHaveCount(0);
      }
    }
    expect(await feesAssignsOf(GROUP)).toEqual([]);

    const masters = (await feesMasters()).filter(
      (m) => m.group === GROUP || MY_TYPES.includes(m.type),
    );
    if (masters.length > 0) {
      await open(page, `${MASTERS}?perPage=100`);
      for (const m of masters) {
        const name = `${m.group} – ${m.type}`;
        await button(page, `Delete ${name}`).click();
        await confirmIn(page, `Delete the fees master “${name}”?`);
        await expect(
          toast(page, "Fees master deleted successfully"),
        ).toBeVisible();
        await expect(button(page, `Delete ${name}`)).toHaveCount(0);
      }
    }
    const types = (await feesTypes()).filter((t) => MY_TYPES.includes(t.name));
    if (types.length > 0) {
      await open(page, `${TYPES}?perPage=100`);
      for (const { name } of types) {
        await button(page, `Delete ${name}`).click();
        await confirmIn(page, "Delete this fees type?");
        await expect(
          toast(page, "Fees type deleted successfully"),
        ).toBeVisible();
      }
    }
    if ((await feesGroups()).some((g) => g.name === GROUP)) {
      await open(page, `${GROUPS}?perPage=100`);
      await button(page, `Delete ${GROUP}`).click();
      await confirmIn(page, "Delete this fees group?");
      await expect(
        toast(page, "Fees group deleted successfully"),
      ).toBeVisible();
    }
  } finally {
    await context.close();
  }
}
