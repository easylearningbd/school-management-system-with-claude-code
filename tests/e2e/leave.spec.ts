// Leave (A-40 Leave Type, A-41/A-42 the Request Log, S-07/S-08 the
// student's own requests; OQ-22) and approved leave in attendance (BR-T5,
// Student Details' Leave tab, the attendance guard), run against the TEST
// database. Its records are this run's only, named "ZZ Test LV<run> …": a
// class "… Class 1" with section "… ZZ A", a department, a designation, a
// subject assigned to ZZ A, the ZZ teacher, a guardian, ZZ Student 1 and 2
// with logins, the leave type "ZZ Sick Leave <run>", and ZZ A's daily and
// subject attendance of today and yesterday. The seeded leave types are
// only read. ZZ Student 2's request is deleted; ZZ Student 1's approved
// request stays behind the attendance guard (its Leave attendance can't be
// deleted in the UI), with the leave type it uses. Dates are counted from
// today in school time. Runs after attendance.spec.ts.
import { createHash, randomBytes } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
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
import { attendanceOf, leaveRequestsOf, studentsAdmitted } from "./test-db";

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
const TYPES = "/admin/leave/types";
const REQUESTS = "/admin/leave/requests";
const MINE = "/dashboard/leave";
const DAILY = "/admin/attendance/daily";
const SUBJECT = "/admin/attendance/subject";
const REPORT = "/admin/attendance/report";
const MY_ATTENDANCE = "/dashboard/attendance";
const T_STUDENTS = "/teacher/students";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test LV${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const DEPT = named("Dept");
const DESIG = named("Desig");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SICK = `ZZ Sick Leave ${RUN}`;
const TEMP = `ZZ Temp Leave ${RUN}`;
const SUB = { name: named("Sub 1"), code: `ZZLV${RUN_UPPER}-101` };
const LONG_DESC =
  "A fever, a cold or another illness that keeps the student at home for a day or more.";

const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|leave`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const TEACHER = {
  code: `ZZLV-001-${RUN_UPPER}`,
  lastName: `LV${RUN} T1`,
  name: named("T1"),
  email: `zz.lv.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 03`,
  password: password(1),
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const GUARDIAN = { name: named("Guardian"), phone: `019 ${RUN_DIGITS} 03` };
const ADMISSION = `ZZLV-${RUN_UPPER}`;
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
  lastName: `${n} LV${RUN}`,
  email: `zz.lv.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const S1 = kid(1);
const S2 = kid(2);
const nameOf = (s: Kid) => `ZZ Student ${s.lastName}`;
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
const YESTERDAY = schoolDay(-1);
const TODAY = schoolDay(0);
const TOMORROW = schoolDay(1);
/** "2026-12-19" → "19 Dec 2026". */
const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
const dates = (start: string, end: string) =>
  `${longDate(start)} – ${longDate(end)}`;
const S1_DATES = dates(YESTERDAY, TOMORROW);
const MONTH = TODAY.slice(0, 7);
/** "2026-12" → "December 2026". */
const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));

const pdfFile = (name: string) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(2048)]),
});

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const leaveTable = (page: Page) =>
  page.getByRole("table", { name: "Leave Request", exact: true });
const typeTable = (page: Page) =>
  page.getByRole("table", { name: "Leave Type", exact: true });
const typeRow = (page: Page, name: string) =>
  typeTable(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A row's cells as text, the row header included. */
async function cellsOf(row: ReturnType<Page["getByRole"]>) {
  return (await row.locator("th, td").allInnerTexts()).map((text) =>
    text.trim(),
  );
}

async function confirmIn(page: Page, title: string): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|leave|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

/** This run's requests, as [admission no, status, days, requester, decider]. */
async function savedRequests() {
  return (await leaveRequestsOf(ADMISSION)).map((r) => [
    r.admissionNo,
    r.status,
    r.days,
    r.requestedBy,
    r.approvedBy,
  ]);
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
  await field(page, "firstName").fill("ZZ Student");
  await field(page, "lastName").fill(s.lastName);
  await field(page, "dateOfBirth").fill("2016-02-03");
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

/** Picks the class, section and student on the admin's form. */
async function chooseStudent(page: Page, s: Kid): Promise<void> {
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC_A });
  const student = field(page, "studentId");
  await student.click();
  await student.fill(nameOf(s));
  await page
    .getByRole("option", {
      name: `${nameOf(s)} (${s.admissionNo})`,
      exact: true,
    })
    .click();
}

// ------------------------------------------------------- Attendance helpers

const grid = (page: Page) =>
  page.getByRole("table", { name: /^Attendance on / });
/** The student's name cell on an entry grid: the name and "On Leave". */
const nameCell = (page: Page, s: Kid) =>
  grid(page)
    .getByRole("rowheader")
    .filter({ hasText: nameOf(s) });
const statusOf = (page: Page, s: Kid, status: string) =>
  page
    .getByRole("radiogroup", { name: `Attendance of ${nameOf(s)}` })
    .getByRole("radio", { name: status, exact: true });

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

/** Fills the entry page's card (Subject: with ZZ Sub 1) and searches. */
async function searchAttendance(
  page: Page,
  date: string,
  subject = false,
): Promise<void> {
  await field(page, "class").selectOption({ label: CLASS });
  await field(page, "section").selectOption({ label: SEC_A });
  if (subject) await field(page, "subject").selectOption({ label: SUB.name });
  await field(page, "date").fill(date);
  await button(page, "Search").click();
  await expect(page).toHaveURL(new RegExp(`[?&]date=${date}`));
  await expect(grid(page)).toBeVisible();
}

/** This run's records on `date`, as [admission no, status]. */
async function savedOn(
  date: string,
  table: "attendance" | "subject_attendance" = "attendance",
) {
  return (await attendanceOf(prefix, table))
    .filter((record) => record.date === date)
    .map((record) => [record.admissionNo, record.status]);
}

/** The status legend's letters and labels, in order. */
async function legendOf(page: Page): Promise<string[]> {
  const legend = page
    .locator("p")
    .filter({ hasText: "Status:" })
    .filter({ visible: true })
    .first();
  return (await legend.locator('span[aria-hidden="true"]').allInnerTexts()).map(
    (text) => text.trim(),
  );
}

const LEGEND = [
  "P",
  "Present",
  "L",
  "Late",
  "A",
  "Absent",
  "F",
  "Half Day",
  "H",
  "Holiday",
  "LV",
  "Leave",
];

/** The open sidebar group's links (its button's aria-controls). */
async function groupLinks(page: Page, group: string) {
  const toggle = nav(page).getByRole("button", { name: group, exact: true });
  const id = await toggle.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}

async function studentId(s: Kid): Promise<number> {
  const record = (await studentsAdmitted(ADMISSION)).find(
    (r) => r.admissionNo === s.admissionNo,
  );
  if (!record) throw new Error(`no student ${s.admissionNo}`);
  return record.id;
}

// ------------------------------------------------------------------ Tests

test.describe("Leave: types and requests", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test("makes its class, department, subject, teacher and students", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addTeacher(page);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await button(page, "Submit").click();
    await expectPath(page, SETUPS);
    await showPage(page, `${SUBJECTS}/new`);
    await field(page, "name").fill(SUB.name);
    await field(page, "code").fill(SUB.code);
    await field(page, "category").selectOption({ label: "Mandatory" });
    await field(page, "type").selectOption({ label: "Theory" });
    await button(page, "Submit").click();
    await expectPath(page, SUBJECTS);
    await showPage(page, `${ASSIGNS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    await field(page, "rows-0-subjectId").selectOption({
      label: `${SUB.name} (${SUB.code})`,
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
    for (const s of [S1, S2]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(2);
  });

  test("Leave Type as designed: the seeded types, add, edit, a duplicate, delete", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${TYPES}?perPage=100`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leave Type",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Leave Type/);
    await expect(
      page.getByRole("heading", { level: 2, name: "Add Leave Type" }),
    ).toBeVisible();
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "description")).toHaveAttribute(
      "placeholder",
      "Enter Description",
    );
    await expect(typeTable(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Name",
      "Short Desc",
      "Role",
      "Status",
      "Action",
    ]);
    await expect
      .poll(async () =>
        (await cellsOf(typeRow(page, "Student Sick Leave"))).slice(1, 5),
      )
      .toEqual([
        "Student Sick Leave",
        "Student Sick Leave Type",
        "Student",
        "Active",
      ]);
    await expect
      .poll(async () =>
        (await cellsOf(typeRow(page, "Emergency Leave"))).slice(1, 5),
      )
      .toEqual(["Emergency Leave", "N/A", "Student", "Active"]);

    // Required name.
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");

    await field(page, "name").fill(SICK);
    await field(page, "description").fill(LONG_DESC);
    await button(page, "Submit").click();
    await expect(toast(page, "Leave type created successfully")).toBeVisible();
    const desc = typeRow(page, SICK).getByRole("cell").nth(1);
    await expect(desc).toHaveText(/…$/);
    expect((await desc.innerText()).length).toBeLessThanOrEqual(60);
    await expect(desc.locator("span")).toHaveAttribute("title", LONG_DESC);

    // Another case is the same name.
    await field(page, "name").fill(SICK.toUpperCase());
    await button(page, "Submit").click();
    await expect(fieldError(page, "name")).toHaveText(
      "A leave type with this name already exists",
    );

    await typeRow(page, SICK)
      .getByRole("button", { name: `Edit ${SICK}` })
      .click();
    await expect(
      page.getByRole("heading", { level: 2, name: "Edit Leave Type" }),
    ).toBeVisible();
    await expect(field(page, "description")).toHaveValue(LONG_DESC);
    await field(page, "description").fill("Sick at home");
    await button(page, "Update").click();
    await expect(toast(page, "Leave type updated successfully")).toBeVisible();
    await expect(typeRow(page, SICK).getByRole("cell").nth(1)).toHaveText(
      "Sick at home",
    );

    await field(page, "name").fill(TEMP);
    await button(page, "Submit").click();
    await expect(typeRow(page, TEMP)).toBeVisible();
    await typeRow(page, TEMP)
      .getByRole("button", { name: `Delete ${TEMP}` })
      .click();
    await confirmIn(page, "Delete this leave type?");
    await expect(toast(page, "Leave type deleted successfully")).toBeVisible();
    await expect(typeRow(page, TEMP)).toHaveCount(0);

    // Refreshed: really saved.
    await showPage(page);
    await expect(typeRow(page, SICK).getByRole("cell").nth(1)).toHaveText(
      "Sick at home",
    );
  });

  test("ZZ Student 1 asks for leave: required fields, a PDF, Pending, no overlap, an edit", async ({
    page,
  }) => {
    await signInViaApi(page, account(S1));
    await showPage(page, MINE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leave Request",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Leave Request/);
    await expect(leaveTable(page).getByRole("columnheader")).toHaveText([
      "Sl No",
      "Student",
      "Leave Date",
      "Leave Type",
      "Status",
      "Requested By",
      "Attachment",
      "Action",
    ]);
    await expect(page.getByText("No Data Available")).toBeVisible();

    await page.getByRole("link", { name: "Add Leave Request" }).click();
    await expectPath(page, `${MINE}/new`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Add Leave Request",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Leave Request\s*Add New/);
    await button(page, "Submit").click();
    await expect(fieldError(page, "leaveTypeId")).toHaveText(
      "Select a leave type",
    );
    await expect(fieldError(page, "startDate")).toHaveText(
      "Start Date is required",
    );
    await expect(fieldError(page, "endDate")).toHaveText(
      "End Date is required",
    );
    await field(page, "startDate").fill(TOMORROW);
    await field(page, "endDate").fill(YESTERDAY);
    await button(page, "Submit").click();
    await expect(fieldError(page, "endDate")).toHaveText(
      "End Date can't be before Start Date",
    );

    await field(page, "leaveTypeId").selectOption({ label: SICK });
    await field(page, "startDate").fill(YESTERDAY);
    await field(page, "endDate").fill(TOMORROW);
    await field(page, "description").fill("Fever");
    await page
      .locator("input[type=file][name=attachment]")
      .setInputFiles(pdfFile("doctor-note.pdf"));
    await button(page, "Submit").click();
    await expect(
      toast(page, "Leave request submitted successfully"),
    ).toBeVisible();
    await expectPath(page, MINE);
    const row = leaveTable(page).getByRole("row").nth(1);
    await expect
      .poll(async () => (await cellsOf(row)).slice(0, 7))
      .toEqual([
        "1",
        nameOf(S1),
        `${S1_DATES} / (3 Days)`,
        SICK,
        "PENDING",
        nameOf(S1),
        "View",
      ]);
    await expect(row.getByText("PENDING")).toHaveClass(/warning/);

    // The same days again: refused.
    await showPage(page, `${MINE}/new`);
    await field(page, "leaveTypeId").selectOption({ label: SICK });
    await field(page, "startDate").fill(TODAY);
    await field(page, "endDate").fill(TODAY);
    await button(page, "Submit").click();
    await expect(
      toast(
        page,
        `You already have a pending or approved leave for ${S1_DATES}.`,
      ),
    ).toBeVisible();

    // Still Pending: the pencil opens the form, filled in.
    await showPage(page, MINE);
    await page
      .getByRole("link", { name: `Edit leave request ${S1_DATES}` })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Edit Leave Request",
    );
    await expect(field(page, "startDate")).toHaveValue(YESTERDAY);
    await expect(field(page, "description")).toHaveValue("Fever");
    await expect(page.getByText("doctor-note.pdf")).toBeVisible();
    await field(page, "description").fill("Fever and a cough");
    await button(page, "Update").click();
    await expect(
      toast(page, "Leave request updated successfully"),
    ).toBeVisible();
    await expectPath(page, MINE);

    expect(await leaveRequestsOf(ADMISSION)).toMatchObject([
      {
        admissionNo: S1.admissionNo,
        leaveType: SICK,
        startDate: YESTERDAY,
        endDate: TOMORROW,
        days: 3,
        status: "PENDING",
        description: "Fever and a cough",
        hasAttachment: true,
        requestedBy: S1.email,
        approvedBy: null,
        approvedAt: false,
      },
    ]);
  });

  test("the admin approves it in the Request Log; the student's open form is refused", async ({
    page,
    browser,
  }) => {
    const [request] = await leaveRequestsOf(ADMISSION);
    if (!request) throw new Error("no request from the test before");
    // ZZ Student 1 opens the form while the request is still Pending.
    const student = await openAs(browser, account(S1), "s1-open");
    await showPage(student.page, `${MINE}/${request.id}`);
    await expect(student.page.getByRole("heading", { level: 1 })).toHaveText(
      "Edit Leave Request",
    );

    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, REQUESTS);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leave Request",
    );
    await expect(
      page.getByRole("link", { name: "Add Leave Request" }),
    ).toBeVisible();
    await expect(leaveTable(page).getByRole("columnheader")).toHaveText([
      "Sl No",
      "Student",
      "Date",
      "Leave Type",
      "Status",
      "Requested By",
      "Approved By",
      "Attachment",
      "Action",
    ]);
    const row = leaveTable(page)
      .getByRole("row")
      .filter({ hasText: nameOf(S1) });
    await expect
      .poll(async () => (await cellsOf(row)).slice(1, 8))
      .toEqual([
        nameOf(S1),
        `${S1_DATES} / (3 Days)`,
        SICK,
        "PENDING",
        nameOf(S1),
        "—",
        "View",
      ]);
    // The admin opens the attachment.
    const href = await row
      .getByRole("link", { name: /^View the attachment/ })
      .getAttribute("href");
    expect(href).toMatch(/^\/api\/files\/\d+$/);
    expect((await page.request.get(href ?? "")).status()).toBe(200);

    await row
      .getByRole("link", {
        name: new RegExp(`^Edit ${escape(nameOf(S1))}'s leave request`),
      })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leave Request",
    );
    await expect(
      page.getByRole("heading", { level: 2, name: "Edit Leave Request" }),
    ).toBeVisible();
    await expect(field(page, "role")).toBeDisabled();
    await expect(field(page, "classId")).toHaveValue(/\d+/);
    await expect(field(page, "studentId")).toHaveValue(
      `${nameOf(S1)} (${S1.admissionNo})`,
    );
    await expect(field(page, "status")).toHaveValue("PENDING");
    await field(page, "status").selectOption({ label: "Approved" });
    await button(page, "Update").click();
    await expect(
      toast(page, "Leave request updated successfully"),
    ).toBeVisible();
    await expectPath(page, REQUESTS);
    const approved = leaveTable(page)
      .getByRole("row")
      .filter({ hasText: nameOf(S1) });
    await expect
      .poll(async () => (await cellsOf(approved)).slice(4, 7))
      .toEqual(["APPROVED", nameOf(S1), ACCOUNTS.admin.name]);
    await expect(approved.getByText("APPROVED")).toHaveClass(/success/);
    expect(await savedRequests()).toEqual([
      [S1.admissionNo, "APPROVED", 3, S1.email, ACCOUNTS.admin.email],
    ]);

    // The student's form, opened before: refused, and shown as it is now.
    await student.page.locator("#description").fill("Changed later");
    await button(student.page, "Update").click();
    await expect(
      toast(
        student.page,
        "This request was already reviewed, so it can't be changed.",
      ),
    ).toBeVisible();
    await expect(
      student.page.getByRole("heading", { name: "Leave Request Details" }),
    ).toBeVisible();
    expect((await leaveRequestsOf(ADMISSION))[0]?.description).toBe(
      "Fever and a cough",
    );

    // Decided: only the eye, which opens it read-only.
    await showPage(student.page, MINE);
    const mine = leaveTable(student.page).getByRole("row").nth(1);
    await expect(mine.getByRole("button")).toHaveCount(0);
    await expect(mine.getByRole("link", { name: /^Edit / })).toHaveCount(0);
    await mine
      .getByRole("link", { name: `View leave request ${S1_DATES}` })
      .click();
    const details = student.page.getByRole("main");
    await expect(details).toContainText("Approved By");
    await expect(details).toContainText(ACCOUNTS.admin.name);
    await expect(details).toContainText("3 Days");
    await expect(student.page.locator("#description")).toHaveCount(0);
    await student.context.close();
  });

  test("the admin adds a Rejected request for ZZ Student 2, and a refused overlap for ZZ Student 1", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${REQUESTS}/new`);
    await expect(breadcrumb(page)).toHaveText(/Home\s*Leave Request\s*Add New/);
    await expect(
      page.getByRole("heading", { level: 2, name: "Add Leave Request" }),
    ).toBeVisible();
    await expect(field(page, "status")).toHaveValue("PENDING");
    await button(page, "Submit").click();
    for (const [id, message] of [
      ["classId", "Select a class"],
      ["sectionId", "Select a section"],
      ["studentId", "Select a student"],
      ["leaveTypeId", "Select a leave type"],
      ["startDate", "Start Date is required"],
      ["endDate", "End Date is required"],
    ] as const) {
      await expect(fieldError(page, id)).toHaveText(message);
    }

    await chooseStudent(page, S1);
    await field(page, "leaveTypeId").selectOption({ label: SICK });
    await field(page, "startDate").fill(TOMORROW);
    await field(page, "endDate").fill(TOMORROW);
    await button(page, "Submit").click();
    await expect(
      toast(
        page,
        `${nameOf(S1)} already has a pending or approved leave for ${S1_DATES}.`,
      ),
    ).toBeVisible();

    await showPage(page, `${REQUESTS}/new`);
    await chooseStudent(page, S2);
    await field(page, "leaveTypeId").selectOption({ label: SICK });
    await field(page, "startDate").fill(TODAY);
    await field(page, "endDate").fill(TOMORROW);
    await field(page, "status").selectOption({ label: "Rejected" });
    await button(page, "Submit").click();
    await expect(
      toast(page, "Leave request created successfully"),
    ).toBeVisible();
    await expectPath(page, REQUESTS);
    const row = leaveTable(page)
      .getByRole("row")
      .filter({ hasText: nameOf(S2) });
    await expect
      .poll(async () => (await cellsOf(row)).slice(1, 8))
      .toEqual([
        nameOf(S2),
        `${dates(TODAY, TOMORROW)} / (2 Days)`,
        SICK,
        "REJECTED",
        ACCOUNTS.admin.name,
        ACCOUNTS.admin.name,
        "No Attachment",
      ]);
    await expect(row.getByText("REJECTED")).toHaveClass(/danger/);
    expect(await savedRequests()).toEqual([
      [S1.admissionNo, "APPROVED", 3, S1.email, ACCOUNTS.admin.email],
      [
        S2.admissionNo,
        "REJECTED",
        2,
        ACCOUNTS.admin.email,
        ACCOUNTS.admin.email,
      ],
    ]);

    // A used leave type can't be deleted.
    await showPage(page, `${TYPES}?perPage=100`);
    await typeRow(page, SICK)
      .getByRole("button", { name: `Delete ${SICK}` })
      .click();
    await confirmIn(page, "Delete this leave type?");
    await expect(
      toast(
        page,
        "This leave type is used by leave requests and can't be deleted.",
      ),
    ).toBeVisible();
    await expect(typeRow(page, SICK)).toBeVisible();
  });

  test("only the student and admins see a request: another student gets 404 and 403, the teacher is sent away", async ({
    browser,
  }) => {
    const [request] = await leaveRequestsOf(ADMISSION);
    if (!request) throw new Error("no request from the tests before");
    const admin = await openAs(browser, ACCOUNTS.admin, "admin-file");
    await showPage(admin.page, REQUESTS);
    const href = await leaveTable(admin.page)
      .getByRole("row")
      .filter({ hasText: nameOf(S1) })
      .getByRole("link", { name: /^View the attachment/ })
      .getAttribute("href");
    await admin.context.close();
    if (!href) throw new Error("no attachment link");

    const own = await openAs(browser, account(S1), "s1-file");
    expect((await own.page.request.get(href)).status()).toBe(200);
    await own.context.close();

    const other = await openAs(browser, account(S2), "s2");
    await other.page.goto(`${MINE}/${request.id}`);
    await expect(
      other.page.getByText("This page could not be found."),
    ).toBeVisible();
    expect((await other.page.request.get(href)).status()).toBe(403);
    // Their own list has only their own (Rejected) request.
    await showPage(other.page, MINE);
    await expect(leaveTable(other.page).getByRole("row")).toHaveCount(2);
    await expect(leaveTable(other.page)).toContainText(nameOf(S2));
    await expect(leaveTable(other.page)).not.toContainText(nameOf(S1));
    await other.context.close();

    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher");
    await teacher.page.goto(REQUESTS);
    await expectPath(teacher.page, HOME.teacher.path);
    await teacher.page.goto(TYPES);
    await expectPath(teacher.page, HOME.teacher.path);
    await expect(
      nav(teacher.page).getByRole("button", { name: "Leave", exact: true }),
    ).toHaveCount(0);
    await expect(
      nav(teacher.page).getByRole("link", { name: "Leave", exact: true }),
    ).toHaveCount(0);
    expect((await teacher.page.request.get(href)).status()).toBe(403);
    await teacher.context.close();
  });

  test("deletes ZZ Student 2's request; ZZ Student 1's stays", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, REQUESTS);
    await leaveTable(page)
      .getByRole("row")
      .filter({ hasText: nameOf(S2) })
      .getByRole("button", {
        name: new RegExp(`^Delete ${escape(nameOf(S2))}'s leave request`),
      })
      .click();
    await confirmIn(
      page,
      `Delete ${nameOf(S2)}'s leave request for ${dates(TODAY, TOMORROW)}?`,
    );
    await expect(
      toast(page, "Leave request deleted successfully"),
    ).toBeVisible();
    expect(await savedRequests()).toEqual([
      [S1.admissionNo, "APPROVED", 3, S1.email, ACCOUNTS.admin.email],
    ]);
  });

  test("the menus: Leave ▸ Type, Request Log for the admin, Leave for the student", async ({
    page,
    browser,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${REQUESTS}/new`);
    const links = await groupLinks(page, "Leave");
    await expect(links).toHaveText(["Type", "Request Log"]);
    await expect(links.nth(0)).toHaveAttribute("href", TYPES);
    await expect(links.nth(1)).toHaveAttribute("href", REQUESTS);
    await expect(links.nth(1)).toHaveAttribute("aria-current", "page");
    await links.nth(0).click();
    await expectPath(page, TYPES);
    await expect((await groupLinks(page, "Leave")).nth(0)).toHaveAttribute(
      "aria-current",
      "page",
    );

    const student = await openAs(browser, account(S1), "s1-menu");
    await showPage(student.page, `${MINE}/new`);
    const leave = nav(student.page).getByRole("link", {
      name: "Leave",
      exact: true,
    });
    await expect(leave).toHaveAttribute("href", MINE);
    await expect(leave).toHaveAttribute("aria-current", "page");
    await leave.click();
    await expectPath(student.page, MINE);
    await student.context.close();
  });

  test("Daily Attendance today: ZZ Student 1 is On Leave with Leave chosen; Submit saves Leave", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, DAILY);
    await searchAttendance(page, TODAY);
    await expect(nameCell(page, S1)).toContainText("On Leave");
    await expect(nameCell(page, S2)).not.toContainText("On Leave");
    await expect(statusOf(page, S1, "Leave")).toBeChecked();
    // Only a student on approved leave has the Leave radio.
    await expect(statusOf(page, S2, "Leave")).toHaveCount(0);
    await expect(statusOf(page, S2, "Present")).toBeChecked();
    await button(page, "Submit").click();
    await expect(toast(page, "Attendance saved successfully")).toBeVisible();
    expect(await savedOn(TODAY)).toEqual([
      [S1.admissionNo, "LEAVE"],
      [S2.admissionNo, "PRESENT"],
    ]);
    await showPage(page);
    await expect(grid(page)).toBeVisible();
    await expect(statusOf(page, S1, "Leave")).toBeChecked();
    await expect(nameCell(page, S1)).toContainText("On Leave");

    // Yesterday is covered too, and ZZ Student 1 came: Present, kept as saved.
    await showPage(page, DAILY);
    await searchAttendance(page, YESTERDAY);
    await expect(statusOf(page, S1, "Leave")).toBeChecked();
    await statusOf(page, S1, "Present").check();
    await button(page, "Submit").click();
    await expect(toast(page, "Attendance saved successfully")).toBeVisible();
    expect(await savedOn(YESTERDAY)).toEqual([
      [S1.admissionNo, "PRESENT"],
      [S2.admissionNo, "PRESENT"],
    ]);
    await showPage(page);
    await expect(statusOf(page, S1, "Present")).toBeChecked();
    await expect(nameCell(page, S1)).toContainText("On Leave");
  });

  test("Subject Attendance today: the same, and its Leave card counts 1", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, SUBJECT);
    await searchAttendance(page, TODAY, true);
    await expect(nameCell(page, S1)).toContainText("On Leave");
    await expect(statusOf(page, S1, "Leave")).toBeChecked();
    await expect(statusOf(page, S2, "Leave")).toHaveCount(0);
    expect((await statCards(page))[5]).toEqual(["Leave", "0", "Leave Today"]);
    await button(page, "Submit").click();
    await expect(
      toast(page, "Subject attendance saved successfully"),
    ).toBeVisible();
    await expect
      .poll(async () => (await statCards(page))[5])
      .toEqual(["Leave", "1", "Leave Today"]);
    expect(await savedOn(TODAY, "subject_attendance")).toEqual([
      [S1.admissionNo, "LEAVE"],
      [S2.admissionNo, "PRESENT"],
    ]);
    await showPage(page);
    await expect(statusOf(page, S1, "Leave")).toBeChecked();
    expect((await statCards(page))[5]).toEqual(["Leave", "1", "Leave Today"]);
  });

  test("Student Details: the Leave tab, 3 Leaves on the top card, Leave left out of the Attendance tab's Total", async ({
    page,
    browser,
  }) => {
    const id = await studentId(S1);
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${STUDENTS}/${id}?tab=leave`);
    const main = page.getByRole("main");
    // Present yesterday, Leave today: 1 of 1 counted day.
    await expect(main).toContainText("Attendance100.00%3 Leaves");
    await expect(main).toContainText(
      "Total Request1Approved1Pending0Rejected0",
    );
    const table = page.getByRole("table", { name: "Leave requests" });
    await expect(table.getByRole("columnheader")).toHaveText([
      "Date",
      "Type",
      "Days",
      "Status",
      "Request By",
      "Approved By",
    ]);
    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect
      .poll(async () => cellsOf(rows.first()))
      .toEqual([
        S1_DATES,
        SICK,
        "3",
        "APPROVED",
        nameOf(S1),
        ACCOUNTS.admin.name,
      ]);
    await expect(rows.first().getByText("APPROVED")).toHaveClass(/success/);

    await showPage(page, `${STUDENTS}/${id}?tab=attendance`);
    await expect(main).toContainText("Total1Attended1Absent0Late0Half0Leave1");

    // The teacher sees the same, read-only.
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher-details");
    await showPage(teacher.page, `${T_STUDENTS}/${id}?tab=leave`);
    const teacherMain = teacher.page.getByRole("main");
    await expect(teacherMain).toContainText("Attendance100.00%3 Leaves");
    await expect(teacherMain).toContainText(
      "Total Request1Approved1Pending0Rejected0",
    );
    const teacherTable = teacher.page.getByRole("table", {
      name: "Leave requests",
    });
    await expect(teacherTable.locator("tbody tr")).toHaveCount(1);
    await expect(teacherTable.getByRole("link")).toHaveCount(0);
    await expect(teacherTable.getByRole("button")).toHaveCount(0);
    await teacher.context.close();
  });

  test("the report and the student's attendance show LV, with LV Leave in the legend", async ({
    page,
    browser,
  }) => {
    const today = Number(TODAY.slice(8, 10));
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, REPORT);
    await field(page, "class").selectOption({ label: CLASS });
    await field(page, "section").selectOption({ label: SEC_A });
    await field(page, "view").selectOption("short");
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]view=short/);
    const month = page.getByRole("table", {
      name: `Attendance of ${CLASS} (${SEC_A}) in ${monthName(MONTH)}`,
    });
    const s1 = month.locator("tbody tr").first();
    await expect(
      s1
        .locator("td")
        .nth(today - 1)
        .locator('[aria-hidden="true"]'),
    ).toHaveText("LV");
    // Leave is not counted: Present yesterday (this month) makes 100%.
    await expect(s1.locator("td").last()).toHaveText(
      YESTERDAY.startsWith(MONTH) ? "100.00%" : "—",
    );
    expect(await legendOf(page)).toEqual(LEGEND);

    const student = await openAs(browser, account(S1), "s1-attendance");
    await showPage(student.page, MY_ATTENDANCE);
    const own = student.page.getByRole("table", {
      name: `Attendance of ${nameOf(S1)} in ${monthName(MONTH)}`,
    });
    await expect(
      own
        .locator("tbody td")
        .nth(today - 1)
        .locator('[aria-hidden="true"]'),
    ).toHaveText("LV");
    expect(await legendOf(student.page)).toEqual(LEGEND);
    await student.context.close();
  });

  test("the attendance guard keeps ZZ Student 1's approved leave: no Pending, no shorter dates, no delete", async ({
    page,
  }) => {
    const [request] = await leaveRequestsOf(ADMISSION);
    if (!request) throw new Error("no request from the tests before");
    const guard = `Attendance already records Leave for ${nameOf(S1)} on ${longDate(TODAY)}. Change that attendance first.`;
    const edit = `${REQUESTS}/${request.id}/edit`;
    await signInViaApi(page, ACCOUNTS.admin);

    await showPage(page, edit);
    await field(page, "status").selectOption({ label: "Pending" });
    await button(page, "Update").click();
    await expect(toast(page, guard)).toBeVisible();
    await expectPath(page, edit);
    await showPage(page);
    await expect(field(page, "status")).toHaveValue("APPROVED");

    await field(page, "endDate").fill(YESTERDAY);
    await button(page, "Update").click();
    await expect(toast(page, guard).last()).toBeVisible();
    await showPage(page);
    await expect(field(page, "endDate")).toHaveValue(TOMORROW);

    await showPage(page, REQUESTS);
    const row = leaveTable(page)
      .getByRole("row")
      .filter({ hasText: nameOf(S1) });
    await row
      .getByRole("button", {
        name: new RegExp(`^Delete ${escape(nameOf(S1))}'s leave request`),
      })
      .click();
    await confirmIn(
      page,
      `Delete ${nameOf(S1)}'s leave request for ${S1_DATES}?`,
    );
    await expect(toast(page, guard)).toBeVisible();
    await showPage(page);
    await expect
      .poll(async () => (await cellsOf(row)).slice(4, 5))
      .toEqual(["APPROVED"]);
    expect(await savedRequests()).toEqual([
      [S1.admissionNo, "APPROVED", 3, S1.email, ACCOUNTS.admin.email],
    ]);
  });
});
