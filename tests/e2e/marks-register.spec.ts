// A-23/A-24 Marks Register (admin), T-08/T-09 (teacher), S-09 Marksheet
// (student) and the Student Details Exam and Result tabs, PRD §4, run
// against the TEST database. Its records are this run's only: a class
// "ZZ Test MR<run> Class 1" with section "… ZZ A", a department, a
// designation, a staff teacher, an exam type "… Exam", subjects "… Sub 1"
// (Written 70 + MCQ 30) and "… Sub 2" (Written 100) coded "ZZ-MR<RUN>-…",
// their Subject Assign and Exam Assign, a guardian and three students with a
// login. The grade bands and the pass mark are the test database's own, only
// read. Everything is deleted through the UI at the end, marks registers
// first; the database is only read (test-db.ts). It runs after the other
// specs (playwright.config.ts).
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Browser, Locator, Page, TestInfo } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  HOME,
  showPage,
  signInViaApi,
  test,
  type Account,
} from "./support";
import {
  examAssignsOf,
  guardiansNamed,
  marksRegistersOf,
  recordsNamed,
  staffCoded,
  studentsAdmitted,
  subjectAssignsOf,
  subjectsCoded,
} from "./test-db";

const LIST = {
  admin: "/admin/examination/marks-register",
  teacher: "/teacher/examination/marks-register",
} as const;
const MARKSHEET = "/dashboard/marksheet";
const EXAM_ASSIGN = "/admin/examination/exam-assign";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ASSIGNS = "/admin/academic/subject-assign";
const EXAM_TYPES = "/admin/examination/exam-types";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const STUDENTS = "/admin/students";
const GUARDIANS = "/admin/guardians";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test MR${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const CLASS = named("Class 1");
const SEC = named("ZZ A");
const PAIR = `${CLASS} (${SEC})`;
const DEPT = named("Dept");
const DESIG = named("Desig");
const EXAM = named("Exam");
const CODE = `ZZ-MR${RUN_UPPER}`;
type Sub = { code: string; name: string };
const subject = (n: number): Sub => ({
  code: `${CODE}-${n}`,
  name: named(`Sub ${n}`),
});
const SUB_1 = subject(1);
const SUB_2 = subject(2);
/** "Exam · Class 1 (ZZ A) · Sub 1": a register's (and its assign's) name. */
const label = (sub: Sub) => `${EXAM} · ${PAIR} · ${sub.name}`;
/** The keyword that finds this run's rows only (every name has it). */
const OURS = (list: string) =>
  `${list}?${new URLSearchParams({ q: `MR${RUN}`, perPage: "100" })}`;

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|marks`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const phone = (area: string) => `${area} ${RUN_DIGITS} 01`;
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const STAFF_CODE = `ZZM-001-${RUN_UPPER}`;
const TEACHER = {
  // First name "ZZ Test" + this last name: the account's name is named("T1").
  lastName: `MR${RUN} T1`,
  name: named("T1"),
  email: `zz.mr.${RUN}.t1@school.test`,
  phone: phone("006"),
  password: password(1),
};
const GUARDIAN = { name: named("Guardian"), phone: phone("007") };
const ADMISSION = `ZZM-${RUN_UPPER}`;
type Kid = {
  n: number;
  admissionNo: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  password: string;
};
const kid = (n: number, letter: string): Kid => {
  const firstName = `Zzmr${letter}`;
  const lastName = `M${RUN}`;
  return {
    n,
    admissionNo: `${ADMISSION}-00${n}`,
    firstName,
    lastName,
    name: `${firstName} ${lastName}`,
    email: `zz.mr.${RUN}.s${n}@school.test`,
    password: password(10 + n),
  };
};
// By first name, as the grid lists them.
const S1 = kid(1, "a");
const S2 = kid(2, "b");
const S3 = kid(3, "c");
const KIDS = [S1, S2, S3];
const teacherAccount: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const studentAccount = (s: Kid): Account => ({
  role: "student",
  name: s.name,
  email: s.email,
  password: s.password,
});

const M = {
  created: "Marks register created successfully",
  updated: "Marks register updated successfully",
  deleted: "Marks register deleted successfully",
  noneEntered: "Enter marks for at least one student",
  stale: "Someone else saved these marks just now. Reload to see them.",
  notPublished: "Result not published yet",
  hasMarks:
    "This exam assign has marks in Marks Register and can't be deleted. Delete its marks register first.",
  locked:
    "Marks are entered for this exam assign, so its mark distribution can't be changed.",
  studentHasRecords:
    "This student has records and can't be deleted. Set the student Inactive instead.",
};

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, text = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const table = (page: Page) =>
  page.getByRole("table", { name: "Marks Register", exact: true });
const ourRows = (page: Page) =>
  table(page).locator("tbody tr").filter({ hasText: CLASS });
const mark = (page: Page, part: string, s: Kid) =>
  page.getByRole("spinbutton", { name: `${part}, ${s.name}`, exact: true });
const absent = (page: Page, s: Kid) =>
  page.getByRole("checkbox", { name: `Absent, ${s.name}`, exact: true });
const gridAlert = (page: Page) => page.locator("#marks-grid-error");

async function confirmIn(page: Page, title: string | RegExp): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

async function signIn(page: Page, account: Account, to: string) {
  await signInViaApi(page, account);
  await showPage(page, to);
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
}

/** The links of a sidebar group, opened. */
async function groupItems(page: Page, group: string) {
  const button = nav(page).getByRole("button", { name: group, exact: true });
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    await button.click();
  }
  await expect(button).toHaveAttribute("aria-expanded", "true");
  // useId's ids hold characters a #selector would need escaped.
  const list = nav(page).locator(
    `[id="${await button.getAttribute("aria-controls")}"]`,
  );
  return list.getByRole("link");
}

/** A browser of its own (own IP for the sign-in limit), signed in as `account`. */
async function openAs(
  browser: Browser,
  account: Account,
  tag: string,
  viewport = { width: 1600, height: 1200 },
) {
  const ip = createHash("sha256").update(`${RUN}|marks|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await signInViaApi(page, account);
  return { context, page };
}

/**
 * Waits for as many rows as expected (they may stream in after the page's
 * heading, or load after a dialog opens), then compares their cells.
 */
async function expectRows(rows: Locator, expected: string[][]) {
  await expect(rows).toHaveCount(expected.length);
  expect(await rowTexts(rows)).toEqual(expected);
}

/** Each row's cells as shown, spaces collapsed. */
async function rowTexts(rows: Locator): Promise<string[][]> {
  const result: string[][] = [];
  const count = await rows.count();
  for (let index = 0; index < count; index++) {
    const cells = await rows.nth(index).locator("th, td").allInnerTexts();
    result.push(cells.map((text) => text.replace(/\s+/g, " ").trim()));
  }
  return result;
}

/** The Add page up to the grid: class, section, exam type, subject. */
async function choose(page: Page, list: string, sub: Sub): Promise<void> {
  await showPage(page, `${list}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC });
  await expect(field(page, "examTypeId")).toBeEnabled();
  await field(page, "examTypeId").selectOption({ label: EXAM });
  await expect(field(page, "examAssignId")).toBeEnabled();
  await field(page, "examAssignId").selectOption({ label: sub.name });
}

/** This run's registers as [subject, entries]. */
async function registers(): Promise<[string, string[]][]> {
  return (await marksRegistersOf(prefix)).map((r) => [
    r.subjectName,
    r.entries,
  ]);
}

const entry = (s: Kid, total: string, parts: string) =>
  `${s.admissionNo} ${total} (${parts})`;
const absentEntry = (s: Kid) => `${s.admissionNo} Absent 0.00`;

/** Clicks Download PDF and checks it is an A4 portrait PDF named `fileName`. */
async function expectPortraitPdf(
  page: Page,
  testInfo: TestInfo,
  fileName: string,
): Promise<void> {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(fileName);
  const path = testInfo.outputPath(`${testInfo.retry}-${Date.now()}.pdf`);
  await download.saveAs(path);
  const bytes = await readFile(path);
  const pdf = bytes.toString("latin1");
  expect(pdf.startsWith("%PDF-")).toBe(true);
  const mediaBox = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf);
  expect(Number(mediaBox?.[1])).toBeCloseTo(595.28, 1);
  expect(Number(mediaBox?.[2])).toBeCloseTo(841.89, 1);
  await expect(
    toast(page, "We couldn't make the PDF. Please try again."),
  ).toHaveCount(0);
}

const PDF_NAME = (s: Kid) => {
  const part = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return `marksheet-${part(EXAM)}-${part(s.admissionNo)}.pdf`;
};

// ------------------------------------------------------------------ Set-up

async function addNameStatus(page: Page, path: string, name: string) {
  await showPage(page, `${path}?perPage=100`);
  await field(page, "name").fill(name);
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addSubject(page: Page, s: Sub) {
  await showPage(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(s.name);
  await field(page, "code").fill(s.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: "Theory" });
  await submit(page).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function addTeacher(page: Page) {
  await showPage(page, `${STAFF}/new`);
  await field(page, "staffCode").fill(STAFF_CODE);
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
  await submit(page).click();
  await expectPath(page, STAFF);
  await expect(toast(page, "Staff created successfully")).toBeVisible();
}

async function addSubjectAssign(page: Page) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC });
  for (const [index, s] of [SUB_1, SUB_2].entries()) {
    if (index > 0) {
      await page
        .getByRole("button", { name: "Add a subject and teacher" })
        .click();
    }
    await field(page, `rows-${index}-subjectId`).selectOption({
      label: `${s.name} (${s.code})`,
    });
    await field(page, `rows-${index}-teacherId`).selectOption({
      label: TEACHER.name,
    });
  }
  await submit(page).click();
  await expectPath(page, ASSIGNS);
  await expect(
    toast(page, "Subject assign created successfully"),
  ).toBeVisible();
}

/** Picks `text` in a multi-select (typing narrows the list), then closes it. */
async function pick(page: Page, id: string, list: string, text: string) {
  const input = field(page, id);
  await input.click();
  await input.fill(text);
  await page
    .getByRole("listbox", { name: list })
    .getByRole("option", { name: text, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: `Remove ${text}`, exact: true }),
  ).toBeVisible();
  await input.press("Escape");
}

async function addExamAssigns(page: Page) {
  await showPage(page, `${EXAM_ASSIGN}/new`);
  await pick(page, "examTypeIds", "Select Exam Type", EXAM);
  await field(page, "classId").selectOption({ label: CLASS });
  await page.getByRole("checkbox", { name: SEC, exact: true }).check();
  await expect(field(page, "subjects")).toBeEnabled();
  const cards: [Sub, [string, string][]][] = [
    [
      SUB_1,
      [
        ["Written", "70"],
        ["MCQ", "30"],
      ],
    ],
    [SUB_2, [["Written", "100"]]],
  ];
  for (const [sub] of cards) {
    await pick(page, "subjects", "Select Subject", sub.name);
  }
  for (const [sub, rows] of cards) {
    for (const [index, [title, value]] of rows.entries()) {
      if (index > 0) {
        await page
          .getByRole("button", { name: `Add a mark row to ${sub.name}` })
          .click();
      }
      await page
        .getByRole("textbox", {
          name: `Title, ${sub.name}, row ${index + 1}`,
          exact: true,
        })
        .fill(title);
      await page
        .getByRole("textbox", {
          name: `Marks, ${sub.name}, row ${index + 1}`,
          exact: true,
        })
        .fill(value);
    }
  }
  await expect(page.getByText("Creates 2 exam assigns")).toBeVisible();
  await submit(page).click();
  await expectPath(page, EXAM_ASSIGN);
  await expect(
    toast(page, "2 exam assigns created successfully"),
  ).toBeVisible();
}

async function addStudents(page: Page) {
  await showPage(page, `${GUARDIANS}/new`);
  await field(page, "name").fill(GUARDIAN.name);
  await field(page, "phone").fill(GUARDIAN.phone);
  await submit(page).click();
  await expectPath(page, GUARDIANS);

  for (const s of KIDS) {
    await showPage(page, `${STUDENTS}/new`);
    await field(page, "admissionNo").fill(s.admissionNo);
    await field(page, "rollNo").fill(String(s.n));
    await field(page, "firstName").fill(s.firstName);
    await field(page, "lastName").fill(s.lastName);
    await field(page, "dateOfBirth").fill("2016-02-03");
    await field(page, "departmentId").selectOption({ label: DEPT });
    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC });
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
    await submit(page).click();
    await expectPath(page, STUDENTS);
    await expect(toast(page, "Student created successfully")).toBeVisible();
  }
}

// ------------------------------------------------------------------ Tests

test.describe("Marks Register", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  let studentIds: Record<number, number> = {};

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, section, exam type, subjects, teacher, assigns and three students", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signIn(page, ACCOUNTS.admin, CLASSES);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addNameStatus(page, EXAM_TYPES, EXAM);

    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    await addSubject(page, SUB_1);
    await addSubject(page, SUB_2);
    await addTeacher(page);
    await addSubjectAssign(page);
    await addExamAssigns(page);
    await addStudents(page);

    expect(
      (await examAssignsOf(prefix)).map((a) => [a.subjectName, a.parts]),
    ).toEqual([
      [SUB_1.name, ["Written 70.00", "MCQ 30.00"]],
      [SUB_2.name, ["Written 100.00"]],
    ]);
    const students = await studentsAdmitted(ADMISSION);
    expect(students.map((s) => s.admissionNo)).toEqual(
      KIDS.map((s) => s.admissionNo),
    );
    studentIds = Object.fromEntries(
      students.map((s, index) => [index + 1, s.id]),
    );
    expect(await registers()).toEqual([]);
  });

  test("the list and the Add page: design, the grid, and every check refuses with nothing saved", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page, ACCOUNTS.admin, OURS(LIST.admin));
    await expect(
      page.getByRole("heading", { level: 1, name: "Marks Register" }),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Marks Register", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(table(page).locator("tbody tr")).toHaveCount(0);
    await expect(page.getByText("No Data Available")).toBeVisible();
    await page.getByRole("link", { name: "Add Marks Register" }).click();
    await expectPath(page, `${LIST.admin}/new`);
    await expect(page.getByRole("main")).toContainText(
      "HomeMarks RegisterAdd New",
    );
    await expect(field(page, "sectionId")).toBeDisabled();
    await expect(field(page, "examTypeId")).toBeDisabled();
    await expect(field(page, "examAssignId")).toBeDisabled();

    // Nothing chosen: the four fields say so.
    await submit(page).click();
    for (const [id, message] of [
      ["classId", "Select a class"],
      ["sectionId", "Select a section"],
      ["examTypeId", "Select an exam type"],
      ["examAssignId", "Select a subject"],
    ]) {
      await expect(page.locator(`#${id}-error`)).toHaveText(message);
    }

    await choose(page, LIST.admin, SUB_1);
    const grid = page.getByRole("table").filter({
      has: page.getByRole("columnheader", { name: "Student - (Admission No)" }),
    });
    await expect(grid.getByRole("columnheader")).toHaveText([
      "Student - (Admission No)",
      "Total Mark",
      "Mark Distribution",
      "Absent",
    ]);
    await expect(grid.locator("tbody tr")).toHaveCount(3);
    for (const [index, s] of KIDS.entries()) {
      await expect(grid.locator("tbody tr").nth(index)).toContainText(
        `${s.name} - (${s.admissionNo})`,
      );
      await expect(grid.locator("tbody tr").nth(index)).toContainText("100");
    }
    await expect(mark(page, "Written", S1)).toHaveAttribute("placeholder", "0");
    await expect(mark(page, "Written", S1)).toHaveAttribute("max", "70");
    await expect(mark(page, "MCQ", S1)).toHaveAttribute("max", "30");

    // An all-blank grid.
    await submit(page).click();
    await expect(gridAlert(page)).toContainText(M.noneEntered);
    // Too high, too high again, a partly filled row.
    await mark(page, "Written", S1).fill("71");
    await mark(page, "MCQ", S1).fill("25");
    await mark(page, "Written", S2).fill("60");
    await mark(page, "MCQ", S2).fill("30.5");
    await mark(page, "Written", S3).fill("10");
    await submit(page).click();
    await expect(gridAlert(page)).toContainText("Fix the marks of 3 students");
    await expect(page.getByText("Written can't be more than 70")).toBeVisible();
    await expect(page.getByText("MCQ can't be more than 30")).toBeVisible();
    await expect(page.getByText("Enter a mark", { exact: true })).toBeVisible();
    expect(await registers()).toEqual([]);

    // 60 + 25; Absent; blank.
    await mark(page, "Written", S1).fill("60");
    await absent(page, S2).check();
    await expect(mark(page, "Written", S2)).toBeDisabled();
    await expect(mark(page, "Written", S2)).toHaveValue("");
    await mark(page, "Written", S3).fill("");
    await submit(page).click();
    await expectPath(page, LIST.admin);
    await expect(toast(page, M.created)).toBeVisible();
    expect(await registers()).toEqual([
      [
        SUB_1.name,
        [entry(S1, "85.00", "Written 60.00, MCQ 25.00"), absentEntry(S2)],
      ],
    ]);
    await showPage(page, OURS(LIST.admin));
    await expectRows(ourRows(page), [["1", EXAM, PAIR, SUB_1.name, ""]]);
  });

  test("Sub 1 again on the Add page opens its Edit page; the edit saves; View shows every student", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, LIST.admin);
    await choose(page, LIST.admin, SUB_1);
    await expect(page).toHaveURL(new RegExp(`${LIST.admin}/\\d+/edit$`));
    await expect(
      toast(
        page,
        `Marks for ${SUB_1.name} are already entered. You are editing them now.`,
      ),
    ).toBeVisible();
    await expect(page.getByRole("main")).toContainText(
      "HomeMarks RegisterEdit",
    );
    for (const id of ["class", "section", "examType", "subject"]) {
      await expect(field(page, id)).toBeDisabled();
    }
    await expect(mark(page, "Written", S1)).toHaveValue("60");
    await expect(mark(page, "MCQ", S1)).toHaveValue("25");
    await expect(absent(page, S2)).toBeChecked();
    await expect(mark(page, "MCQ", S2)).toBeDisabled();

    // Unticking Absent gives empty inputs.
    await absent(page, S2).uncheck();
    await expect(mark(page, "Written", S2)).toHaveValue("");
    await absent(page, S2).check();
    await mark(page, "Written", S3).fill("70");
    await mark(page, "MCQ", S3).fill("30");
    await submit(page).click();
    await expectPath(page, LIST.admin);
    await expect(toast(page, M.updated)).toBeVisible();
    expect(await registers()).toEqual([
      [
        SUB_1.name,
        [
          entry(S1, "85.00", "Written 60.00, MCQ 25.00"),
          absentEntry(S2),
          entry(S3, "100.00", "Written 70.00, MCQ 30.00"),
        ],
      ],
    ]);

    await showPage(page, OURS(LIST.admin));
    await ourRows(page)
      .first()
      .getByRole("button", { name: `View the marks of ${label(SUB_1)}` })
      .click();
    const dialog = page.getByRole("dialog", { name: "Student & Mark" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(label(SUB_1));
    await expect(dialog.getByRole("columnheader")).toHaveText([
      "Student Name",
      "Total Mark",
      "Mark Distribution",
    ]);
    await expectRows(dialog.locator("tbody tr"), [
      [S1.name, "85 / 100", "Written 60 MCQ 25"],
      [S2.name, "0 / 100", "Absent"],
      [S3.name, "100 / 100", "Written 70 MCQ 30"],
    ]);
    await expect(dialog.getByText("Not entered")).toHaveCount(0);
    // The footer's Close (the title's X has the same name).
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(dialog).toBeHidden();

    // An unknown or invalid id, or another session's, is not found.
    for (const id of ["999999999", "abc"]) {
      await page.goto(`${LIST.admin}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
    await showPage(page, OURS(LIST.admin));
    const register = (await marksRegistersOf(prefix))[0]?.id;
    await switchSession(page, "2025");
    await expect(ourRows(page)).toHaveCount(0);
    await page.goto(`${LIST.admin}/${register}/edit`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await page.goto(LIST.admin);
    await switchSession(page, "2026");
    await showPage(page, OURS(LIST.admin));
    await expect(ourRows(page)).toHaveCount(1);
  });

  test("two editors: a save from an outdated copy is refused, never overwriting", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, ACCOUNTS.admin, "tabs");
    try {
      const id = (await marksRegistersOf(prefix))[0]?.id;
      const edit = `${LIST.admin}/${id}/edit`;
      const other = await context.newPage();
      await showPage(page, edit);
      await showPage(other, edit);

      await mark(page, "MCQ", S1).fill("26");
      await submit(page).click();
      await expectPath(page, LIST.admin);
      await expect(toast(page, M.updated)).toBeVisible();

      await mark(other, "MCQ", S1).fill("20");
      await submit(other).click();
      await expect(other.getByText(M.stale).first()).toBeVisible();
      expect((await registers())[0]?.[1][0]).toBe(
        entry(S1, "86.00", "Written 60.00, MCQ 26.00"),
      );
      await showPage(other, edit);
      await expect(mark(other, "MCQ", S1)).toHaveValue("26");

      // Back to 25 for the results below.
      await mark(other, "MCQ", S1).fill("25");
      await submit(other).click();
      await expectPath(other, LIST.admin);
      expect((await registers())[0]?.[1][0]).toBe(
        entry(S1, "85.00", "Written 60.00, MCQ 25.00"),
      );
    } finally {
      await context.close();
    }
  });

  test("Exam Assign keeps an assign with marks; a student with marks isn't deleted", async ({
    page,
  }) => {
    await signIn(
      page,
      ACCOUNTS.admin,
      `${EXAM_ASSIGN}?${new URLSearchParams({ q: `MR${RUN}` })}`,
    );
    const row = page
      .getByRole("table", { name: "Exam Assign", exact: true })
      .locator("tbody tr")
      .filter({ hasText: SUB_1.name });
    await row.getByRole("button", { name: /^Delete / }).click();
    await confirmIn(page, `Delete ${label(SUB_1)}?`);
    await expect(toast(page, M.hasMarks)).toBeVisible();
    expect(await examAssignsOf(prefix)).toHaveLength(2);

    await row.getByRole("link", { name: `Edit ${label(SUB_1)}` }).click();
    await expect(page).toHaveURL(new RegExp(`${EXAM_ASSIGN}/\\d+/edit$`));
    await expect(page.getByText(M.locked)).toBeVisible();
    await expect(page.getByRole("button", { name: "Update" })).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: SUB_1.name, exact: true }),
    ).toContainText("Written70MCQ30Total Mark100");

    // Sub 2 has no marks: its edit is the usual form.
    await showPage(
      page,
      `${EXAM_ASSIGN}?${new URLSearchParams({ q: `MR${RUN}` })}`,
    );
    await page
      .getByRole("table", { name: "Exam Assign", exact: true })
      .getByRole("link", { name: `Edit ${label(SUB_2)}` })
      .click();
    await expect(page.getByRole("button", { name: "Update" })).toBeVisible();
    await expect(page.getByText(M.locked)).toHaveCount(0);

    await showPage(
      page,
      `${STUDENTS}?${new URLSearchParams({ q: S1.admissionNo })}`,
    );
    const student = page
      .locator("tbody tr")
      .filter({ hasText: S1.admissionNo });
    const name = (
      (await student.getByRole("link").first().textContent()) ?? ""
    ).trim();
    await student.getByRole("button", { name: /^Delete / }).click();
    await confirmIn(page, `Delete ${name}?`);
    await expect(toast(page, M.studentHasRecords)).toBeVisible();
    expect(await studentsAdmitted(S1.admissionNo)).toHaveLength(1);
  });

  test("Student Details: the Exam tab lists both subjects; the Result tab is Incomplete", async ({
    page,
  }) => {
    const details = `${STUDENTS}/${studentIds[1]}`;
    await signIn(page, ACCOUNTS.admin, `${details}?tab=exam`);
    const exams = page.getByRole("table", { name: "Exams" });
    await expectRows(exams.locator("tbody tr"), [
      [EXAM, PAIR, SUB_1.name, "100", "Written 70 MCQ 30"],
      [EXAM, PAIR, SUB_2.name, "100", "Written 100"],
    ]);

    await showPage(page, `${details}?tab=result`);
    const result = page.getByRole("table", { name: EXAM, exact: true });
    await expect(result.getByRole("columnheader")).toHaveText([
      "Subject Code",
      "Subject Name",
      "Type",
      "Mark",
      "Grade",
    ]);
    await expectRows(result.locator("tbody tr"), [
      [SUB_1.code, SUB_1.name, "Theory", "85 / 100", "A+"],
      [SUB_2.code, SUB_2.name, "Theory", "-", "-"],
    ]);
    // Totals of the subjects with marks only; no GPA yet.
    await expect(page.getByRole("main")).toContainText("Total85 / 100");
    await expect(page.getByRole("main")).toContainText("Percentage85.00%");
    await expect(page.getByRole("main")).toContainText("GPA-");
    await expect(page.getByRole("main")).toContainText("ResultIncomplete");
  });

  test("the student: no marksheet before every subject has marks; marks pages are not theirs", async ({
    browser,
  }) => {
    const { context, page } = await openAs(
      browser,
      studentAccount(S1),
      "student-1-early",
    );
    try {
      await showPage(page, MARKSHEET);
      await expect(
        nav(page).getByRole("link", { name: "Marksheet", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await page.getByLabel("Select Exam Type").selectOption({ label: EXAM });
      await page.getByRole("button", { name: "Search" }).click();
      await expect(page).toHaveURL(/[?&]type=\d+/);
      await expect(page.getByText(M.notPublished)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Download PDF" }),
      ).toHaveCount(0);

      for (const path of [
        LIST.admin,
        `${LIST.admin}/new`,
        LIST.teacher,
        `${LIST.teacher}/new`,
      ]) {
        await page.goto(path);
        await expectPath(page, HOME.student.path);
      }
    } finally {
      await context.close();
    }
  });

  test("a ZZ teacher adds, views, edits and deletes (OQ-3), from Examination ▸ Marks Register", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const { context, page } = await openAs(browser, teacherAccount, "teacher");
    try {
      await showPage(page, OURS(LIST.teacher));
      const link = nav(page).getByRole("link", {
        name: "Marks Register",
        exact: true,
      });
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(link).toHaveAttribute("href", LIST.teacher);
      await expectRows(ourRows(page), [["1", EXAM, PAIR, SUB_1.name, ""]]);

      // Add Sub 2, look at it, change it, delete it.
      await choose(page, LIST.teacher, SUB_2);
      await expect(link).toHaveAttribute("aria-current", "page");
      await mark(page, "Written", S1).fill("10");
      await submit(page).click();
      await expectPath(page, LIST.teacher);
      await expect(toast(page, M.created)).toBeVisible();

      await showPage(page, OURS(LIST.teacher));
      const sub2 = ourRows(page).filter({ hasText: SUB_2.name });
      await sub2
        .getByRole("button", { name: `View the marks of ${label(SUB_2)}` })
        .click();
      const dialog = page.getByRole("dialog", { name: "Student & Mark" });
      await expectRows(dialog.locator("tbody tr"), [
        [S1.name, "10 / 100", "Written 10"],
        [S2.name, "-", "Not entered"],
        [S3.name, "-", "Not entered"],
      ]);
      // The footer's Close (the title's X has the same name).
      await dialog.getByRole("button", { name: "Close" }).last().click();

      await sub2.getByRole("link", { name: `Edit ${label(SUB_2)}` }).click();
      await expect(page).toHaveURL(new RegExp(`${LIST.teacher}/\\d+/edit$`));
      await mark(page, "Written", S2).fill("20");
      await submit(page).click();
      await expectPath(page, LIST.teacher);
      await expect(toast(page, M.updated)).toBeVisible();
      expect((await registers())[1]).toEqual([
        SUB_2.name,
        [
          entry(S1, "10.00", "Written 10.00"),
          entry(S2, "20.00", "Written 20.00"),
        ],
      ]);

      await showPage(page, OURS(LIST.teacher));
      await sub2.getByRole("button", { name: /^Delete / }).click();
      await confirmIn(page, `Delete the marks of ${label(SUB_2)}?`);
      await expect(toast(page, M.deleted)).toBeVisible();
      await expect(sub2).toHaveCount(0);
      expect((await registers()).map(([name]) => name)).toEqual([SUB_1.name]);

      // Sub 2 for real: 72.5, 90, 50.
      await choose(page, LIST.teacher, SUB_2);
      await mark(page, "Written", S1).fill("72.5");
      await mark(page, "Written", S2).fill("90");
      await mark(page, "Written", S3).fill("50");
      await submit(page).click();
      await expectPath(page, LIST.teacher);
      await expect(toast(page, M.created)).toBeVisible();
      expect((await registers())[1]).toEqual([
        SUB_2.name,
        [
          entry(S1, "72.50", "Written 72.50"),
          entry(S2, "90.00", "Written 90.00"),
          entry(S3, "50.00", "Written 50.00"),
        ],
      ]);

      // Examination has only Marks Register; Exam Assign is the admin's.
      await expect(await groupItems(page, "Examination")).toHaveText([
        "Marks Register",
      ]);
      await page.goto(EXAM_ASSIGN);
      await expectPath(page, HOME.teacher.path);
    } finally {
      await context.close();
    }
  });

  test("the student's marksheet: grades, GPA, Pass, and a portrait PDF", async ({
    browser,
  }, testInfo) => {
    const { context, page } = await openAs(
      browser,
      studentAccount(S1),
      "student-1",
    );
    try {
      await showPage(page, MARKSHEET);
      await page.getByLabel("Select Exam Type").selectOption({ label: EXAM });
      await page.getByRole("button", { name: "Search" }).click();
      const sheet = page.getByRole("table", {
        name: `${EXAM} marks of ${S1.name}`,
      });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole("columnheader")).toHaveText([
        "Subject Code",
        "Subject Name",
        "Full Mark",
        "Obtained Mark",
        "Grade",
        "Point",
      ]);
      // 85% is A+; 72.5% is A (72 is in 70–79).
      await expectRows(sheet.locator("tbody tr"), [
        [SUB_1.code, SUB_1.name, "100", "85", "A+", "5.00"],
        [SUB_2.code, SUB_2.name, "100", "72.50", "A", "4.50"],
      ]);
      const main = page.getByRole("main");
      await expect(main).toContainText("MARKSHEET");
      await expect(main).toContainText(`Student Name:${S1.name}`);
      await expect(main).toContainText(`Admission No:${S1.admissionNo}`);
      await expect(main).toContainText("Roll:1");
      await expect(main).toContainText(`Class (Section):${PAIR}`);
      await expect(main).toContainText(`Exam Type:${EXAM}`);
      await expect(main).toContainText("Total157.50 / 200");
      await expect(main).toContainText("Percentage78.75%");
      await expect(main).toContainText("GPA4.75");
      await expect(main).toContainText("ResultPass");
      await expectPortraitPdf(page, testInfo, PDF_NAME(S1));
    } finally {
      await context.close();
    }
  });

  test("absent in one subject: Fail and GPA 0.00, and only their own marksheet", async ({
    browser,
  }) => {
    const { context, page } = await openAs(
      browser,
      studentAccount(S2),
      "student-2",
    );
    try {
      // A class, section or student in the URL changes nothing.
      const search = new URLSearchParams({
        type: String((await recordsNamed("exam_type", EXAM))[0]?.id),
        student: String(studentIds[1]),
        class: "1",
        section: "1",
      });
      await showPage(page, `${MARKSHEET}?${search}`);
      const sheet = page.getByRole("table", {
        name: `${EXAM} marks of ${S2.name}`,
      });
      await expectRows(sheet.locator("tbody tr"), [
        [SUB_1.code, SUB_1.name, "100", "Absent", "F", "0.00"],
        [SUB_2.code, SUB_2.name, "100", "90", "A+", "5.00"],
      ]);
      const main = page.getByRole("main");
      await expect(main).toContainText(`Student Name:${S2.name}`);
      await expect(main).not.toContainText(S1.name);
      await expect(main).toContainText("GPA0.00");
      await expect(main).toContainText("ResultFail");
    } finally {
      await context.close();
    }
  });

  test("on a phone, the Results tab opens the marksheet", async ({
    browser,
  }) => {
    const { context, page } = await openAs(
      browser,
      studentAccount(S3),
      "student-3",
      { width: 390, height: 844 },
    );
    try {
      await showPage(page, HOME.student.path);
      await nav(page).getByRole("link", { name: "Results" }).click();
      await expectPath(page, MARKSHEET);
      await expect(
        nav(page).getByRole("link", { name: "Results" }),
      ).toHaveAttribute("aria-current", "page");
    } finally {
      await context.close();
    }
  });

  test("Student Details shows the full result; the list's filters and keyword; delete with confirm", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(
      page,
      ACCOUNTS.admin,
      `${STUDENTS}/${studentIds[1]}?tab=result`,
    );
    const main = page.getByRole("main");
    await expect(main).toContainText("Total157.50 / 200");
    await expect(main).toContainText("Percentage78.75%");
    await expect(main).toContainText("GPA4.75");
    await expect(main).toContainText("ResultPass");

    await showPage(page, `${LIST.admin}?perPage=100`);
    const filter = (name: string) => page.getByRole("combobox", { name });
    await filter("Filter by class").selectOption({ label: CLASS });
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await expect(ourRows(page)).toHaveCount(2);
    await filter("Filter by section").selectOption({ label: SEC });
    await expect(page).toHaveURL(/[?&]section=\d+/);
    await filter("Filter by exam type").selectOption({ label: EXAM });
    await expect(page).toHaveURL(/[?&]type=\d+/);
    await filter("Filter by subject").selectOption({ label: SUB_2.name });
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expectRows(table(page).locator("tbody tr"), [
      ["1", EXAM, PAIR, SUB_2.name, ""],
    ]);
    await page.reload();
    await expect(
      filter("Filter by subject").locator("option:checked"),
    ).toHaveText(SUB_2.name);
    await expect(table(page).locator("tbody tr")).toHaveCount(1);
    // Show 10 per page keeps the filters.
    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("10");
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expect(table(page).locator("tbody tr")).toHaveCount(1);

    await filter("Filter by subject").selectOption({ label: "Select Subject" });
    const search = page.getByRole("searchbox", {
      name: "Search marks registers",
    });
    // The keyword: each word in the exam type, class, section or subject.
    await search.fill(`MR${RUN} sub`);
    await expect(page).toHaveURL(/[?&]q=/);
    await expect(ourRows(page)).toHaveCount(2);
    await search.fill(`MR${RUN} nothing`);
    await expect(page).toHaveURL(/[?&]q=[^&]*nothing/);
    await expect(table(page).locator("tbody tr")).toHaveCount(0);
    await expect(page.getByText("No Data Available")).toBeVisible();
    // With a filter, and after a refresh.
    await search.fill(`MR${RUN} sub`);
    await filter("Filter by subject").selectOption({ label: SUB_1.name });
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expect(ourRows(page)).toHaveCount(1);
    await expect(ourRows(page)).toContainText(SUB_1.name);
    await page.reload();
    await expect(search).toHaveValue(`MR${RUN} sub`);
    await expect(ourRows(page)).toHaveCount(1);

    // Delete Sub 2's marks with the confirm.
    await showPage(page, OURS(LIST.admin));
    const sub2 = ourRows(page).filter({ hasText: SUB_2.name });
    await sub2.getByRole("button", { name: /^Delete / }).click();
    const confirm = page.getByRole("alertdialog", {
      name: `Delete the marks of ${label(SUB_2)}?`,
    });
    await expect(confirm).toContainText(
      "Every student's marks for this subject are deleted.",
    );
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, M.deleted)).toBeVisible();
    await page.reload();
    await expect(sub2).toHaveCount(0);
    expect((await registers()).map(([name]) => name)).toEqual([SUB_1.name]);
  });
});

// ------------------------------------------------------------------ Clean-up

async function deleteRows(
  page: Page,
  rows: Locator,
  title: (row: Locator) => Promise<string | RegExp>,
): Promise<void> {
  while ((await rows.count()) > 0) {
    const before = await rows.count();
    const row = rows.first();
    const confirmTitle = await title(row);
    await row.getByRole("button", { name: /^Delete / }).click();
    await confirmIn(page, confirmTitle);
    await expect(rows).toHaveCount(before - 1);
  }
}

async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${RUN}|marks|clean-up`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const fixed = (title: string | RegExp) => async () => title;

    // Marks registers first: the exam assigns and students are in use.
    await showPage(page, OURS(LIST.admin));
    await deleteRows(
      page,
      ourRows(page),
      fixed(/^Delete the marks of .+ · .+ · .+\?$/),
    );
    expect(await marksRegistersOf(prefix)).toEqual([]);

    await showPage(page, OURS(EXAM_ASSIGN));
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Exam Assign", exact: true })
        .locator("tbody tr")
        .filter({ hasText: CLASS }),
      fixed(/^Delete .+ · .+ · .+\?$/),
    );
    expect(await examAssignsOf(prefix)).toEqual([]);

    await showPage(page, `${ASSIGNS}?perPage=100`);
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Subject Assign", exact: true })
        .getByRole("row")
        .filter({
          has: page.getByRole("rowheader", { name: new RegExp(`^${prefix} `) }),
        }),
      fixed("Delete this subject assign?"),
    );

    await showPage(
      page,
      `${STUDENTS}?${new URLSearchParams({ q: ADMISSION, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page.locator("tbody tr").filter({ hasText: ADMISSION }),
      async (row) =>
        `Delete ${((await row.getByRole("link").first().textContent()) ?? "").trim()}?`,
    );

    await showPage(
      page,
      `${STAFF}?${new URLSearchParams({ q: RUN, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page.locator("tbody tr").filter({ hasText: STAFF_CODE }),
      async (row) =>
        `Delete ${((await row.getByRole("rowheader").textContent()) ?? "").trim()}?`,
    );

    await showPage(page, `${SUBJECTS}?perPage=100`);
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Subject", exact: true })
        .getByRole("row")
        .filter({
          has: page.getByRole("cell", { name: new RegExp(`^${CODE}-`) }),
        }),
      fixed("Delete this subject?"),
    );

    await showPage(page, `${SETUPS}?perPage=100`);
    const setup = page.getByRole("button", {
      name: `Delete ${CLASS} class setup`,
    });
    if ((await setup.count()) > 0) {
      await setup.click();
      await confirmIn(page, "Delete this class setup?");
      await expect(setup).toHaveCount(0);
    }

    for (const [path, name, title] of [
      [EXAM_TYPES, EXAM, "Delete this exam type?"],
      [CLASSES, CLASS, "Delete this class?"],
      [SECTIONS, SEC, "Delete this section?"],
      [DEPARTMENTS, DEPT, "Delete this department?"],
      [DESIGNATIONS, DESIG, "Delete this designation?"],
    ] as const) {
      await showPage(page, `${path}?perPage=100`);
      const button = page.getByRole("button", {
        name: `Delete ${name}`,
        exact: true,
      });
      if ((await button.count()) === 0) continue;
      await button.click();
      await confirmIn(page, title);
      await expect(button).toHaveCount(0);
    }

    await showPage(
      page,
      `${GUARDIANS}?${new URLSearchParams({ q: prefix, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Parent List", exact: true })
        .locator("tbody tr")
        .filter({ hasText: prefix }),
      fixed("Delete this guardian?"),
    );

    expect(await subjectAssignsOf(prefix)).toEqual([]);
    expect(await studentsAdmitted(ADMISSION)).toEqual([]);
    expect(
      (await staffCoded("ZZM-")).filter((s) => s.staffCode === STAFF_CODE),
    ).toEqual([]);
    expect(await subjectsCoded(CODE)).toEqual([]);
    for (const table of [
      "class",
      "section",
      "department",
      "designation",
      "exam_type",
    ] as const) {
      expect(await recordsNamed(table, prefix), table).toEqual([]);
    }
    expect(await guardiansNamed(prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
