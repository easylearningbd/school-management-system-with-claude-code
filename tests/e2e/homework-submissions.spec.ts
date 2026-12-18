// S-06 Student Homework, the Submissions page and the homework guards
// (OQ-10), run against the TEST database. Its records are this run's only,
// named "ZZ Test HS<run> …": a class "… Class 1" with sections "… ZZ A"
// and "… ZZ B", subjects "… Sub 1" and "… Sub 2", a department, a
// designation, the ZZ teacher, a guardian, students ZZ Student 1 and 2 in
// ZZ A and 3 in ZZ B (with logins), the question group "… Group" with one
// question of each type (marks 2/2/1/5/5), and four homework. Students'
// submissions can't be deleted in the UI, so nothing here is cleaned up:
// the run's records stay in school_test (the report lists them). Dates are
// counted from today in school time. Runs after homework.spec.ts.
import { createHash, randomBytes } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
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
  homeworkOf,
  questionsOf,
  studentsAdmitted,
  subjectAssignsOf,
  submissionsOf,
} from "./test-db";

const GROUPS = "/admin/homework/question-groups";
const QUESTIONS = "/admin/homework/questions";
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
const HOMEWORK = "/admin/homework";
const T_HOMEWORK = "/teacher/homework";
const MY_HOMEWORK = "/dashboard/homework";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test HS${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const GROUP = named("Group");
const DEPT = named("Dept");
const DESIG = named("Desig");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SEC_B = named("ZZ B");
type Sub = { name: string; code: string };
const SUB_1: Sub = { name: named("Sub 1"), code: `ZZHS${RUN_UPPER}-101` };
const SUB_2: Sub = { name: named("Sub 2"), code: `ZZHS${RUN_UPPER}-102` };

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(
    createHash("sha256")
      .update(`${RUN}|homework-submissions`)
      .digest("hex")
      .slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const TEACHER = {
  code: `ZZHS-001-${RUN_UPPER}`,
  lastName: `HS${RUN} T1`,
  name: named("T1"),
  email: `zz.hs.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 01`,
  password: password(1),
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
const GUARDIAN = { name: named("Guardian"), phone: `019 ${RUN_DIGITS} 01` };
const ADMISSION = `ZZHS-${RUN_UPPER}`;
type Kid = {
  admissionNo: string;
  /** Unique in the class-section. */
  rollNo: string;
  firstName: string;
  lastName: string;
  section: string;
  email: string;
  password: string;
};
/** "ZZ Student <n>" of this run. */
const kid = (n: number, section: string): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  rollNo: String(n),
  firstName: "ZZ Student",
  lastName: `${n} HS${RUN}`,
  section,
  email: `zz.hs.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const S1 = kid(1, SEC_A);
const S2 = kid(2, SEC_A);
const S3 = kid(3, SEC_B);
const account = (s: Kid): Account => ({
  role: "student",
  name: `${s.firstName} ${s.lastName}`,
  email: s.email,
  password: s.password,
});

type Question = {
  type:
    | "Single Choice"
    | "Multiple Choice"
    | "True / False"
    | "Descriptive"
    | "File Submission";
  text: string;
  mark: string;
  options?: string[];
  /** Option numbers from 1, or "True" / "False". */
  correct?: (number | "True" | "False")[];
};
const Q1: Question = {
  type: "Single Choice",
  text: named("Q1 Capital of Bangladesh?"),
  mark: "2",
  options: ["Dhaka", "Khulna", "Sylhet"],
  correct: [1],
};
const Q2: Question = {
  type: "Multiple Choice",
  text: named("Q2 Which are prime?"),
  mark: "2",
  options: ["2", "3", "4"],
  correct: [1, 2],
};
const Q3: Question = {
  type: "True / False",
  text: named("Q3 The sun is a star."),
  mark: "1",
  correct: ["True"],
};
const Q4: Question = {
  type: "Descriptive",
  text: named("Q4 Describe the water cycle."),
  mark: "5",
};
const Q5: Question = {
  type: "File Submission",
  text: named("Q5 Upload your drawing."),
  mark: "5",
};
const QUIZ_QUESTIONS = [Q1, Q2, Q3, Q4, Q5];

/** The school's date `days` from today ("2026-12-19"), in its time zone. */
function schoolDay(days: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + days * 86_400_000));
}
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** As the lists show a date: "19 Dec 2026". */
function shown(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

type Homework = {
  section: string;
  subject: Sub;
  type: "Documents" | "Quiz";
  marks?: string;
  date: string;
  submissionDate: string;
  /** Unique in this run: how the tests find it. */
  description: string;
  withDocument?: boolean;
};
const HW_DOC: Homework = {
  section: SEC_A,
  subject: SUB_1,
  type: "Documents",
  marks: "100",
  date: schoolDay(0),
  submissionDate: schoolDay(7),
  description: "Read chapter 2.",
  withDocument: true,
};
const HW_QUIZ: Homework = {
  section: SEC_A,
  subject: SUB_2,
  type: "Quiz",
  date: schoolDay(-1),
  submissionDate: schoolDay(7),
  description: "The first quiz.",
};
/** Closed by the admin while ZZ Student 2 has it open. */
const HW_CLOSE: Homework = {
  section: SEC_A,
  subject: SUB_1,
  type: "Documents",
  marks: "10",
  date: schoolDay(-2),
  submissionDate: schoolDay(3),
  description: "Closing soon.",
};
const HW_B: Homework = {
  section: SEC_B,
  subject: SUB_1,
  type: "Documents",
  marks: "10",
  date: schoolDay(0),
  submissionDate: schoolDay(7),
  description: "Section B work.",
};

/** A PDF of `size` bytes after its 9-byte header. */
const pdfFile = (name: string, size = 1024) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(size)]),
});

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, text = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const myTable = (page: Page) =>
  page.getByRole("table", { name: "Homework", exact: true });
const myRows = (page: Page) => myTable(page).locator("tbody tr");
const question = (page: Page, n: number) =>
  page.getByRole("listitem", { name: `Question ${n}`, exact: true });
const notFoundText = "This page could not be found.";
const subRows = (page: Page) =>
  page.getByRole("table", { name: /^Submissions of / }).locator("tbody tr");
const nameOf = (s: Kid) => `${s.firstName} ${s.lastName}`;
const labelOf = (s: Kid) => `${nameOf(s)} - (${s.admissionNo})`;
/** This run's Documents homework in an editor's list (its only match). */
const DOC_SEARCH = `?q=${encodeURIComponent(`HS${RUN} chapter`)}`;

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256")
    .update(`${RUN}|homework-submissions|${tag}`)
    .digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

/** Waits for the rows (they may stream in), then compares their cells. */
async function expectRows(list: Locator, expected: string[][]) {
  await expect(list).toHaveCount(expected.length);
  const result: string[][] = [];
  for (let index = 0; index < expected.length; index++) {
    const cells = await list.nth(index).locator("th, td").allInnerTexts();
    result.push(cells.map((text) => text.replace(/\s+/g, " ").trim()));
  }
  expect(result).toEqual(expected);
}

/** This run's homework with `description`, from the database. */
async function homeworkWith(description: string) {
  const found = (await homeworkOf(prefix)).find(
    (h) => h.description === description,
  );
  if (!found) throw new Error(`no homework "${description}"`);
  return found;
}

/** The submissions of `student` (by login) to the homework `id`. */
async function submissionOf(homeworkId: number, student: Kid) {
  return (await submissionsOf(prefix)).filter(
    (s) => s.homeworkId === homeworkId && s.email === student.email,
  );
}

/** Opens the "Submit now?" dialog's confirm (the form is filled). */
async function submitAndConfirm(page: Page): Promise<void> {
  await submit(page).click();
  const dialog = page.getByRole("alertdialog", { name: "Submit Homework" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("You can submit only once. Submit now?");
  await dialog.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(dialog).toBeHidden();
}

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
  await submit(page).click();
  await expectPath(page, STAFF);
  await expect(toast(page, "Staff created successfully")).toBeVisible();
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

async function addSubjectAssign(page: Page, section: string, subs: Sub[]) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: section });
  for (const [index, s] of subs.entries()) {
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

async function addStudent(page: Page, s: Kid) {
  await showPage(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(s.admissionNo);
  await field(page, "rollNo").fill(s.rollNo);
  await field(page, "firstName").fill(s.firstName);
  await field(page, "lastName").fill(s.lastName);
  await field(page, "dateOfBirth").fill("2016-02-03");
  await field(page, "departmentId").selectOption({ label: DEPT });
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
  await submit(page).click();
  await expectPath(page, STUDENTS);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

async function addQuestion(page: Page, q: Question) {
  await showPage(page, `${QUESTIONS}/new`);
  await field(page, "type").selectOption({ label: q.type });
  await field(page, "questionGroupId").selectOption({ label: GROUP });
  await field(page, "mark").fill(q.mark);
  await field(page, "questionText").fill(q.text);
  const answerCard = page.getByRole("region", { name: "Answer", exact: true });
  if (q.options) {
    await field(page, "optionCount").selectOption(String(q.options.length));
    for (const [index, text] of q.options.entries()) {
      await field(page, `options-${index}`).fill(text);
    }
  }
  for (const answer of q.correct ?? []) {
    if (q.type === "Single Choice") {
      await field(page, "correct").selectOption({ label: `Option ${answer}` });
    } else if (q.type === "Multiple Choice") {
      await answerCard
        .getByRole("checkbox", { name: `Option ${answer}`, exact: true })
        .check();
    } else {
      await answerCard
        .getByRole("radio", { name: String(answer), exact: true })
        .check();
    }
  }
  await submit(page).click();
  await expectPath(page, QUESTIONS);
  await expect(toast(page, "Question created successfully")).toBeVisible();
}

async function addHomework(page: Page, hw: Homework) {
  await showPage(page, `${HOMEWORK}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: hw.section });
  await field(page, "subjectId").selectOption({ label: hw.subject.name });
  await field(page, "type").selectOption({ label: hw.type });
  if (hw.marks !== undefined) await field(page, "marks").fill(hw.marks);
  await field(page, "date").fill(hw.date);
  await field(page, "submissionDate").fill(hw.submissionDate);
  await field(page, "description").fill(hw.description);
  if (hw.withDocument) {
    await page
      .locator("input[type=file][name=document]")
      .setInputFiles(pdfFile("chapter-2.pdf"));
  }
  if (hw.type === "Quiz") {
    await field(page, "questionGroup").selectOption({ label: GROUP });
    for (const q of QUIZ_QUESTIONS) {
      await page.getByRole("checkbox", { name: `Select ${q.text}` }).check();
    }
  }
  await submit(page).click();
  await expectPath(page, HOMEWORK);
  await expect(toast(page, "Homework created successfully")).toBeVisible();
}

/** The admin sets a homework's Submission Date (allowed, even locked). */
async function setSubmissionDate(page: Page, hw: Homework, date: string) {
  const { id } = await homeworkWith(hw.description);
  await showPage(page, `${HOMEWORK}/${id}/edit`);
  await field(page, "submissionDate").fill(date);
  await submit(page, "Update").click();
  await expectPath(page, HOMEWORK);
  await expect(toast(page, "Homework updated successfully")).toBeVisible();
}

// ------------------------------------------------------------------ Tests

test.describe("Homework: students submit, teachers mark", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test("makes its class, subjects, teacher, students, questions and homework", async ({
    page,
  }) => {
    test.setTimeout(420_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, GROUPS, GROUP);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);
    await addTeacher(page);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);
    await addSubject(page, SUB_1);
    await addSubject(page, SUB_2);
    await addSubjectAssign(page, SEC_A, [SUB_1, SUB_2]);
    await addSubjectAssign(page, SEC_B, [SUB_1]);

    await showPage(page, `${GUARDIANS}/new`);
    await field(page, "name").fill(GUARDIAN.name);
    await field(page, "phone").fill(GUARDIAN.phone);
    await submit(page).click();
    await expectPath(page, GUARDIANS);
    for (const s of [S1, S2, S3]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(3);

    for (const q of QUIZ_QUESTIONS) await addQuestion(page, q);
    for (const hw of [HW_DOC, HW_QUIZ, HW_CLOSE, HW_B]) {
      await addHomework(page, hw);
    }
    expect(
      (await homeworkOf(prefix)).map((h) => [h.description, h.marks]),
    ).toEqual([
      [HW_DOC.description, "100.00"],
      [HW_QUIZ.description, "15.00"],
      [HW_CLOSE.description, "10.00"],
      [HW_B.description, "10.00"],
    ]);
  });

  test("ZZ Student 1 sees their section's homework only, by subject", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, account(S1), "s1-list");
    try {
      await showPage(page, MY_HOMEWORK);
      await expect(
        page.getByRole("heading", { level: 1, name: "Homework" }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toContainText("Home");
      // Newest date first; ZZ B's homework is not theirs.
      await expectRows(myRows(page), [
        [
          "1",
          "Documents",
          SUB_1.name,
          shown(HW_DOC.date),
          shown(HW_DOC.submissionDate),
          "100",
          "Download",
          "Not Submitted Yet",
          "",
        ],
        [
          "2",
          "Quiz",
          SUB_2.name,
          shown(HW_QUIZ.date),
          shown(HW_QUIZ.submissionDate),
          "15",
          "—",
          "Not Submitted Yet",
          "",
        ],
        [
          "3",
          "Documents",
          SUB_1.name,
          shown(HW_CLOSE.date),
          shown(HW_CLOSE.submissionDate),
          "10",
          "—",
          "Not Submitted Yet",
          "",
        ],
      ]);
      await expect(
        myRows(page)
          .first()
          .getByRole("link", { name: /^Submit / }),
      ).toBeVisible();

      // Select Subject: only their subjects, in the URL.
      const filter = page.getByRole("combobox", { name: "Filter by subject" });
      await expect(filter.locator("option")).toHaveText([
        "Select Subject",
        SUB_1.name,
        SUB_2.name,
      ]);
      await filter.selectOption({ label: SUB_2.name });
      await expect(page).toHaveURL(/[?&]subject=\d+/);
      await expect(myRows(page)).toHaveCount(1);
      await expect(myRows(page)).toContainText("Quiz");

      // The teacher's file downloads.
      const doc = await homeworkWith(HW_DOC.description);
      const download = await page.request.get(
        `/api/files/${doc.documentFileId}`,
      );
      expect(download.status()).toBe(200);
      expect(download.headers()["content-disposition"]).toContain("attachment");

      // Another section's homework, an unknown one: not found.
      const other = await homeworkWith(HW_B.description);
      for (const id of [other.id, 999_999_999]) {
        await page.goto(`${MY_HOMEWORK}/${id}`);
        await expect(page.getByText(notFoundText)).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });

  test("ZZ Student 1 submits the Documents homework once", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, account(S1), "s1-doc");
    try {
      const doc = await homeworkWith(HW_DOC.description);
      await showPage(page, MY_HOMEWORK);
      await myRows(page)
        .first()
        .getByRole("link", { name: /^Submit / })
        .click();
      await expectPath(page, `${MY_HOMEWORK}/${doc.id}`);
      await expect(page.getByText(HW_DOC.description)).toBeVisible();
      // A second tab, still showing the form.
      const second = await context.newPage();
      await showPage(second, `${MY_HOMEWORK}/${doc.id}`);

      // No file: refused before the dialog.
      await submit(page).click();
      await expect(page.getByText("Choose a file to submit")).toBeVisible();
      await page
        .locator("input[type=file][name=file]")
        .setInputFiles(pdfFile("my-answer.pdf", 2048));
      await submitAndConfirm(page);
      await expect(
        toast(page, "Homework submitted successfully"),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Your Submission" }),
      ).toBeVisible();
      await expect(page.getByText("my-answer.pdf")).toBeVisible();
      const [saved] = await submissionOf(doc.id, S1);
      expect(saved).toMatchObject({ evaluatedMark: null });
      expect(saved?.fileId).not.toBeNull();

      // The other tab tries again: refused, and shows the submission.
      await second
        .locator("input[type=file][name=file]")
        .setInputFiles(pdfFile("again.pdf"));
      await submitAndConfirm(second);
      await expect(
        toast(second, "You have already submitted this homework."),
      ).toBeVisible();
      await expect(
        second.getByRole("heading", { name: "Your Submission" }),
      ).toBeVisible();
      expect(await submissionOf(doc.id, S1)).toHaveLength(1);

      await showPage(page, MY_HOMEWORK);
      const row = myRows(page).first();
      await expect(row).toContainText("Submitted");
      await expect(row).toContainText("Evaluated Marks:");
      await expect(row.getByRole("link", { name: /^View / })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("ZZ Student 1 answers the quiz: choices marked, answers hidden until the deadline", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, account(S1), "s1-quiz");
    try {
      const quiz = await homeworkWith(HW_QUIZ.description);
      await showPage(page, `${MY_HOMEWORK}/${quiz.id}`);
      await expect(
        page.getByRole("listitem", { name: /^Question / }),
      ).toHaveCount(5);

      // Nothing answered: every question says so, no dialog.
      await submit(page).click();
      await expect(
        page.getByText("Answer every question before submitting"),
      ).toHaveCount(6);
      await expect(page.getByRole("alertdialog")).toBeHidden();

      await question(page, 1)
        .getByRole("radio", { name: "Dhaka", exact: true })
        .check();
      // Partly right: 2 and 3 are prime, only 2 is ticked.
      await question(page, 2)
        .getByRole("checkbox", { name: "2", exact: true })
        .check();
      await question(page, 3)
        .getByRole("radio", { name: "True", exact: true })
        .check();
      await question(page, 4)
        .getByRole("textbox")
        .fill("Water evaporates, condenses and falls as rain.");
      await page
        .locator('input[type=file][name="answers.4.file"]')
        .setInputFiles(pdfFile("drawing.pdf"));
      await submitAndConfirm(page);
      await expect(
        toast(page, "Homework submitted successfully"),
      ).toBeVisible();

      await expect(question(page, 1)).toContainText("Mark: 2 / 2");
      await expect(question(page, 2)).toContainText("Mark: 0 / 2");
      await expect(question(page, 3)).toContainText("Mark: 1 / 1");
      await expect(question(page, 4)).toContainText("Mark: Not marked yet");
      await expect(question(page, 5)).toContainText("Mark: Not marked yet");
      // The correct options are not shown before the Submission Date.
      await expect(page.getByText("Correct:")).toHaveCount(0);
      const [saved] = await submissionOf(quiz.id, S1);
      expect(saved).toMatchObject({
        evaluatedMark: null,
        answerMarks: ["2.00", "0.00", "1.00", null, null],
      });
      expect(saved?.answerFileIds[4]).not.toBeNull();
    } finally {
      await context.close();
    }
  });

  test("a homework closed meanwhile refuses ZZ Student 2's submission", async ({
    browser,
  }) => {
    const student = await openAs(browser, account(S2), "s2-close");
    const admin = await openAs(browser, ACCOUNTS.admin, "admin-close");
    try {
      const closing = await homeworkWith(HW_CLOSE.description);
      // The student has the form open…
      await showPage(student.page, `${MY_HOMEWORK}/${closing.id}`);
      await student.page
        .locator("input[type=file][name=file]")
        .setInputFiles(pdfFile("late.pdf"));
      // …when the admin moves the Submission Date to yesterday.
      await setSubmissionDate(admin.page, HW_CLOSE, schoolDay(-1));

      await submitAndConfirm(student.page);
      await expect(
        toast(student.page, "The submission date has passed."),
      ).toBeVisible();
      // The page shows it closed, without the form.
      await expect(
        student.page
          .getByRole("main")
          .getByText("The submission date has passed."),
      ).toBeVisible();
      await expect(submit(student.page)).toBeHidden();
      expect(await submissionOf(closing.id, S2)).toEqual([]);

      // Their list: a grey "Closed", no link.
      await showPage(student.page, MY_HOMEWORK);
      const row = myRows(student.page).filter({
        hasText: shown(HW_CLOSE.date),
      });
      await expect(row).toContainText("Closed");
      await expect(row.getByRole("link")).toHaveCount(0);
    } finally {
      await student.context.close();
      await admin.context.close();
    }
  });

  test("students only: editors are sent home, an unenrolled student is told", async ({
    browser,
  }) => {
    const admin = await openAs(browser, ACCOUNTS.admin, "admin-blocked");
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "teacher-blocked");
    const lone = await openAs(browser, ACCOUNTS.student, "lone-student");
    try {
      await admin.page.goto(MY_HOMEWORK);
      await expectPath(admin.page, HOME.admin.path);
      await teacher.page.goto(MY_HOMEWORK);
      await expectPath(teacher.page, HOME.teacher.path);
      await showPage(lone.page, MY_HOMEWORK);
      await expect(
        lone.page.getByText("You are not enrolled in a class this session."),
      ).toBeVisible();
      // The editors' homework pages are not a student's.
      await lone.page.goto(T_HOMEWORK);
      await expectPath(lone.page, HOME.student.path);
    } finally {
      await admin.context.close();
      await teacher.context.close();
      await lone.context.close();
    }
  });

  test("ZZ Student 3's file is theirs: ZZ Student 1 gets 403", async ({
    browser,
  }) => {
    const three = await openAs(browser, account(S3), "s3-submit");
    const one = await openAs(browser, account(S1), "s1-403");
    try {
      const sectionB = await homeworkWith(HW_B.description);
      await showPage(three.page, `${MY_HOMEWORK}/${sectionB.id}`);
      await three.page
        .locator("input[type=file][name=file]")
        .setInputFiles(pdfFile("section-b.pdf"));
      await submitAndConfirm(three.page);
      await expect(
        toast(three.page, "Homework submitted successfully"),
      ).toBeVisible();
      const [saved] = await submissionOf(sectionB.id, S3);
      const url = `/api/files/${saved?.fileId}`;
      expect((await three.page.request.get(url)).status()).toBe(200);
      expect((await one.page.request.get(url)).status()).toBe(403);
    } finally {
      await three.context.close();
      await one.context.close();
    }
  });

  test("after the Submission Date ZZ Student 1 sees the correct answers", async ({
    browser,
  }) => {
    const admin = await openAs(browser, ACCOUNTS.admin, "admin-deadline");
    const student = await openAs(browser, account(S1), "s1-deadline");
    try {
      await setSubmissionDate(admin.page, HW_QUIZ, schoolDay(-1));
      const quiz = await homeworkWith(HW_QUIZ.description);
      await showPage(student.page, `${MY_HOMEWORK}/${quiz.id}`);
      // Dhaka, 2 and 3 (prime), True: none of theirs was wrong.
      await expect(student.page.getByText("Correct:")).toHaveCount(4);
      await expect(question(student.page, 2).getByText("Correct:")).toHaveCount(
        2,
      );
      await expect(student.page.getByText("Wrong:")).toHaveCount(0);
    } finally {
      await admin.context.close();
      await student.context.close();
    }
  });
  test("the ZZ teacher marks ZZ Student 1's document: 66 reaches the student", async ({
    browser,
  }) => {
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "t-doc-marks");
    const other = await openAs(browser, TEACHER_ACCOUNT, "t-doc-other");
    const student = await openAs(browser, account(S1), "s1-doc-marks");
    try {
      const doc = await homeworkWith(HW_DOC.description);
      const page = teacher.page;
      const path = `${T_HOMEWORK}/${doc.id}/submissions`;
      // The list's eye icon opens it.
      await showPage(page, `${T_HOMEWORK}${DOC_SEARCH}`);
      const listed = page
        .getByRole("table", { name: "Homework", exact: true })
        .locator("tbody tr");
      await expect(listed).toHaveCount(1);
      await listed.getByRole("link", { name: /^Submissions of / }).click();
      await expectPath(page, path);
      await expect(
        page.getByRole("heading", { level: 1, name: "Submissions" }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toHaveText(/Home.*Homework.*Submissions/);
      await expect(
        page.getByText(`${CLASS} (${SEC_A})`, { exact: true }),
      ).toBeVisible();
      await expect(page.getByText("1 / 2", { exact: true })).toBeVisible();

      // ZZ A's two students, by name: Student 1 submitted, 2 did not.
      const rows = subRows(page);
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0).getByRole("rowheader")).toHaveText(labelOf(S1));
      await expect(rows.nth(0)).toContainText("Submitted");
      await expect(rows.nth(0)).toContainText(
        /\d{2} [A-Z][a-z]{2} \d{4}, \d{1,2}:\d{2} (AM|PM)/,
      );
      await expect(rows.nth(1).getByRole("rowheader")).toHaveText(labelOf(S2));
      await expect(rows.nth(1)).toContainText("Not Submitted Yet");
      await expect(rows.nth(1).getByRole("spinbutton")).toHaveCount(0);
      const download = rows
        .nth(0)
        .getByRole("link", { name: `Download the answer of ${nameOf(S1)}` });
      const href = await download.getAttribute("href");
      expect((await page.request.get(href ?? "")).status()).toBe(200);

      // Another tab of the same page, still showing no marks.
      await showPage(other.page, path);

      const mark = page.getByRole("spinbutton", {
        name: `Evaluated Marks, ${nameOf(S1)}`,
      });
      const save = submit(page, "Save");
      await expect(save).toBeDisabled();
      for (const [value, message] of [
        ["101", "Marks can't be more than 100"],
        ["-1", "Marks can't be negative"],
        ["1.234", "Marks can have at most 2 decimals"],
      ] as const) {
        await mark.fill(value);
        await save.click();
        await expect(page.getByText(message)).toBeVisible();
      }
      expect((await submissionOf(doc.id, S1))[0]?.evaluatedMark).toBeNull();

      await mark.fill("70");
      await save.click();
      await expect(toast(page, "Marks saved successfully")).toBeVisible();
      expect(await submissionOf(doc.id, S1)).toMatchObject([
        { evaluatedMark: "70.00", evaluatedBy: TEACHER.email },
      ]);

      // The other tab's copy is out of date: refused, nothing changes.
      await other.page
        .getByRole("spinbutton", { name: `Evaluated Marks, ${nameOf(S1)}` })
        .fill("50");
      await submit(other.page, "Save").click();
      await expect(
        toast(
          other.page,
          "Someone else saved these marks just now. Reload to see them.",
        ),
      ).toBeVisible();
      expect((await submissionOf(doc.id, S1))[0]?.evaluatedMark).toBe("70.00");

      // Re-evaluated later, and kept after a refresh.
      await showPage(page);
      await expect(mark).toHaveValue("70");
      await mark.fill("66");
      await save.click();
      await expect(toast(page, "Marks saved successfully")).toBeVisible();
      await showPage(page);
      await expect(mark).toHaveValue("66");
      expect((await submissionOf(doc.id, S1))[0]?.evaluatedMark).toBe("66.00");

      await showPage(student.page, MY_HOMEWORK);
      await expect(
        myRows(student.page).filter({ hasText: shown(HW_DOC.date) }),
      ).toContainText("Evaluated Marks: 66");
      // Not a student's page; an unknown homework is not found.
      await student.page.goto(path);
      await expectPath(student.page, HOME.student.path);
      await page.goto(`${T_HOMEWORK}/999999999/submissions`);
      await expect(page.getByText(notFoundText)).toBeVisible();
    } finally {
      await teacher.context.close();
      await other.context.close();
      await student.context.close();
    }
  });

  test("the ZZ teacher marks the quiz's descriptive and file answers", async ({
    browser,
  }) => {
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "t-quiz-marks");
    const student = await openAs(browser, account(S1), "s1-quiz-marks");
    try {
      const quiz = await homeworkWith(HW_QUIZ.description);
      const page = teacher.page;
      await showPage(page, `${T_HOMEWORK}/${quiz.id}/submissions`);
      const rows = subRows(page);
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("Pending (2 to mark)");
      await expect(rows.nth(1)).toContainText("Not Submitted Yet");

      const dialog = page.getByRole("dialog", { name: "Answers" });
      const item = (n: number) =>
        dialog.getByRole("listitem", { name: `Question ${n}`, exact: true });
      const markOf = (n: number) =>
        dialog.getByRole("spinbutton", { name: `Mark of question ${n}` });
      const save = dialog.getByRole("button", { name: "Save", exact: true });
      const view = rows
        .nth(0)
        .getByRole("button", { name: `View the answers of ${nameOf(S1)}` });

      await view.click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(labelOf(S1));
      await expect(
        dialog.getByRole("listitem", { name: /^Question / }),
      ).toHaveCount(5);
      // Choice answers: marked on submit, read-only, the correct options shown.
      await expect(item(1)).toContainText("Mark: 2 / 2 (auto)");
      await expect(item(2)).toContainText("Mark: 0 / 2 (auto)");
      await expect(item(3)).toContainText("Mark: 1 / 1 (auto)");
      await expect(dialog.getByText("Correct:")).toHaveCount(4);
      await expect(dialog.getByRole("spinbutton")).toHaveCount(2);
      await expect(item(4)).toContainText(
        "Water evaporates, condenses and falls as rain.",
      );
      const file = item(5).getByRole("link", {
        name: "Download the file of question 5",
      });
      await expect(file).toContainText("drawing.pdf");
      const href = await file.getAttribute("href");
      expect((await page.request.get(href ?? "")).status()).toBe(200);

      await markOf(4).fill("6");
      await save.click();
      await expect(
        dialog.getByText("Marks can't be more than 5"),
      ).toBeVisible();
      // One of two marked: still pending.
      await markOf(4).fill("4");
      await save.click();
      await expect(toast(page, "Marks saved successfully")).toBeVisible();
      await expect(dialog).toBeHidden();
      await expect(rows.nth(0)).toContainText("Pending (1 to mark)");
      expect(await submissionOf(quiz.id, S1)).toMatchObject([
        {
          evaluatedMark: null,
          answerMarks: ["2.00", "0.00", "1.00", "4.00", null],
        },
      ]);

      await view.click();
      await expect(markOf(4)).toHaveValue("4");
      await markOf(5).fill("5");
      await save.click();
      await expect(toast(page, "Marks saved successfully")).toBeVisible();
      await expect(rows.nth(0)).toContainText("12 / 15");
      await showPage(page);
      await expect(rows.nth(0)).toContainText("12 / 15");
      expect(await submissionOf(quiz.id, S1)).toMatchObject([
        {
          evaluatedMark: "12.00",
          evaluatedBy: TEACHER.email,
          answerMarks: ["2.00", "0.00", "1.00", "4.00", "5.00"],
        },
      ]);

      await showPage(student.page, `${MY_HOMEWORK}/${quiz.id}`);
      await expect(student.page.getByText("12 / 15")).toBeVisible();
      await expect(question(student.page, 4)).toContainText("Mark: 4 / 5");
      await expect(question(student.page, 5)).toContainText("Mark: 5 / 5");
      await showPage(student.page, MY_HOMEWORK);
      await expect(
        // The only Sub 2 homework.
        myRows(student.page).filter({ hasText: SUB_2.name }),
      ).toContainText("Evaluated Marks: 12");
    } finally {
      await teacher.context.close();
      await student.context.close();
    }
  });

  test("a homework with submissions can't be deleted; its locked fields are read-only", async ({
    browser,
  }) => {
    const teacher = await openAs(browser, TEACHER_ACCOUNT, "t-locks");
    try {
      const page = teacher.page;
      const doc = await homeworkWith(HW_DOC.description);
      await showPage(page, `${T_HOMEWORK}${DOC_SEARCH}`);
      const listed = page
        .getByRole("table", { name: "Homework", exact: true })
        .locator("tbody tr");
      await expect(listed).toHaveCount(1);
      await listed.getByRole("button", { name: /^Delete / }).click();
      const confirm = page.getByRole("alertdialog", {
        name: "Delete this homework?",
      });
      await confirm
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(
        toast(page, "This homework has submissions and can't be deleted."),
      ).toBeVisible();
      await showPage(page);
      await expect(listed).toHaveCount(1);
      expect((await homeworkOf(prefix)).map((h) => h.id)).toContain(doc.id);

      await showPage(page, `${T_HOMEWORK}/${doc.id}/edit`);
      await expect(
        page.getByText(
          "Students have submitted this homework, so its class, subject, type, marks and questions can't change.",
        ),
      ).toBeVisible();
      for (const id of ["classId", "sectionId", "subjectId", "type", "marks"]) {
        await expect(field(page, id)).toBeDisabled();
      }
      await expect(field(page, "submissionDate")).toBeEnabled();
    } finally {
      await teacher.context.close();
    }
  });
  test("earlier pages keep what homework uses (BR-G3)", async ({ browser }) => {
    const admin = await openAs(browser, ACCOUNTS.admin, "admin-guards");
    try {
      const page = admin.page;
      const pair = `${CLASS} (${SEC_A})`;
      const assignA = `${pair} subject assign`;
      const leftBehind = `${SUB_1.name} has homework in ${pair}. Delete it first.`;
      const itemsOfA = async () =>
        (await subjectAssignsOf(prefix)).find((a) => a.sectionName === SEC_A)
          ?.items ?? [];

      // Subject Assign may not take ZZ Sub 1 away from ZZ A…
      await showPage(page, `${ASSIGNS}?perPage=100`);
      await page.getByRole("link", { name: `Edit ${assignA}` }).click();
      let row = -1;
      for (let index = 0; index < 2; index++) {
        const chosen = await field(page, `rows-${index}-subjectId`)
          .locator("option:checked")
          .textContent();
        if (chosen?.startsWith(SUB_1.name)) row = index;
      }
      expect(row).toBeGreaterThanOrEqual(0);
      await page.getByRole("button", { name: `Remove row ${row + 1}` }).click();
      await submit(page, "Update").click();
      await expect(toast(page, leftBehind)).toBeVisible();
      expect(await itemsOfA()).toHaveLength(2);

      // …nor be deleted with it.
      await showPage(page, `${ASSIGNS}?perPage=100`);
      await page.getByRole("button", { name: `Delete ${assignA}` }).click();
      const confirmAssign = page.getByRole("alertdialog", {
        name: "Delete this subject assign?",
      });
      await confirmAssign
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(toast(page, leftBehind)).toBeVisible();
      await showPage(page);
      await expect(
        page.getByRole("link", { name: `Edit ${assignA}` }),
      ).toBeVisible();
      expect(await itemsOfA()).toHaveLength(2);

      // A question the quiz uses can't be deleted.
      await showPage(page, `${QUESTIONS}?q=${encodeURIComponent(Q4.text)}`);
      await page.getByRole("button", { name: `Delete ${Q4.text}` }).click();
      const confirmQuestion = page.getByRole("alertdialog", {
        name: "Delete this question?",
      });
      await confirmQuestion
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(
        toast(page, "This question is used in homework and can't be deleted."),
      ).toBeVisible();
      await showPage(page);
      expect(
        (await questionsOf(prefix)).filter((q) => q.questionText === Q4.text),
      ).toHaveLength(1);

      // A student with submissions has records: set them Inactive instead.
      const search = new URLSearchParams({ q: S1.admissionNo });
      await showPage(page, `${STUDENTS}?${search}`);
      await page
        .getByRole("button", {
          name: `Delete ${nameOf(S1)} (${S1.admissionNo})`,
        })
        .click();
      const confirmStudent = page.getByRole("alertdialog", {
        name: `Delete ${nameOf(S1)}?`,
      });
      await confirmStudent
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(
        toast(
          page,
          "This student has records and can't be deleted. Set the student Inactive instead.",
        ),
      ).toBeVisible();
      await showPage(page);
      expect(await studentsAdmitted(ADMISSION)).toHaveLength(3);
      expect(
        (await submissionsOf(prefix)).filter((s) => s.email === S1.email),
      ).toHaveLength(2);
    } finally {
      await admin.context.close();
    }
  });
});
