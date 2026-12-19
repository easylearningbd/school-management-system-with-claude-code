// Attendance (A-37 Daily, A-38 Subject, A-39 Daily Attendance Report, S-10
// the student's own, the Attendance tab of Student Details; OQ-20, OQ-21,
// OQ-39), run against the
// TEST database. Its records are this run's only, named "ZZ Test AT<run> …":
// a class "… Class 1" with sections "… ZZ A" and "… ZZ B", departments
// "… Dept" and "… Dept 2", a designation, the ZZ teacher, a guardian, a
// subject "… Sub 1" in ZZ A's Subject Assign, and students ZZ Student 1-4
// in ZZ A (rolls 1-4; 1-2 in "… Dept") and 5 in ZZ B (roll 1), with
// logins. Attendance can't be deleted in the UI, so nothing here is
// cleaned up: the run's records stay in school_test (the report lists
// them; they keep ZZ Sub 1's Subject Assign row and ZZ Student 1, BR-G3).
// Dates are counted from today in school time. Runs after
// homework-submissions.spec.ts.
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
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
  type Account,
} from "./support";
import { attendanceOf, studentsAdmitted, subjectAssignsOf } from "./test-db";

const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ASSIGNS = "/admin/academic/subject-assign";
const GUARDIANS = "/admin/guardians";
const STUDENTS = "/admin/students";
const T_STUDENTS = "/teacher/students";
const DAILY = "/admin/attendance/daily";
const SUBJECT = "/admin/attendance/subject";
const T_DAILY = "/teacher/attendance/daily";
const T_SUBJECT = "/teacher/attendance/subject";
const REPORT = "/admin/attendance/report";
const T_REPORT = "/teacher/attendance/report";
const MINE = "/dashboard/attendance";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test AT${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const DEPT = named("Dept");
const DEPT_2 = named("Dept 2");
const DESIG = named("Desig");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SEC_B = named("ZZ B");
const SUB_1 = { name: named("Sub 1"), code: `ZZAT${RUN_UPPER}-101` };

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|attendance`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const TEACHER = {
  code: `ZZAT-001-${RUN_UPPER}`,
  lastName: `AT${RUN} T1`,
  name: named("T1"),
  email: `zz.at.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 02`,
  password: password(1),
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const GUARDIAN = { name: named("Guardian"), phone: `019 ${RUN_DIGITS} 02` };
const ADMISSION = `ZZAT-${RUN_UPPER}`;
type Kid = {
  admissionNo: string;
  rollNo: string;
  firstName: string;
  lastName: string;
  section: string;
  department: string;
  email: string;
  password: string;
};
/** "ZZ Student <n>" of this run. */
const kid = (
  n: number,
  rollNo: number,
  section: string,
  department: string,
): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  rollNo: String(rollNo),
  firstName: "ZZ Student",
  lastName: `${n} AT${RUN}`,
  section,
  department,
  email: `zz.at.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const S1 = kid(1, 1, SEC_A, DEPT);
const S2 = kid(2, 2, SEC_A, DEPT);
const S3 = kid(3, 3, SEC_A, DEPT_2);
const S4 = kid(4, 4, SEC_A, DEPT_2);
const S5 = kid(5, 1, SEC_B, DEPT);
const IN_A = [S1, S2, S3, S4];
const account = (s: Kid): Account => ({
  role: "student",
  name: nameOf(s),
  email: s.email,
  password: s.password,
});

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
const MONTH = TODAY.slice(0, 7);

/** "2026-12-19" → "19 Dec 2026", as the report writes a date. */
const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
/** "2026-12-19" → "Sat, 19 Dec 2026" (formatWeekdayDate). */
const weekdayDate = (iso: string) =>
  `${new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`))}, ${longDate(iso)}`;
/** "2026-12-01" → "Tuesday 1 December 2026", as Student Details lists days. */
const fullDate = (iso: string) => {
  const day = new Date(`${iso}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(
      day,
    );
  return `${part({ weekday: "long" })} ${day.getUTCDate()} ${part({ month: "long" })} ${day.getUTCFullYear()}`;
};
/** "2026-12" → "December 2026". */
const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
const daysIn = (month: string) =>
  new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
/** A file name's part, as the PDF names are made. */
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nameOf = (s: Kid) => `${s.firstName} ${s.lastName}`;
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const grid = (page: Page) =>
  page.getByRole("table", { name: /^Attendance on / });
const gridRows = (page: Page) => grid(page).locator("tbody tr");
const statusOf = (page: Page, s: Kid, status: string) =>
  page
    .getByRole("radiogroup", { name: `Attendance of ${nameOf(s)}` })
    .getByRole("radio", { name: status, exact: true });
const noteOf = (page: Page, s: Kid) =>
  page.getByRole("textbox", { name: `Note for ${nameOf(s)}` });
const holiday = (page: Page) =>
  page.getByRole("checkbox", { name: "Holiday", exact: true });
const ALREADY_TAKEN =
  "Attendance was already taken for this date. Submitting updates it.";

/** The links of an open sidebar group (the button's aria-controls). */
async function groupLinks(page: Page, group: string): Promise<Locator> {
  const toggle = nav(page).getByRole("button", { name: group, exact: true });
  const id = await toggle.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}

/** Each statistics card as its lines: label, figure, caption. */
async function statCards(page: Page): Promise<string[][]> {
  const cards = page
    .getByRole("region", { name: "Attendance Statistics" })
    .locator("section");
  return (await cards.allInnerTexts()).map((text) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  );
}

/** The cards' figures, after the page shows `total` students. */
async function expectFigures(page: Page, figures: string[]): Promise<void> {
  await expect
    .poll(async () => (await statCards(page)).map((card) => card[1]))
    .toEqual(figures);
}

/** Waits for the grid's rows, then compares their first four cells. */
async function expectStudents(page: Page, kids: Kid[]): Promise<void> {
  await expect(gridRows(page)).toHaveCount(kids.length);
  const result: string[][] = [];
  for (let index = 0; index < kids.length; index++) {
    const cells = await gridRows(page)
      .nth(index)
      .locator("th, td")
      .allInnerTexts();
    result.push(cells.slice(0, 4).map((text) => text.trim()));
  }
  expect(result).toEqual(
    kids.map((s) => [
      nameOf(s),
      s.rollNo,
      s.admissionNo,
      `${CLASS} (${s.section})`,
    ]),
  );
}

/** Fills the Daily card and searches; waits for the grid. */
async function searchDaily(
  page: Page,
  section: string,
  date: string,
  department?: string,
): Promise<void> {
  await field(page, "class").selectOption({ label: CLASS });
  await field(page, "section").selectOption({ label: section });
  if (department) {
    await field(page, "department").selectOption({ label: department });
  }
  await field(page, "date").fill(date);
  await button(page, "Search").click();
  await expect(page).toHaveURL(new RegExp(`[?&]date=${date}`));
  await expect(grid(page)).toBeVisible();
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|attendance|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

/** This run's records on `date`, as [admission no, status, note]. */
async function savedOn(
  date: string,
  table: "attendance" | "subject_attendance" = "attendance",
) {
  return (await attendanceOf(prefix, table))
    .filter((record) => record.date === date)
    .map((record) => [record.admissionNo, record.status, record.note]);
}

// ------------------------------------------------------------------ Set-up

async function addNameStatus(page: Page, path: string, name: string) {
  await showPage(page, `${path}?perPage=100`);
  await field(page, "name").fill(name);
  await button(page, "Submit").click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addTeacher(page: Page) {
  await showPage(page, `${STAFF}/new`);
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
  await showPage(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(s.admissionNo);
  await field(page, "rollNo").fill(s.rollNo);
  await field(page, "firstName").fill(s.firstName);
  await field(page, "lastName").fill(s.lastName);
  await field(page, "dateOfBirth").fill("2016-02-03");
  await field(page, "departmentId").selectOption({ label: s.department });
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: s.section });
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

// ------------------------------------------------------------------ Tests

test.describe("Attendance: daily and subject", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test("makes its class, departments, subject, teacher and students", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DEPARTMENTS, DEPT_2);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addTeacher(page);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await button(page, "Submit").click();
    await expectPath(page, SETUPS);

    await showPage(page, `${SUBJECTS}/new`);
    await field(page, "name").fill(SUB_1.name);
    await field(page, "code").fill(SUB_1.code);
    await field(page, "category").selectOption({ label: "Mandatory" });
    await field(page, "type").selectOption({ label: "Theory" });
    await button(page, "Submit").click();
    await expectPath(page, SUBJECTS);
    await showPage(page, `${ASSIGNS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    await field(page, "rows-0-subjectId").selectOption({
      label: `${SUB_1.name} (${SUB_1.code})`,
    });
    await field(page, "rows-0-teacherId").selectOption({
      label: TEACHER.name,
    });
    await button(page, "Submit").click();
    await expectPath(page, ASSIGNS);

    await showPage(page, `${GUARDIANS}/new`);
    await field(page, "name").fill(GUARDIAN.name);
    await field(page, "phone").fill(GUARDIAN.phone);
    await button(page, "Submit").click();
    await expectPath(page, GUARDIANS);
    for (const s of [...IN_A, S5]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(5);
  });

  test("Daily Attendance as designed, in the Attendance menu", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Attendance",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Attendance/);
    expect(await statCards(page)).toEqual([
      ["Total Students", "0", "In Selected Class Section"],
      ["Present", "0", "Present Today"],
      ["Absent", "0", "Absent Today"],
      ["Late", "0", "Late Today"],
      ["Half Day", "0", "Half Day Today"],
    ]);
    const links = await groupLinks(page, "Attendance");
    await expect(links).toHaveText([
      "Daily Attendance",
      "Subject Attendance",
      "Daily Attendance Report",
    ]);
    await expect(links.nth(0)).toHaveAttribute("aria-current", "page");
    await expect(links.nth(2)).toHaveAttribute("href", REPORT);

    const filtering = page.getByRole("form", { name: "Filtering" });
    for (const name of ["Class", "Section", "Select Department"]) {
      await expect(
        filtering.getByRole("combobox", { name, exact: true }),
      ).toBeVisible();
    }
    await expect(
      filtering.getByRole("textbox", { name: "Date", exact: true }),
    ).toBeVisible();
    await expect(field(page, "date")).toHaveValue(TODAY);
    await expect(grid(page)).toHaveCount(0);

    // Search without a class and section.
    await button(page, "Search").click();
    await expect(fieldError(page, "class")).toHaveText("Select a class");
    await expect(fieldError(page, "section")).toHaveText("Select a section");
    await expectPath(page, DAILY);
  });

  test("refuses tomorrow: Date can't be in the future", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await field(page, "class").selectOption({ label: CLASS });
    await field(page, "section").selectOption({ label: SEC_A });
    await field(page, "date").fill(schoolDay(1));
    await button(page, "Search").click();
    await expect(fieldError(page, "date")).toHaveText(
      "Date can't be in the future",
    );
    await expectPath(page, DAILY);
    await expect(grid(page)).toHaveCount(0);

    // A link with tomorrow's date shows the same message and no grid.
    const classId = await field(page, "class").inputValue();
    const sectionId = await field(page, "section").inputValue();
    await showPage(
      page,
      `${DAILY}?class=${classId}&section=${sectionId}&date=${schoolDay(1)}`,
    );
    await expect(fieldError(page, "date")).toHaveText(
      "Date can't be in the future",
    );
    await expect(grid(page)).toHaveCount(0);
  });

  test("the admin takes ZZ A's attendance today; a refresh shows it again", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await searchDaily(page, SEC_A, TODAY);
    await expectStudents(page, IN_A);
    await expectFigures(page, ["4", "0", "0", "0", "0"]);
    await expect(page.getByText(ALREADY_TAKEN)).toHaveCount(0);
    for (const s of IN_A)
      await expect(statusOf(page, s, "Present")).toBeChecked();

    await statusOf(page, S2, "Late").check();
    await noteOf(page, S2).fill("Bus was late");
    await statusOf(page, S3, "Absent").check();
    await statusOf(page, S4, "Half Day").check();
    await button(page, "Submit").click();
    await expect(toast(page, "Attendance saved successfully")).toBeVisible();
    // Present, Absent, Late, Half Day.
    await expectFigures(page, ["4", "1", "1", "1", "1"]);
    await expect(page.getByText(ALREADY_TAKEN)).toBeVisible();

    expect(await savedOn(TODAY)).toEqual([
      [S1.admissionNo, "PRESENT", null],
      [S2.admissionNo, "LATE", "Bus was late"],
      [S3.admissionNo, "ABSENT", null],
      [S4.admissionNo, "HALF_DAY", null],
    ]);
    const records = await attendanceOf(prefix);
    for (const record of records) {
      expect(record.className).toBe(CLASS);
      expect(record.sectionName).toBe(SEC_A);
      expect(record.createdBy).toBe(ACCOUNTS.admin.email);
    }

    await showPage(page);
    await expect(grid(page)).toBeVisible();
    await expect(page.getByText(ALREADY_TAKEN)).toBeVisible();
    await expect(statusOf(page, S1, "Present")).toBeChecked();
    await expect(statusOf(page, S2, "Late")).toBeChecked();
    await expect(noteOf(page, S2)).toHaveValue("Bus was late");
    await expect(statusOf(page, S3, "Absent")).toBeChecked();
    await expect(statusOf(page, S4, "Half Day")).toBeChecked();
    await expectFigures(page, ["4", "1", "1", "1", "1"]);
  });

  test("changing two rows updates them: the record count stays", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await searchDaily(page, SEC_A, TODAY);
    const before = (await attendanceOf(prefix)).map((record) => record.id);
    await statusOf(page, S1, "Absent").check();
    await noteOf(page, S1).fill("Fever");
    await statusOf(page, S3, "Present").check();
    await button(page, "Submit").click();
    await expect(toast(page, "Attendance saved successfully")).toBeVisible();
    await expectFigures(page, ["4", "1", "1", "1", "1"]);

    expect(await savedOn(TODAY)).toEqual([
      [S1.admissionNo, "ABSENT", "Fever"],
      [S2.admissionNo, "LATE", "Bus was late"],
      [S3.admissionNo, "PRESENT", null],
      [S4.admissionNo, "HALF_DAY", null],
    ]);
    expect((await attendanceOf(prefix)).map((record) => record.id)).toEqual(
      before,
    );
    await showPage(page);
    await expect(statusOf(page, S1, "Absent")).toBeChecked();
    await expect(noteOf(page, S1)).toHaveValue("Fever");
  });

  test("Holiday saves the class-section as H; a department lists its students only", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await searchDaily(page, SEC_A, YESTERDAY);
    await expect(holiday(page)).toBeEnabled();
    await holiday(page).check();
    for (const s of IN_A) {
      await expect(statusOf(page, s, "Present")).toBeDisabled();
      await expect(noteOf(page, s)).toBeDisabled();
    }
    await button(page, "Submit").click();
    await expect(toast(page, "Attendance saved successfully")).toBeVisible();
    expect(await savedOn(YESTERDAY)).toEqual(
      IN_A.map((s) => [s.admissionNo, "HOLIDAY", null]),
    );
    // A holiday counts as none of the cards' statuses.
    await expectFigures(page, ["4", "0", "0", "0", "0"]);
    await showPage(page);
    await expect(holiday(page)).toBeChecked();
    await expect(page.getByText(ALREADY_TAKEN)).toBeVisible();

    await showPage(page, DAILY);
    await searchDaily(page, SEC_A, TODAY, DEPT);
    await expect(page).toHaveURL(/[?&]department=\d+/);
    await expectStudents(page, [S1, S2]);
    await expectFigures(page, ["2", "0", "1", "1", "0"]);
    await expect(holiday(page)).toBeDisabled();
    await expect(
      page.getByText("Clear Department to mark a holiday"),
    ).toBeVisible();
  });

  test("Subject Attendance for ZZ Sub 1: saved apart from daily attendance", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, SUBJECT);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Subject Attendance",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Subject Attendance/);
    expect((await statCards(page)).map((card) => card[0])).toEqual([
      "Total Students",
      "Present",
      "Absent",
      "Late",
      "Half Day",
      "Leave",
    ]);
    expect((await statCards(page))[5]).toEqual(["Leave", "0", "Leave Today"]);
    await expect(field(page, "date")).toHaveValue("");
    await expect(field(page, "date")).toHaveAttribute(
      "placeholder",
      "Select a date",
    );
    await expect(field(page, "subject")).toBeDisabled();

    await button(page, "Search").click();
    await expect(fieldError(page, "date")).toHaveText("Select a date");
    await expect(fieldError(page, "subject")).toHaveText("Select a subject");

    const dailyBefore = await attendanceOf(prefix);
    await field(page, "date").fill(TODAY);
    await field(page, "class").selectOption({ label: CLASS });
    await field(page, "section").selectOption({ label: SEC_A });
    await field(page, "subject").selectOption({ label: SUB_1.name });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expectStudents(page, IN_A);
    await expect(holiday(page)).toHaveCount(0);
    // Subject attendance starts from its own records: none yet.
    for (const s of IN_A)
      await expect(statusOf(page, s, "Present")).toBeChecked();
    await expect(page.getByText(ALREADY_TAKEN)).toHaveCount(0);

    await statusOf(page, S4, "Absent").check();
    await noteOf(page, S4).fill("Left early");
    await button(page, "Submit").click();
    await expect(
      toast(page, "Subject attendance saved successfully"),
    ).toBeVisible();
    await expectFigures(page, ["4", "3", "1", "0", "0", "0"]);
    expect(await savedOn(TODAY, "subject_attendance")).toEqual([
      [S1.admissionNo, "PRESENT", null],
      [S2.admissionNo, "PRESENT", null],
      [S3.admissionNo, "PRESENT", null],
      [S4.admissionNo, "ABSENT", "Left early"],
    ]);
    expect(
      (await attendanceOf(prefix, "subject_attendance")).every(
        (record) => record.subjectName === SUB_1.name,
      ),
    ).toBe(true);
    // OQ-39: daily attendance is exactly as it was.
    expect(await attendanceOf(prefix)).toEqual(dailyBefore);

    // ZZ B has no Subject Assign: no subject to choose.
    await field(page, "section").selectOption({ label: SEC_B });
    await expect(field(page, "subject").locator("option")).toHaveText([
      "Select Subject",
    ]);
  });

  test("the ZZ teacher has the same pages and menu, any past date", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, TEACHER_ACCOUNT, "t1");
    try {
      await showPage(page, T_DAILY);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Attendance",
      );
      const links = await groupLinks(page, "Attendance");
      await expect(links).toHaveText([
        "Daily Attendance",
        "Subject Attendance",
        "Daily Attendance Report",
      ]);
      await searchDaily(page, SEC_B, schoolDay(-10));
      await expectStudents(page, [S5]);
      await statusOf(page, S5, "Late").check();
      await button(page, "Submit").click();
      await expect(toast(page, "Attendance saved successfully")).toBeVisible();
      const saved = (await attendanceOf(prefix)).filter(
        (record) => record.date === schoolDay(-10),
      );
      expect(
        saved.map((r) => [r.admissionNo, r.sectionName, r.status, r.createdBy]),
      ).toEqual([[S5.admissionNo, SEC_B, "LATE", TEACHER.email]]);

      await showPage(page, T_SUBJECT);
      await field(page, "date").fill(YESTERDAY);
      await field(page, "class").selectOption({ label: CLASS });
      await field(page, "section").selectOption({ label: SEC_A });
      await field(page, "subject").selectOption({ label: SUB_1.name });
      await button(page, "Search").click();
      await expectStudents(page, IN_A);
      await statusOf(page, S1, "Half Day").check();
      await button(page, "Submit").click();
      await expect(
        toast(page, "Subject attendance saved successfully"),
      ).toBeVisible();
      expect(await savedOn(YESTERDAY, "subject_attendance")).toEqual([
        [S1.admissionNo, "HALF_DAY", null],
        [S2.admissionNo, "PRESENT", null],
        [S3.admissionNo, "PRESENT", null],
        [S4.admissionNo, "PRESENT", null],
      ]);
      // Yesterday's daily holiday is untouched.
      expect(await savedOn(YESTERDAY)).toEqual(
        IN_A.map((s) => [s.admissionNo, "HOLIDAY", null]),
      );

      // The report, at the teacher's own address: ZZ B ten days ago.
      await showPage(page, T_REPORT);
      await field(page, "class").selectOption({ label: CLASS });
      await field(page, "section").selectOption({ label: SEC_B });
      await field(page, "date").fill(schoolDay(-10));
      await button(page, "Search").click();
      const day = page.getByRole("table", {
        name: `Attendance of ${CLASS} (${SEC_B}) on ${longDate(schoolDay(-10))}`,
      });
      await expect(day.locator("tbody tr")).toHaveCount(1);
      await expect(day.locator("tbody tr").first()).toContainText(nameOf(S5));
      await expect(day.locator("tbody tr").first()).toContainText("Late");
    } finally {
      await context.close();
    }
  });

  test("the Daily Attendance Report: Details View, Short View, Roll Number, Reset, no data", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, REPORT);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Attendance",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Attendance/);
    const links = await groupLinks(page, "Attendance");
    await expect(links.nth(2)).toHaveAttribute("aria-current", "page");
    // The defaults: Details View reads the Date (today); Month is this
    // month, disabled.
    await expect(field(page, "view")).toHaveValue("details");
    await expect(field(page, "month")).toHaveValue(MONTH);
    await expect(field(page, "month")).toBeDisabled();
    await expect(field(page, "date")).toHaveValue(TODAY);
    await expect(field(page, "roll")).toHaveValue("");
    await expect(button(page, "Print Now")).toHaveCount(0);

    // Details View for today: the records saved above.
    await field(page, "class").selectOption({ label: CLASS });
    await field(page, "section").selectOption({ label: SEC_A });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]view=details/);
    await expect(page).toHaveURL(new RegExp(`[?&]date=${TODAY}`));
    const day = page.getByRole("table", {
      name: `Attendance of ${CLASS} (${SEC_A}) on ${longDate(TODAY)}`,
    });
    await expect(day.locator("tbody tr")).toHaveCount(4);
    const cellsOf = async (row: Locator) =>
      (await row.locator("th, td").allInnerTexts()).map((t) => t.trim());
    const rows: string[][] = [];
    for (const row of await day.locator("tbody tr").all()) {
      rows.push(await cellsOf(row));
    }
    const classSection = `${CLASS} (${SEC_A})`;
    expect(rows).toEqual([
      [
        nameOf(S1),
        "1",
        S1.admissionNo,
        classSection,
        "Absent",
        longDate(TODAY),
        "Fever",
      ],
      [
        nameOf(S2),
        "2",
        S2.admissionNo,
        classSection,
        "Late",
        longDate(TODAY),
        "Bus was late",
      ],
      [
        nameOf(S3),
        "3",
        S3.admissionNo,
        classSection,
        "Present",
        longDate(TODAY),
        "",
      ],
      [
        nameOf(S4),
        "4",
        S4.admissionNo,
        classSection,
        "Half Day",
        longDate(TODAY),
        "",
      ],
    ]);
    const summary = page.locator('dl[aria-label="Summary"]').filter({
      visible: true,
    });
    expect(
      (await summary.innerText())
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean),
    ).toEqual([
      "Total Students",
      "4",
      "Present (P)",
      "1",
      "Late (L)",
      "1",
      "Absent (A)",
      "1",
      "Half Day (F)",
      "1",
    ]);
    const sheetHeader = page
      .locator("header", { hasText: "ATTENDANCE REPORT" })
      .filter({ visible: true });
    await expect(sheetHeader).toContainText(`Class: ${CLASS}`);
    await expect(sheetHeader).toContainText(`Section: ${SEC_A}`);
    await expect(sheetHeader).toContainText(`Date/Period: ${longDate(TODAY)}`);
    await expect(sheetHeader).toContainText("Total Students: 4");
    await expect(sheetHeader).toContainText("Printed At: ");

    // Printed, only the sheet shows, with every row.
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
    await expect(page.getByRole("form", { name: "Filtering" })).toBeHidden();
    await expect(button(page, "Print Now")).toBeHidden();
    await expect(day).toBeVisible();
    await expect(day.locator("tbody tr")).toHaveCount(4);
    await page.emulateMedia({ media: "screen" });

    // PDF Download: a PDF named after the class, section and date.
    const download = page.waitForEvent("download");
    await button(page, "PDF Download").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(
      `attendance-report-${slug(CLASS)}-${slug(SEC_A)}-${TODAY}.pdf`,
    );
    const bytes = await readFile(await file.path());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");

    // Roll Number 2: that student only; 99: no such student.
    await field(page, "roll").fill("2");
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]roll=2/);
    await expect(day.locator("tbody tr")).toHaveCount(1);
    expect(await cellsOf(day.locator("tbody tr").first())).toEqual([
      nameOf(S2),
      "2",
      S2.admissionNo,
      classSection,
      "Late",
      longDate(TODAY),
      "Bus was late",
    ]);
    await expect(sheetHeader).toContainText("Total Students: 1");
    await field(page, "roll").fill("99");
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]roll=99/);
    await expect(
      page
        .getByText(`No student with roll 99 in ${classSection}.`)
        .filter({ visible: true }),
    ).toBeVisible();

    // Short View for this month: a column per day, a letter per record,
    // and the month's percentage (Holiday not counted).
    await field(page, "roll").fill("");
    await field(page, "view").selectOption("short");
    await expect(field(page, "month")).toBeEnabled();
    await expect(field(page, "date")).toBeDisabled();
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]view=short/);
    const month = page.getByRole("table", {
      name: `Attendance of ${classSection} in ${monthName(MONTH)}`,
    });
    const days = daysIn(MONTH);
    await expect(month.locator("thead th")).toHaveText([
      "Student",
      ...Array.from({ length: days }, (_, i) => String(i + 1)),
      "%",
    ]);
    await expect(month.locator("tbody tr")).toHaveCount(4);
    const today = Number(TODAY.slice(8, 10));
    const letterOn = (row: number, date: number) =>
      month
        .locator("tbody tr")
        .nth(row)
        .locator("td")
        .nth(date - 1)
        .locator('[aria-hidden="true"]');
    await expect(letterOn(0, today)).toHaveText("A");
    await expect(letterOn(1, today)).toHaveText("L");
    await expect(letterOn(2, today)).toHaveText("P");
    await expect(letterOn(3, today)).toHaveText("F");
    if (YESTERDAY.startsWith(MONTH)) {
      await expect(letterOn(0, today - 1)).toHaveText("H");
    }
    await expect(month.locator("tbody tr td:last-child")).toHaveText([
      "0.00%",
      "100.00%",
      "100.00%",
      "50.00%",
    ]);
    await expect(month.locator("tbody tr").first().locator("th")).toContainText(
      `${nameOf(S1)}Roll 1`,
    );
    await expect(sheetHeader).toContainText(`Date/Period: ${monthName(MONTH)}`);

    // Reset: the bare page and its defaults again.
    await button(page, "Reset").click();
    await expect(page).toHaveURL(
      (url) => url.pathname === REPORT && url.search === "",
    );
    await expect(field(page, "view")).toHaveValue("details");
    await expect(field(page, "class")).toHaveValue("");
    await expect(month).toHaveCount(0);
    await expect(button(page, "Print Now")).toHaveCount(0);

    // A class-section with no students and no records: No Data Available.
    await field(page, "class").selectOption({ label: "One" });
    const firstSection = await field(page, "section")
      .locator("option")
      .nth(1)
      .getAttribute("value");
    await field(page, "section").selectOption(firstSection ?? "");
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]section=\d+/);
    await expect(
      page.getByText("No Data Available").filter({ visible: true }),
    ).toBeVisible();
    await expect(sheetHeader).toContainText("Total Students: 0");
  });

  test("S-10: ZZ Student 1 sees their own attendance, Short and Details View", async ({
    browser,
    page: adminPage,
  }) => {
    test.setTimeout(120_000);
    const { context, page } = await openAs(browser, account(S1), "s1-own");
    try {
      await showPage(page, MINE);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Attendance",
      );
      await expect(breadcrumb(page)).toHaveText(/Home\s*Attendance/);
      await expect(
        nav(page).getByRole("link", { name: "Attendance", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(field(page, "view")).toHaveValue("short");
      await expect(field(page, "view").locator("option")).toHaveText([
        "Select an item",
        "Short View",
        "Details View",
      ]);
      await expect(field(page, "month")).toHaveValue(MONTH);
      await expect(field(page, "date")).toHaveValue("");
      await expect(field(page, "date")).toBeDisabled();

      // Short View of this month: one row of days.
      const sheetHeader = page
        .locator("header", { hasText: "ATTENDANCE REPORT" })
        .filter({ visible: true });
      await expect(sheetHeader).toContainText(`Student Name: ${nameOf(S1)}`);
      await expect(sheetHeader).toContainText(`Class: ${CLASS} (${SEC_A})`);
      await expect(sheetHeader).toContainText(
        `Date/Period: ${monthName(MONTH)}`,
      );
      await expect(
        page.getByText("Status:").filter({ visible: true }),
      ).toBeVisible();
      const grid = page.getByRole("table", {
        name: `Attendance of ${nameOf(S1)} in ${monthName(MONTH)}`,
      });
      const days = daysIn(MONTH);
      await expect(grid.locator("thead th")).toHaveText(
        Array.from({ length: days }, (_, i) => String(i + 1)),
      );
      await expect(grid.locator("tbody tr")).toHaveCount(1);
      const today = Number(TODAY.slice(8, 10));
      const cells = grid.locator("tbody td");
      await expect(cells).toHaveCount(days);
      await expect(
        cells.nth(today - 1).locator('[aria-hidden="true"]'),
      ).toHaveText("A");
      const letters = YESTERDAY.startsWith(MONTH) ? 2 : 1;
      if (letters === 2) {
        await expect(
          cells.nth(today - 2).locator('[aria-hidden="true"]'),
        ).toHaveText("H");
      }
      await expect(grid.locator("tbody td [title]")).toHaveCount(letters);

      // Print: the sheet alone. PDF: named after the admission no and month.
      await page.emulateMedia({ media: "print" });
      await expect(page.getByRole("form", { name: "Filtering" })).toBeHidden();
      await expect(grid).toBeVisible();
      await page.emulateMedia({ media: "screen" });
      const download = page.waitForEvent("download");
      await button(page, "Pdf Download").click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(
        `attendance-${slug(S1.admissionNo)}-${MONTH}.pdf`,
      );
      expect(
        (await readFile(await file.path())).subarray(0, 5).toString(),
      ).toBe("%PDF-");

      // Details View: newest first.
      await field(page, "view").selectOption("details");
      await expect(field(page, "date")).toBeEnabled();
      await button(page, "Search").click();
      await expect(page).toHaveURL(/[?&]view=details/);
      const list = page.getByRole("table", {
        name: `Attendance of ${nameOf(S1)} in ${monthName(MONTH)}`,
      });
      const expected = [[weekdayDate(TODAY), "Absent", "Fever"]];
      if (letters === 2) expected.push([weekdayDate(YESTERDAY), "Holiday", ""]);
      const rowsOf = async () => {
        const result: string[][] = [];
        for (const row of await list.locator("tbody tr").all()) {
          result.push(
            (await row.locator("th, td").allInnerTexts()).map((t) => t.trim()),
          );
        }
        return result;
      };
      await expect(list.locator("tbody tr")).toHaveCount(expected.length);
      expect(await rowsOf()).toEqual(expected);

      // Another student's id in the URL changes nothing.
      await showPage(page, `${page.url()}&student=1&studentId=1`);
      await expect(list.locator("tbody tr")).toHaveCount(expected.length);
      expect(await rowsOf()).toEqual(expected);

      // The Date narrows the Details View to that day.
      await field(page, "date").fill(TODAY);
      await button(page, "Search").click();
      await expect(page).toHaveURL(new RegExp(`[?&]date=${TODAY}`));
      const oneDay = page.getByRole("table", {
        name: `Attendance of ${nameOf(S1)} in ${longDate(TODAY)}`,
      });
      await expect(oneDay.locator("tbody tr")).toHaveCount(1);
      await expect(oneDay.locator("tbody tr")).toContainText("Fever");

      // S5's record ten days ago (ZZ B) is not S1's.
      await showPage(
        page,
        `${MINE}?view=details&month=${schoolDay(-10).slice(0, 7)}&date=${schoolDay(-10)}`,
      );
      await expect(
        page.getByText("No Data Available").filter({ visible: true }),
      ).toBeVisible();
    } finally {
      await context.close();
    }

    // Staff are sent to their own dashboard.
    await signInViaApi(adminPage, ACCOUNTS.admin);
    await adminPage.goto(MINE);
    await expectPath(adminPage, HOME.admin.path);
  });

  test("Student Details ▸ Attendance of ZZ Student 1, as admin and teacher", async ({
    browser,
  }) => {
    // The manual sum: S1's daily records (all in this session), newest first.
    const records = (await attendanceOf(prefix))
      .filter((record) => record.admissionNo === S1.admissionNo)
      .reverse();
    expect(records.length).toBeGreaterThan(0);
    const count = (status: string) =>
      records.filter((record) => record.status === status).length;
    const [present, late, absent, half] = [
      count("PRESENT"),
      count("LATE"),
      count("ABSENT"),
      count("HALF_DAY"),
    ];
    // Holiday and Leave don't count (OQ-22).
    const counted = records.length - count("HOLIDAY") - count("LEAVE");
    // A Half Day is half a day attended.
    const percent =
      counted === 0
        ? "—"
        : `${(Math.round(((present + late + half / 2) / counted) * 10_000) / 100).toFixed(2)}%`;
    const tiles = [
      ["Total", String(counted)],
      ["Attended", String(present + late + half)],
      ["Absent", String(absent)],
      ["Late", String(late)],
      ["Half", String(half)],
      ["Leave", String(count("LEAVE"))],
    ];
    const label: Record<string, string> = {
      PRESENT: "Present",
      LATE: "Late",
      ABSENT: "Absent",
      HALF_DAY: "Half Day",
      HOLIDAY: "Holiday",
    };
    const rows = records.map((record) =>
      [fullDate(record.date), label[record.status], record.note ?? ""]
        .join("\t")
        .trim(),
    );
    const [student] = (await studentsAdmitted(ADMISSION)).filter(
      (row) => row.admissionNo === S1.admissionNo,
    );
    expect(student).toBeDefined();

    for (const [who, path, tag] of [
      [ACCOUNTS.admin, STUDENTS, "details-admin"],
      [TEACHER_ACCOUNT, T_STUDENTS, "details-teacher"],
    ] as const) {
      const { context, page } = await openAs(browser, who, tag);
      try {
        await showPage(page, `${path}/${student?.id}?tab=attendance`);
        await expect(
          page.getByRole("link", { name: "Attendance", exact: true }),
        ).toHaveAttribute("aria-current", "page");
        const overview = page
          .locator("section")
          .filter({
            has: page.getByRole("heading", { name: "Attendance Overview" }),
          })
          .last();
        const figures = (await overview.locator("section").allInnerTexts()).map(
          (text) =>
            text
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
        );
        expect(figures).toEqual(tiles);
        const top = page
          .locator("section")
          .filter({ has: page.getByText(/^\d+ Leaves$/) })
          .last();
        await expect(top).toContainText("Attendance");
        await expect(top).toContainText(percent);
        await expect(top).toContainText("0 Leaves");
        const table = page.getByRole("table", {
          name: "Attendance",
          exact: true,
        });
        await expect(table.getByRole("columnheader")).toHaveText([
          "Date",
          "Attendance",
          "Note",
        ]);
        const shown = (await table.locator("tbody tr").allInnerTexts()).map(
          (text) => text.trim(),
        );
        expect(shown).toEqual(rows.slice(0, 10));
        await expect(page.getByText("Per Page")).toBeVisible();
        // A refresh shows the same.
        await showPage(page);
        expect(
          (await table.locator("tbody tr").allInnerTexts()).map((text) =>
            text.trim(),
          ),
        ).toEqual(shown);
      } finally {
        await context.close();
      }
    }
  });

  test("Subject Assign and Student delete keep what attendance uses (BR-G3)", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, ACCOUNTS.admin, "guards");
    try {
      const pair = `${CLASS} (${SEC_A})`;
      const assignA = `${pair} subject assign`;
      const leftBehind = `${SUB_1.name} has subject attendance in ${pair} and can't be removed.`;
      const itemsOfA = async () =>
        (await subjectAssignsOf(prefix)).find((a) => a.sectionName === SEC_A)
          ?.items ?? [];
      expect(await itemsOfA()).toHaveLength(1);

      // ZZ Sub 1 can't leave ZZ A's assign: another subject in its place.
      await showPage(page, `${ASSIGNS}?perPage=100`);
      await page.getByRole("link", { name: `Edit ${assignA}` }).click();
      await expect(field(page, "rows-0-subjectId")).toBeVisible();
      await page
        .getByRole("button", { name: "Add a subject and teacher" })
        .click();
      const other = await field(page, "rows-1-subjectId")
        .locator("option:not([disabled]):not([value=''])")
        .first()
        .getAttribute("value");
      expect(other).toBeTruthy();
      await field(page, "rows-1-subjectId").selectOption(other ?? "");
      await field(page, "rows-1-teacherId").selectOption({
        label: TEACHER.name,
      });
      await page.getByRole("button", { name: "Remove row 1" }).click();
      await button(page, "Update").click();
      await expect(toast(page, leftBehind)).toBeVisible();
      await showPage(page, `${ASSIGNS}?perPage=100`);
      expect(await itemsOfA()).toHaveLength(1);

      // …nor go with the assign.
      await page.getByRole("button", { name: `Delete ${assignA}` }).click();
      await page
        .getByRole("alertdialog", { name: "Delete this subject assign?" })
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(toast(page, leftBehind)).toBeVisible();
      await showPage(page);
      await expect(
        page.getByRole("link", { name: `Edit ${assignA}` }),
      ).toBeVisible();
      expect(await itemsOfA()).toHaveLength(1);

      // A student with attendance has records: set them Inactive instead.
      await showPage(
        page,
        `${STUDENTS}?${new URLSearchParams({ q: S1.admissionNo })}`,
      );
      await page
        .getByRole("button", {
          name: `Delete ${nameOf(S1)} (${S1.admissionNo})`,
        })
        .click();
      await page
        .getByRole("alertdialog", { name: `Delete ${nameOf(S1)}?` })
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(
        toast(
          page,
          "This student has records and can't be deleted. Set the student Inactive instead.",
        ),
      ).toBeVisible();
      await showPage(page);
      expect(await studentsAdmitted(ADMISSION)).toHaveLength(5);
    } finally {
      await context.close();
    }
  });

  test("a student can't open the attendance pages", async ({ browser }) => {
    const { context, page } = await openAs(browser, account(S1), "s1");
    try {
      for (const path of [
        DAILY,
        SUBJECT,
        REPORT,
        T_DAILY,
        T_SUBJECT,
        T_REPORT,
      ]) {
        await page.goto(path);
        await expectPath(page, HOME.student.path);
      }
    } finally {
      await context.close();
    }
  });
});
