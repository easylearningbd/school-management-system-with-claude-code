// A-16/A-17 Exam Routine (admin), T-06/T-07 (teacher) and S-05 (student),
// PRD §4, run against the TEST database. Its records are this run's only: a
// class "ZZ Test ER<run> Class" with sections Sec A and Sec B, a department,
// a designation, a staff teacher, two exam types, four subjects coded
// "ZZ-ER<RUN>-…", rooms "ZZ-ER1-<run>" and "ZZ-ER2-<run>", Subject Assign for
// both sections, a guardian and a student in Sec A. The time slots are the
// test database's own Exam slots, only read (a delete of a used one is
// refused, by the guard and by the foreign key). Everything is deleted
// through the UI at the end, exam routines first; the database is only read
// (test-db.ts). It runs after the other specs (playwright.config.ts).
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
  allExamRoutineCount,
  classRoomsNamed,
  examPapersOf,
  examRoutineCount,
  guardiansNamed,
  recordsNamed,
  staffCoded,
  studentsAdmitted,
  subjectAssignsOf,
  subjectsCoded,
  timeSlots,
  type TimeSlotRecord,
} from "./test-db";

const LIST = {
  admin: "/admin/routines/exam-routine",
  teacher: "/teacher/routines/exam-routine",
};
const STUDENT_PAGE = "/dashboard/exam-routine";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ROOMS = "/admin/academic/class-rooms";
const ASSIGNS = "/admin/academic/subject-assign";
const TIMES = "/admin/academic/time-schedules";
const EXAM_TYPES = "/admin/examination/exam-types";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const STUDENTS = "/admin/students";
const GUARDIANS = "/admin/guardians";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test ER${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const CLASS = named("Class");
const SEC_A = named("Sec A");
const SEC_B = named("Sec B");
const PAIR_A = `${CLASS} (${SEC_A})`;
const PAIR_B = `${CLASS} (${SEC_B})`;
const DEPT = named("Dept");
const DESIG = named("Desig");
const EXAM = named("Exam");
const EXAM_2 = named("Exam 2");
const CODE = `ZZ-ER${RUN_UPPER}`;
const subject = (n: number) => ({
  code: `${CODE}-${n}`,
  name: named(`Sub ${n}`),
});
const SUB_1 = subject(1);
const SUB_2 = subject(2);
const SUB_3 = subject(3);
const SUB_4 = subject(4);
const SUBS = [SUB_1, SUB_2, SUB_3, SUB_4];
const ROOM_1 = `ZZ-ER1-${RUN}`;
const ROOM_2 = `ZZ-ER2-${RUN}`;

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(createHash("sha256").update(RUN).digest("hex").slice(0, 8), 16) %
    1_000_000,
).padStart(6, "0");
const phone = (area: string) => `${area} ${RUN_DIGITS} 01`;
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const STAFF_CODE = `ZZE-001-${RUN_UPPER}`;
const TEACHER = {
  // First name "ZZ Test" + this last name: the account's name is named("T1").
  lastName: `ER${RUN} T1`,
  name: named("T1"),
  email: `zz.er.${RUN}.t1@school.test`,
  phone: phone("004"),
  password: password(1),
};
const GUARDIAN = { name: named("Guardian"), phone: phone("005") };
const ADMISSION = `ZZE-${RUN_UPPER}`;
const STUDENT = {
  admissionNo: `${ADMISSION}-001`,
  firstName: "Zzexam",
  lastName: `E${RUN}`,
  email: `zz.er.${RUN}.student@school.test`,
  password: password(2),
};
const teacherAccount: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const studentAccount: Account = {
  role: "student",
  name: `${STUDENT.firstName} ${STUDENT.lastName}`,
  email: STUDENT.email,
  password: STUDENT.password,
};

/** The dates of this run's exams, as typed and as shown. */
const date = (iso: string) => {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(
      day,
    );
  return {
    iso,
    // "22 Nov 2026"
    label: `${part({ day: "2-digit" })} ${part({ month: "short" })} ${part({ year: "numeric" })}`,
    weekday: part({ weekday: "long" }),
  };
};
const D1 = date("2026-11-22");
const D2 = date("2026-11-23");
const D3 = date("2026-11-24");
const D4 = date("2026-11-25");
const D5 = date("2026-11-26");

type Slot = TimeSlotRecord & {
  /** "10:00 - 10:59": the form's Time and the View modal. */
  label: string;
  /** "10:00 – 10:59": the messages. */
  text: string;
  /** "Exam slot 10:00 AM – 10:59 AM": the Time Schedule page's buttons. */
  name: string;
};

const clock12 = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const suffix = hours < 12 ? "AM" : "PM";
  return `${String(hours % 12 || 12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
};

/** The test database's active Exam slots, by start time; two at least. */
async function examSlots(): Promise<Slot[]> {
  const active = (await timeSlots())
    .filter((slot) => slot.type === "EXAM" && slot.status === "ACTIVE")
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((slot) => ({
      ...slot,
      label: `${slot.startTime} - ${slot.endTime}`,
      text: `${slot.startTime} – ${slot.endTime}`,
      name: `Exam slot ${clock12(slot.startTime)} – ${clock12(slot.endTime)}`,
    }));
  if (active.length < 2) {
    throw new Error(
      "school_test needs two active Exam time slots (Academic ▸ Time Schedule)",
    );
  }
  return active;
}

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const fieldError = (page: Page, id: string) => page.locator(`#${id}-error`);
const submit = (page: Page, text: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
/** The list's rows of this run's class and `section`. */
const rowsOf = (page: Page, section: string) =>
  page
    .getByRole("table", { name: "Exam Routine", exact: true })
    .locator("tbody tr")
    .filter({
      has: page
        .getByRole("rowheader")
        .filter({ hasText: CLASS })
        .filter({ hasText: section }),
    });
const routineName = (pair: string, d: { label: string }, type = EXAM) =>
  `${type} routine of ${pair} on ${d.label}`;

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

/** A browser of its own (own IP for the sign-in limit), signed in as `account`. */
async function openAs(browser: Browser, account: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|exam|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await signInViaApi(page, account);
  return { context, page };
}

type Paper = {
  subject: { code: string; name: string };
  slot: Slot;
  room: string;
};

/** Fills the Add or Edit form's class, section, type, date and rows. */
async function fillRoutine(
  page: Page,
  values: { section: string; type?: string; date: string; papers: Paper[] },
): Promise<void> {
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: values.section });
  await field(page, "examTypeId").selectOption({ label: values.type ?? EXAM });
  await field(page, "examDate").fill(values.date);
  for (const [index, paper] of values.papers.entries()) {
    await page.getByRole("button", { name: "Add a subject" }).click();
    await fillRow(page, index, paper);
  }
}

async function fillRow(page: Page, index: number, paper: Paper) {
  await field(page, `rows-${index}-subjectId`).selectOption({
    label: paper.subject.name,
  });
  await field(page, `rows-${index}-timeScheduleId`).selectOption({
    label: paper.slot.label,
  });
  await field(page, `rows-${index}-classRoomId`).selectOption({
    label: paper.room,
  });
}

/** Adds an exam routine through the Add page; back on the list. */
async function addRoutine(
  page: Page,
  list: string,
  values: { section: string; type?: string; date: string; papers: Paper[] },
): Promise<void> {
  await showPage(page, `${list}/new`);
  await fillRoutine(page, values);
  await submit(page).click();
  await expectPath(page, list);
  await expect(toast(page, "Exam routine created successfully")).toBeVisible();
}

/** The rows of a papers table: date + weekday, subject, time, room. */
async function paperRows(table: Locator): Promise<string[][]> {
  const rows = table.locator("tbody tr");
  const texts: string[][] = [];
  for (const row of await rows.all()) {
    texts.push(
      (await row.locator("th, td").allTextContents()).map((t) => t.trim()),
    );
  }
  return texts;
}

const paperRow = (d: ReturnType<typeof date>, paper: Paper) => [
  `${d.label}${d.weekday}`,
  paper.subject.name,
  paper.slot.label,
  paper.room,
];

const PDF_NAME = (section: string, type = EXAM) => {
  const part = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return `exam-routine-${part(type)}-${part(CLASS)}-${part(section)}.pdf`;
};

/** Clicks `button`, saves the download and checks it is an A4 landscape PDF. */
async function expectPdf(
  page: Page,
  button: Locator,
  testInfo: TestInfo,
  fileName: string,
): Promise<void> {
  const downloading = page.waitForEvent("download");
  await button.click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(fileName);
  const path = testInfo.outputPath(`${testInfo.retry}-${Date.now()}.pdf`);
  await download.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.length).toBeLessThan(2_000_000);
  const pdf = bytes.toString("latin1");
  expect(pdf.startsWith("%PDF-")).toBe(true);
  const mediaBox = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf);
  expect(Number(mediaBox?.[1])).toBeCloseTo(841.89, 1);
  expect(Number(mediaBox?.[2])).toBeCloseTo(595.28, 1);
  await expect(
    toast(page, "We couldn't make the PDF. Please try again."),
  ).toHaveCount(0);
}

/** This run's papers, as [section, date, slot id, subject code, room]. */
async function papers() {
  const rows = await examPapersOf(prefix);
  for (const row of rows) {
    // Each paper keeps a copy of its routine's keys (the unique indexes).
    expect(row.copiesMatch).toBe(true);
    expect(row.paperDate).toBe(row.examDate);
  }
  return byDateAndSlot(
    rows.map((p) => ({
      section: p.sectionName,
      type: p.examTypeName,
      date: p.examDate,
      slot: p.timeScheduleId,
      subject: p.subjectCode,
      room: p.roomNo,
    })),
  );
}

type PaperRecord = Awaited<ReturnType<typeof papers>>[number];

/** By date, then the slot's start time (the slot ids need not be in order). */
function byDateAndSlot<T extends { date: string; slot: number }>(
  list: T[],
): T[] {
  const start = (id: number) =>
    allSlots.find((slot) => slot.id === id)?.startTime ?? "";
  return [...list].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      start(a.slot).localeCompare(start(b.slot)),
  );
}

/** Every time slot of the test database, read once (byDateAndSlot). */
let allSlots: TimeSlotRecord[] = [];

// ------------------------------------------------------------------ Set-up

/** Adds a record on a two-panel name + status page (Class, Exam Type…). */
async function addNameStatus(page: Page, path: string, name: string) {
  await showPage(page, `${path}?perPage=100`);
  await field(page, "name").fill(name);
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addSubject(page: Page, s: { code: string; name: string }) {
  await showPage(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(s.name);
  await field(page, "code").fill(s.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: "Theory" });
  await submit(page).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function addRoom(page: Page, roomNo: string) {
  await showPage(page, `${ROOMS}?perPage=100`);
  await field(page, "roomNo").fill(roomNo);
  await field(page, "capacity").fill("40");
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name: roomNo, exact: true }),
  ).toBeVisible();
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

async function addAssign(page: Page, section: string) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: section });
  for (const [index, s] of SUBS.entries()) {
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

async function addStudent(page: Page) {
  await showPage(page, `${GUARDIANS}/new`);
  await field(page, "name").fill(GUARDIAN.name);
  await field(page, "phone").fill(GUARDIAN.phone);
  await submit(page).click();
  await expectPath(page, GUARDIANS);

  await showPage(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(STUDENT.admissionNo);
  await field(page, "rollNo").fill("1");
  await field(page, "firstName").fill(STUDENT.firstName);
  await field(page, "lastName").fill(STUDENT.lastName);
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
  await field(page, "email").fill(STUDENT.email);
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(STUDENT.password);
  await field(page, "confirmPassword").fill(STUDENT.password);
  await submit(page).click();
  await expectPath(page, STUDENTS);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

// ------------------------------------------------------------------ Tests

test.describe("Exam Routine", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  let slots: Slot[];
  let S1: Slot;
  let S2: Slot;
  // The exam of Sec A as first saved: two papers on D1, one on D2 and D3.
  let firstExam: { d: ReturnType<typeof date>; paper: Paper }[];

  test.beforeAll(async () => {
    allSlots = await timeSlots();
    slots = await examSlots();
    [S1, S2] = slots as [Slot, Slot];
    firstExam = [
      { d: D1, paper: { subject: SUB_1, slot: S1, room: ROOM_1 } },
      { d: D1, paper: { subject: SUB_2, slot: S2, room: ROOM_2 } },
      { d: D2, paper: { subject: SUB_3, slot: S1, room: ROOM_1 } },
      { d: D3, paper: { subject: SUB_4, slot: S1, room: ROOM_1 } },
    ];
  });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, sections, exam types, subjects, rooms, teacher, Subject Assign and student", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signIn(page, ACCOUNTS.admin, CLASSES);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addNameStatus(page, EXAM_TYPES, EXAM);
    await addNameStatus(page, EXAM_TYPES, EXAM_2);

    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    for (const s of SUBS) await addSubject(page, s);
    await addRoom(page, ROOM_1);
    await addRoom(page, ROOM_2);
    await addTeacher(page);
    await addAssign(page, SEC_A);
    await addAssign(page, SEC_B);
    await addStudent(page);

    expect(await subjectAssignsOf(prefix)).toHaveLength(2);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(1);
    expect(await papers()).toEqual([]);
  });

  test("the list and the Add page: design, required fields and the form's own checks", async ({
    page,
  }) => {
    const empty = (await allExamRoutineCount()) === 0;
    await signIn(page, ACCOUNTS.admin, LIST.admin);
    await expect(
      page.getByRole("heading", { level: 1, name: "Exam Routine" }),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Exam routine", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    if (empty) await expect(page.getByText("No Data Available")).toBeVisible();
    const headers = page
      .getByRole("table", { name: "Exam Routine", exact: true })
      .getByRole("columnheader");
    await expect(headers).toHaveText([
      "SL",
      "Class (Section)",
      "Type",
      "Date",
      "Action",
    ]);

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, `${LIST.admin}/new`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Exam Routine" }),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Exam routine", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs).toContainText("Home");
    await expect(crumbs).toContainText("Add New");
    await expect(field(page, "sectionId")).toBeDisabled();
    await expect(field(page, "examDate")).toHaveAttribute(
      "placeholder",
      "Enter Date",
    );
    await expect(
      page.getByRole("button", { name: "Choose a date" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Add Subject Time Room" }),
    ).toBeVisible();

    await submit(page).click();
    await expect(fieldError(page, "classId")).toHaveText("Class is required");
    await expect(fieldError(page, "sectionId")).toHaveText(
      "Section is required",
    );
    await expect(fieldError(page, "examTypeId")).toHaveText("Type is required");
    await expect(fieldError(page, "examDate")).toHaveText("Date is required");
    await expect(page.locator("#rows-error")).toHaveText(
      "Add at least one subject",
    );

    await field(page, "classId").selectOption({ label: CLASS });
    await field(page, "sectionId").selectOption({ label: SEC_A });
    await field(page, "examTypeId").selectOption({ label: EXAM });
    await field(page, "examDate").fill("22/11/2026");
    const add = page.getByRole("button", { name: "Add a subject" });
    await add.click();
    await submit(page).click();
    await expect(fieldError(page, "examDate")).toHaveText(
      "Enter the date as YYYY-MM-DD",
    );
    await expect(fieldError(page, "rows-0-subjectId")).toHaveText(
      "Subject is required",
    );
    await expect(fieldError(page, "rows-0-timeScheduleId")).toHaveText(
      "Time is required",
    );
    await expect(fieldError(page, "rows-0-classRoomId")).toHaveText(
      "Room is required",
    );

    // One row per Exam slot at most.
    for (let n = 1; n < slots.length; n++) await add.click();
    await expect(add).toBeDisabled();
    for (let n = slots.length; n > 1; n--) {
      await page.getByRole("button", { name: `Remove row ${n}` }).click();
    }
    await expect(add).toBeEnabled();
    await add.click();

    // Rule 2 and a subject once: the form says so before saving.
    await fillRow(page, 0, { subject: SUB_1, slot: S1, room: ROOM_1 });
    await fillRow(page, 1, { subject: SUB_1, slot: S1, room: ROOM_2 });
    await submit(page).click();
    await expect(fieldError(page, "rows-1-subjectId")).toHaveText(
      "Each subject can be used once",
    );
    await expect(fieldError(page, "rows-1-timeScheduleId")).toHaveText(
      "Each time can be used once on this date",
    );
    await expect(page).toHaveURL(new RegExp(`${LIST.admin}/new$`));
    expect(await papers()).toEqual([]);

    // Another class-section has other subjects: the chosen ones are cleared.
    await field(page, "sectionId").selectOption({ label: SEC_B });
    await expect(field(page, "rows-0-subjectId")).toHaveValue("");
  });

  test("adds an exam over three dates; the list shows them newest first", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, LIST.admin);
    for (const d of [D1, D2, D3]) {
      await addRoutine(page, LIST.admin, {
        section: SEC_A,
        date: d.iso,
        papers: firstExam.filter((p) => p.d === d).map((p) => p.paper),
      });
    }
    // Still there after a refresh.
    await showPage(page, `${LIST.admin}?perPage=100`);
    const rows = rowsOf(page, SEC_A);
    await expect(rows).toHaveCount(3);
    const dates: string[] = [];
    for (const row of await rows.all()) {
      const cells = await row.locator("td").allTextContents();
      expect(cells).toContain(EXAM);
      dates.push(cells.at(-2)?.trim() ?? "");
    }
    expect(dates).toEqual([D3.label, D2.label, D1.label]);

    expect(await papers()).toEqual(
      byDateAndSlot<PaperRecord>(
        firstExam.map(({ d, paper }) => ({
          section: SEC_A,
          type: EXAM,
          date: d.iso,
          slot: paper.slot.id,
          subject: paper.subject.code,
          room: paper.room,
        })),
      ),
    );
    expect(await examRoutineCount(prefix)).toBe(3);
  });

  test("the five rules refuse a clash with its message, saving nothing (BR-R4)", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, `${LIST.admin}/new`);
    const before = await papers();
    const refused = async (
      values: Parameters<typeof fillRoutine>[1],
      id: string,
      message: string,
    ) => {
      await showPage(page, `${LIST.admin}/new`);
      await fillRoutine(page, values);
      await submit(page).click();
      await expect(fieldError(page, id)).toHaveText(message);
      await expect(page).toHaveURL(new RegExp(`${LIST.admin}/new$`));
    };

    // 1: one routine a date for the class-section and exam type.
    await refused(
      {
        section: SEC_A,
        date: D1.iso,
        papers: [{ subject: SUB_3, slot: S2, room: ROOM_2 }],
      },
      "examDate",
      `${PAIR_A} already has a ${EXAM} routine on ${D1.label}. Edit that one instead.`,
    );
    // 3: a subject once in an exam.
    await refused(
      {
        section: SEC_A,
        date: D4.iso,
        papers: [{ subject: SUB_1, slot: S1, room: ROOM_1 }],
      },
      "rows-0-subjectId",
      `${SUB_1.name} is already in the ${EXAM} of ${PAIR_A} on ${D1.label}.`,
    );
    // 4: a room once a date and slot, whichever class.
    await refused(
      {
        section: SEC_B,
        date: D1.iso,
        papers: [{ subject: SUB_1, slot: S1, room: ROOM_1 }],
      },
      "rows-0-classRoomId",
      `Room ${ROOM_1} is already booked on ${D1.label} at ${S1.text} (${PAIR_A}, ${EXAM}).`,
    );
    // 5: a class-section sits one paper a date and slot, whichever exam.
    await refused(
      {
        section: SEC_A,
        type: EXAM_2,
        date: D1.iso,
        papers: [{ subject: SUB_1, slot: S1, room: ROOM_2 }],
      },
      "rows-0-timeScheduleId",
      `${PAIR_A} already has ${SUB_1.name} (${EXAM}) on ${D1.label} at ${S1.text}.`,
    );

    expect(await papers()).toEqual(before);
    expect(await examRoutineCount(prefix)).toBe(3);
  });

  test("the View modal, and the PDF from the modal and from the list", async ({
    page,
  }, testInfo) => {
    await signIn(page, ACCOUNTS.admin, `${LIST.admin}?perPage=100`);
    const row = rowsOf(page, SEC_A).first();
    await row
      .getByRole("button", { name: `View the ${EXAM} routine of ${PAIR_A}` })
      .click();
    const modal = page.getByRole("dialog", { name: "Exam Routine" });
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(`${EXAM} · ${CLASS}`);
    await expect(modal).toContainText(`Type:${EXAM}`);
    await expect(modal).toContainText(`Class (Section):${PAIR_A}`);
    const table = modal.getByRole("table", {
      name: `${EXAM} routine of ${PAIR_A}`,
    });
    await expect(table.getByRole("columnheader")).toHaveText([
      "Date",
      "Subject",
      "Time Schedule",
      "Class Room",
    ]);
    expect(await paperRows(table)).toEqual(
      firstExam.map(({ d, paper }) => paperRow(d, paper)),
    );

    await expectPdf(
      page,
      modal.getByRole("button", { name: "Download PDF" }),
      testInfo,
      PDF_NAME(SEC_A),
    );
    // The footer's Close (the title's X has the same name).
    await modal.getByRole("button", { name: "Close" }).last().click();
    await expect(modal).toBeHidden();

    await expectPdf(
      page,
      row.getByRole("button", {
        name: `Download the ${EXAM} routine of ${PAIR_A} as PDF`,
      }),
      testInfo,
      PDF_NAME(SEC_A),
    );
  });

  test("edit: adds a row, changes a room and removes a row; an unknown id is not found", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, `${LIST.admin}?perPage=100`);
    await page
      .getByRole("link", { name: `Edit ${routineName(PAIR_A, D1)}` })
      .click();
    await expect(page).toHaveURL(new RegExp(`${LIST.admin}/\\d+/edit$`));
    await expect(
      nav(page).getByRole("link", { name: "Exam routine", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Edit");
    await expect(field(page, "classId")).toHaveValue(
      String((await recordsNamed("class", CLASS))[0]?.id),
    );
    await expect(field(page, "examDate")).toHaveValue(D1.iso);
    await expect(
      field(page, "rows-0-subjectId").locator("option:checked"),
    ).toHaveText(SUB_1.name);
    await expect(
      field(page, "rows-1-subjectId").locator("option:checked"),
    ).toHaveText(SUB_2.name);
    await expect(field(page, "rows-2-subjectId")).toHaveCount(0);

    // Sub 2's room changes, Sub 1's row goes, and comes back in Room 2.
    await field(page, "rows-1-classRoomId").selectOption({ label: ROOM_1 });
    await page.getByRole("button", { name: "Remove row 1" }).click();
    await page.getByRole("button", { name: "Add a subject" }).click();
    await fillRow(page, 1, { subject: SUB_1, slot: S1, room: ROOM_2 });
    await submit(page, "Update").click();
    await expectPath(page, LIST.admin);
    await expect(
      toast(page, "Exam routine updated successfully"),
    ).toBeVisible();

    const onD1 = (await papers()).filter((p) => p.date === D1.iso);
    expect(onD1).toEqual([
      expect.objectContaining({
        slot: S1.id,
        subject: SUB_1.code,
        room: ROOM_2,
      }),
      expect.objectContaining({
        slot: S2.id,
        subject: SUB_2.code,
        room: ROOM_1,
      }),
    ]);
    await showPage(page);
    await expect(rowsOf(page, SEC_A)).toHaveCount(3);

    for (const id of ["999999999", "abc"]) {
      await page.goto(`${LIST.admin}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
  });

  test("a ZZ teacher adds, edits, views and deletes (OQ-3), from Routines ▸ Exam routine", async ({
    browser,
  }, testInfo) => {
    const { context, page } = await openAs(browser, teacherAccount, "teacher");
    try {
      await showPage(page, `${LIST.teacher}?perPage=100`);
      await expect(
        nav(page).getByRole("link", { name: "Exam routine", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(rowsOf(page, SEC_A)).toHaveCount(3);

      await addRoutine(page, LIST.teacher, {
        section: SEC_B,
        date: D4.iso,
        papers: [{ subject: SUB_3, slot: S1, room: ROOM_2 }],
      });
      await showPage(page, `${LIST.teacher}?perPage=100`);
      await page
        .getByRole("link", { name: `Edit ${routineName(PAIR_B, D4)}` })
        .click();
      await expect(page).toHaveURL(new RegExp(`${LIST.teacher}/\\d+/edit$`));
      await field(page, "rows-0-classRoomId").selectOption({ label: ROOM_1 });
      await submit(page, "Update").click();
      await expectPath(page, LIST.teacher);
      await expect(
        toast(page, "Exam routine updated successfully"),
      ).toBeVisible();

      await showPage(page, `${LIST.teacher}?perPage=100`);
      const row = rowsOf(page, SEC_B).first();
      await row
        .getByRole("button", { name: `View the ${EXAM} routine of ${PAIR_B}` })
        .click();
      const modal = page.getByRole("dialog", { name: "Exam Routine" });
      const table = modal.getByRole("table", {
        name: `${EXAM} routine of ${PAIR_B}`,
      });
      await expect(table).toBeVisible();
      expect(await paperRows(table)).toEqual([
        paperRow(D4, { subject: SUB_3, slot: S1, room: ROOM_1 }),
      ]);
      await modal.getByRole("button", { name: "Close" }).last().click();
      await expect(modal).toBeHidden();
      await expectPdf(
        page,
        row.getByRole("button", {
          name: `Download the ${EXAM} routine of ${PAIR_B} as PDF`,
        }),
        testInfo,
        PDF_NAME(SEC_B),
      );

      // Another date, then deleted: Cancel keeps it, Delete removes it.
      await addRoutine(page, LIST.teacher, {
        section: SEC_B,
        date: D5.iso,
        papers: [{ subject: SUB_4, slot: S1, room: ROOM_1 }],
      });
      await showPage(page, `${LIST.teacher}?perPage=100`);
      const remove = page.getByRole("button", {
        name: `Delete ${routineName(PAIR_B, D5)}`,
      });
      await remove.click();
      const confirm = page.getByRole("alertdialog", {
        name: `Delete the ${EXAM} routine of ${PAIR_B} on ${D5.label}?`,
      });
      await expect(confirm).toContainText("Its papers are deleted too.");
      await confirm.getByRole("button", { name: "Cancel" }).click();
      await expect(confirm).toBeHidden();
      await expect(rowsOf(page, SEC_B)).toHaveCount(2);
      await remove.click();
      await confirmIn(
        page,
        `Delete the ${EXAM} routine of ${PAIR_B} on ${D5.label}?`,
      );
      await expect(
        toast(page, "Exam routine deleted successfully"),
      ).toBeVisible();
      await showPage(page);
      await expect(rowsOf(page, SEC_B)).toHaveCount(1);
      expect((await papers()).filter((p) => p.section === SEC_B)).toEqual([
        {
          section: SEC_B,
          type: EXAM,
          date: D4.iso,
          slot: S1.id,
          subject: SUB_3.code,
          room: ROOM_1,
        },
      ]);

      // The admin's pages stay the admin's.
      await page.goto(LIST.admin);
      await expectPath(page, HOME.teacher.path);
    } finally {
      await context.close();
    }
  });

  test("the student picks an exam type and sees only their class-section's papers, with a PDF", async ({
    browser,
  }, testInfo) => {
    const { context, page } = await openAs(browser, studentAccount, "student");
    try {
      await showPage(page, STUDENT_PAGE);
      await expect(
        nav(page).getByRole("link", { name: "Exam routine", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(page.getByText("Filtering")).toBeVisible();
      const type = page.getByLabel("Select Exam Type");
      await type.selectOption({ label: EXAM });
      await page.getByRole("button", { name: "Search" }).click();
      await expect(page).toHaveURL(/[?&]type=\d+/);

      const table = page.getByRole("table", {
        name: `${EXAM} routine of ${PAIR_A}`,
      });
      await expect(table).toBeVisible();
      await expect(page.getByRole("main")).toContainText(
        `Class (Section):${PAIR_A}`,
      );
      // After the edit: Sub 1 in Room 2, Sub 2 in Room 1; nothing of Sec B.
      expect(await paperRows(table)).toEqual([
        paperRow(D1, { subject: SUB_1, slot: S1, room: ROOM_2 }),
        paperRow(D1, { subject: SUB_2, slot: S2, room: ROOM_1 }),
        paperRow(D2, { subject: SUB_3, slot: S1, room: ROOM_1 }),
        paperRow(D3, { subject: SUB_4, slot: S1, room: ROOM_1 }),
      ]);
      await expect(table).not.toContainText(D4.label);
      await expectPdf(
        page,
        page.getByRole("button", { name: "Download PDF" }),
        testInfo,
        PDF_NAME(SEC_A),
      );

      await showPage(page, STUDENT_PAGE);
      await page.getByLabel("Select Exam Type").selectOption({ label: EXAM_2 });
      await page.getByRole("button", { name: "Search" }).click();
      await expect(
        page.getByText("No exam routine found for this exam type"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Download PDF" }),
      ).toHaveCount(0);

      // A student's pages are their own.
      for (const path of [LIST.admin, LIST.teacher, `${LIST.admin}/new`]) {
        await page.goto(path);
        await expectPath(page, HOME.student.path);
      }
    } finally {
      await context.close();
    }
  });

  test("a student with no class this session is told so; the admin is sent home", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.student, STUDENT_PAGE);
    await expect(
      page.getByText("You are not enrolled in a class this session."),
    ).toBeVisible();
    await expect(page.getByLabel("Select Exam Type")).toHaveCount(0);

    await page.context().clearCookies();
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto(STUDENT_PAGE);
    await expectPath(page, HOME.admin.path);
  });

  test("the admin deletes a date; earlier modules keep what the routine uses (BR-G3)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, ACCOUNTS.admin, `${LIST.admin}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${routineName(PAIR_A, D3)}` })
      .click();
    await confirmIn(
      page,
      `Delete the ${EXAM} routine of ${PAIR_A} on ${D3.label}?`,
    );
    await expect(
      toast(page, "Exam routine deleted successfully"),
    ).toBeVisible();
    await showPage(page);
    await expect(rowsOf(page, SEC_A)).toHaveCount(2);
    expect(
      (await papers()).filter((p) => p.section === SEC_A).map((p) => p.date),
    ).toEqual([D1.iso, D1.iso, D2.iso]);

    await showPage(page, `${EXAM_TYPES}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${EXAM}`, exact: true })
      .click();
    await confirmIn(page, "Delete this exam type?");
    await expect(
      toast(
        page,
        "This exam type is used by exam routines or exam assigns and can't be deleted.",
      ),
    ).toBeVisible();

    await showPage(page, `${ROOMS}?perPage=100`);
    await page.getByRole("button", { name: `Delete Room ${ROOM_2}` }).click();
    await confirmIn(page, "Delete this class room?");
    await expect(
      toast(
        page,
        "This room is used in the exam routine and can't be deleted.",
      ),
    ).toBeVisible();

    // A used Exam slot of the test database: refused, so it stays.
    await showPage(page, `${TIMES}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${S1.name}`, exact: true })
      .click();
    await confirmIn(page, "Delete this time schedule?");
    await expect(
      toast(
        page,
        "This time slot is used in the exam routine and can't be deleted.",
      ),
    ).toBeVisible();
    expect((await timeSlots()).some((slot) => slot.id === S1.id)).toBe(true);

    // Subject Assign may not take away a subject with papers.
    const leftBehind = `${SUB_1.name} is in the ${EXAM} routine of ${PAIR_A}. Remove it there first.`;
    const assignA = `${PAIR_A} subject assign`;
    await showPage(page, `${ASSIGNS}?perPage=100`);
    await page.getByRole("link", { name: `Edit ${assignA}` }).click();
    let row = -1;
    for (let index = 0; index < SUBS.length; index++) {
      const chosen = await field(page, `rows-${index}-subjectId`)
        .locator("option:checked")
        .textContent();
      if (chosen?.startsWith(SUB_1.name)) row = index;
    }
    expect(row).toBeGreaterThanOrEqual(0);
    await page.getByRole("button", { name: `Remove row ${row + 1}` }).click();
    await submit(page, "Update").click();
    await expect(toast(page, leftBehind)).toBeVisible();

    await showPage(page, `${ASSIGNS}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${assignA}` }).click();
    await confirmIn(page, "Delete this subject assign?");
    await expect(toast(page, leftBehind)).toBeVisible();
    expect(await subjectAssignsOf(prefix)).toHaveLength(2);
    expect(await papers()).toHaveLength(4);
  });
});

// ------------------------------------------------------------------ Clean-up

/** Deletes the rows of a list that match, one by one. */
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
  const ip = createHash("sha256").update(`${RUN}|exam|clean-up`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const fixed = (title: string | RegExp) => async () => title;

    // Exam routines first: everything else is in use while they are there.
    await showPage(page, `${LIST.admin}?perPage=100`);
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Exam Routine", exact: true })
        .locator("tbody tr")
        .filter({ hasText: CLASS }),
      fixed(/^Delete the .+ routine of .+ on \d{2} \w{3} \d{4}\?$/),
    );
    expect(await papers()).toEqual([]);
    expect(await examRoutineCount(prefix)).toBe(0);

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

    await showPage(page, `${ROOMS}?perPage=100`);
    for (const roomNo of [ROOM_1, ROOM_2]) {
      const button = page.getByRole("button", {
        name: `Delete Room ${roomNo}`,
      });
      if ((await button.count()) === 0) continue;
      await button.click();
      await confirmIn(page, "Delete this class room?");
      await expect(button).toHaveCount(0);
    }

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
      [EXAM_TYPES, EXAM_2, "Delete this exam type?"],
      [CLASSES, CLASS, "Delete this class?"],
      [SECTIONS, SEC_A, "Delete this section?"],
      [SECTIONS, SEC_B, "Delete this section?"],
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
      (await staffCoded("ZZE-")).filter((s) => s.staffCode === STAFF_CODE),
    ).toEqual([]);
    expect(await subjectsCoded(CODE)).toEqual([]);
    expect(await classRoomsNamed(ROOM_1)).toEqual([]);
    expect(await classRoomsNamed(ROOM_2)).toEqual([]);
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
