// A-26–A-30 Homework, Question Group and Question List (admin), T-10/T-11
// and the same pages for teachers (OQ-10, OQ-11), PRD §4, run against the
// TEST database. Its records are this run's only, named "ZZ Test HW<run> …":
// question groups "… Group" and "… Group 2", questions "… Q1"–"… Q6", a
// department, a designation, a staff teacher, a class "… Class 1" with
// sections "… ZZ A" and "… ZZ B", a subject "… Sub 1" in both sections'
// Subject Assign, and the homework made here. Everything is deleted through
// the UI at the end; the database is only read (test-db.ts). It runs after
// the other specs (playwright.config.ts).
import { createHash, randomBytes } from "node:crypto";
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
import {
  fileRows,
  homeworkOf,
  questionsOf,
  recordsNamed,
  staffCoded,
  subjectAssignsOf,
  subjectsCoded,
} from "./test-db";

const GROUPS = "/admin/homework/question-groups";
const QUESTIONS = "/admin/homework/questions";
const T_QUESTIONS = "/teacher/homework/questions";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ASSIGNS = "/admin/academic/subject-assign";
const HOMEWORK = "/admin/homework";
const T_HOMEWORK = "/teacher/homework";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test HW${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const GROUP = named("Group");
const GROUP_2 = named("Group 2");
const DEPT = named("Dept");
const DESIG = named("Desig");
const QUESTION_PREFIX = named("Q");
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SEC_B = named("ZZ B");
const SUB = { name: named("Sub 1"), code: `ZZH${RUN_UPPER}-101` };

// Six digits of this run, so its phone number is its own.
const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|homework`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");

const TEACHER = {
  code: `ZZH-001-${RUN_UPPER}`,
  lastName: `HW${RUN} T1`,
  name: named("T1"),
  email: `zz.hw.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 01`,
  password: `Pw${randomBytes(9).toString("hex")}1`,
};
const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};

type QuestionType =
  | "Single Choice"
  | "Multiple Choice"
  | "True / False"
  | "Descriptive"
  | "File Submission";
type Question = {
  group: string;
  type: QuestionType;
  text: string;
  mark: string;
  options?: string[];
  /** Option numbers from 1, or "True" / "False". */
  correct?: (number | "True" | "False")[];
};
const Q1: Question = {
  group: GROUP,
  type: "Single Choice",
  text: named("Q1 Capital of Bangladesh?"),
  mark: "2",
  options: ["Dhaka", "Khulna", "Sylhet", "Rajshahi"],
  correct: [1],
};
const Q2: Question = {
  group: GROUP,
  type: "Multiple Choice",
  text: named("Q2 Which are prime?"),
  mark: "2",
  options: ["2", "3", "4", "5"],
  correct: [1, 2, 4],
};
const Q3: Question = {
  group: GROUP,
  type: "True / False",
  text: named("Q3 The sun is a star."),
  mark: "1",
  correct: ["True"],
};
const Q4: Question = {
  group: GROUP,
  type: "Descriptive",
  text: named("Q4 Describe the water cycle."),
  mark: "5",
};
const Q5: Question = {
  group: GROUP,
  type: "File Submission",
  text: named("Q5 Upload your drawing."),
  mark: "5",
};
/** Made by the teacher, in the second group. */
const Q6: Question = {
  group: GROUP_2,
  type: "Descriptive",
  text: named("Q6 Write about your school."),
  mark: "5",
};

type Homework = {
  section: string;
  type: "Documents" | "Quiz";
  /** Documents only: a quiz's marks are its questions' sum. */
  marks?: string;
  date: string;
  submissionDate: string;
  description: string;
};
const HW_DOC: Homework = {
  section: SEC_A,
  type: "Documents",
  marks: "100",
  date: "2026-12-08",
  submissionDate: "2026-12-15",
  description: "Read chapter 2.",
};
const HW_QUIZ: Homework = {
  section: SEC_A,
  type: "Quiz",
  date: "2026-12-09",
  submissionDate: "2026-12-20",
  description: "",
};
const HW_TEACHER: Homework = {
  section: SEC_B,
  type: "Documents",
  marks: "20",
  date: "2026-12-10",
  submissionDate: "2026-12-12",
  description: "Teacher homework",
};

/** A PDF of `size` bytes after its 9-byte header. */
const pdfFile = (name: string, size: number) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(size)]),
});

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, text = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
/** The links of an open sidebar group (the button's aria-controls). */
async function groupLinks(page: Page, group: string): Promise<Locator> {
  const button = nav(page).getByRole("button", { name: group, exact: true });
  const id = await button.getAttribute("aria-controls");
  return nav(page).locator(`[id="${id}"]`).getByRole("link");
}
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const questionTable = (page: Page) =>
  page.getByRole("table", { name: "Question List", exact: true });
const questionRows = (page: Page) => questionTable(page).locator("tbody tr");
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search questions" });
const answerCard = (page: Page) =>
  page.getByRole("region", { name: "Answer", exact: true });
const homeworkTable = (page: Page) =>
  page.getByRole("table", { name: "Homework", exact: true });
const homeworkRows = (page: Page) => homeworkTable(page).locator("tbody tr");
const homeworkSearch = (page: Page) =>
  page.getByRole("searchbox", { name: "Search homework" });
const tick = (page: Page, q: Question) =>
  page.getByRole("checkbox", { name: `Select ${q.text}` }).check();
const untick = (page: Page, q: Question) =>
  page.getByRole("checkbox", { name: `Select ${q.text}` }).uncheck();
const optionInputs = (page: Page) =>
  answerCard(page).locator("input[id^=options-]");

async function confirmIn(page: Page, title: string | RegExp): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|homework|${tag}`).digest();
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

async function addSubject(page: Page) {
  await showPage(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(SUB.name);
  await field(page, "code").fill(SUB.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: "Theory" });
  await submit(page).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function addSubjectAssign(page: Page, section: string) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: section });
  await field(page, "rows-0-subjectId").selectOption({
    label: `${SUB.name} (${SUB.code})`,
  });
  await field(page, "rows-0-teacherId").selectOption({ label: TEACHER.name });
  await submit(page).click();
  await expectPath(page, ASSIGNS);
  await expect(
    toast(page, "Subject assign created successfully"),
  ).toBeVisible();
}

/** Fills the homework form (the add page is open); no questions, no file. */
async function fillHomework(page: Page, hw: Homework) {
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: hw.section });
  await field(page, "subjectId").selectOption({ label: SUB.name });
  await field(page, "type").selectOption({ label: hw.type });
  if (hw.marks !== undefined) await field(page, "marks").fill(hw.marks);
  await field(page, "date").fill(hw.date);
  await field(page, "submissionDate").fill(hw.submissionDate);
  await field(page, "description").fill(hw.description);
}

/** Fills the question form (the add page is open). */
async function fillQuestion(page: Page, q: Question) {
  await field(page, "type").selectOption({ label: q.type });
  await field(page, "questionGroupId").selectOption({ label: q.group });
  await field(page, "mark").fill(q.mark);
  await field(page, "questionText").fill(q.text);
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
      await answerCard(page)
        .getByRole("checkbox", { name: `Option ${answer}`, exact: true })
        .check();
    } else {
      await answerCard(page)
        .getByRole("radio", { name: String(answer), exact: true })
        .check();
    }
  }
}

async function addQuestion(page: Page, list: string, q: Question) {
  await showPage(page, `${list}/new`);
  await fillQuestion(page, q);
  await submit(page).click();
  await expectPath(page, list);
  await expect(toast(page, "Question created successfully")).toBeVisible();
}

/** A question as the list shows it. */
const listRow = (sl: number, q: Question) => [
  String(sl),
  q.group,
  q.type,
  q.text,
  q.mark,
  "Active",
  "",
];

/** A question as saved: options with ✓ on the correct ones. */
function saved(q: Question) {
  const type = {
    "Single Choice": "SINGLE_CHOICE",
    "Multiple Choice": "MULTIPLE_CHOICE",
    "True / False": "TRUE_FALSE",
    Descriptive: "DESCRIPTIVE",
    "File Submission": "FILE_SUBMISSION",
  }[q.type];
  const options =
    q.type === "True / False" ? ["True", "False"] : (q.options ?? []);
  return {
    groupName: q.group,
    type,
    questionText: q.text,
    mark: `${q.mark}.00`,
    status: "ACTIVE",
    options: options.map((text, index) =>
      (q.correct ?? []).some((c) => c === index + 1 || c === text)
        ? `${text} ✓`
        : text,
    ),
  };
}

// ------------------------------------------------------------------ Tests

test.describe("Homework: questions and homework", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its question groups, teacher, class, sections, subject and Subject Assign", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, GROUPS, GROUP);
    await addNameStatus(page, GROUPS, GROUP_2);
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
    await addSubject(page);
    await addSubjectAssign(page, SEC_A);
    await addSubjectAssign(page, SEC_B);
    expect(await recordsNamed("question_group", prefix)).toMatchObject([
      { name: GROUP, status: "ACTIVE" },
      { name: GROUP_2, status: "ACTIVE" },
    ]);
    expect(
      (await subjectAssignsOf(prefix)).map((a) => [
        a.sectionName,
        a.items.map((i) => i.subjectCode),
      ]),
    ).toEqual([
      [SEC_A, [SUB.code]],
      [SEC_B, [SUB.code]],
    ]);
  });

  test("the Question List as designed, in the Homeworks menu", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, QUESTIONS);
    await expect(
      page.getByRole("heading", { level: 1, name: "Question List" }),
    ).toBeVisible();
    await expect(breadcrumb(page)).toHaveText(
      /Home\s*Homework\s*Question List/,
    );
    await expect(
      breadcrumb(page).getByRole("link", { name: "Home", exact: true }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(
      page.getByRole("link", { name: "Add Question" }),
    ).toHaveAttribute("href", `${QUESTIONS}/new`);
    await expect(
      page.getByRole("heading", { level: 2, name: "Question List" }),
    ).toBeVisible();
    await expect(search(page)).toHaveAttribute("placeholder", "Enter Keyword");
    await expect(questionTable(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Question Group",
      "Question Type",
      "Question",
      "Mark",
      "Status",
      "Action",
    ]);
    await expect(
      nav(page).getByRole("button", { name: "Homeworks", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Question List", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    // Homeworks ▸ Homeworks, Question Group, Question List: nothing else.
    await expect(await groupLinks(page, "Homeworks")).toHaveText([
      "Homeworks",
      "Question Group",
      "Question List",
    ]);

    await page.getByRole("link", { name: "Add Question" }).click();
    await expectPath(page, `${QUESTIONS}/new`);
    await expect(
      nav(page).getByRole("link", { name: "Question List", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("Question Create: the empty form, as designed, and its messages", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${QUESTIONS}/new`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Question Create" }),
    ).toBeVisible();
    await expect(breadcrumb(page)).toHaveText(
      /Home\s*Homeworks\s*Question List\s*Add New/,
    );
    await expect(
      page.getByRole("heading", { level: 2, name: "Question" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Answer" }),
    ).toBeVisible();
    for (const [id, label] of [
      ["type", "Question Type*"],
      ["questionGroupId", "Question Group*"],
      ["status", "Status*"],
      ["mark", "Mark*"],
      ["questionText", "Question*"],
    ] as const) {
      await expect(page.locator(`label[for=${id}]`)).toHaveText(label);
    }
    await expect(field(page, "type").locator("option")).toHaveText([
      "Select Type",
      "Single Choice",
      "Multiple Choice",
      "True / False",
      "Descriptive",
      "File Submission",
    ]);
    await expect(field(page, "questionGroupId")).toHaveValue("");
    await expect(
      field(page, "questionGroupId").locator("option").first(),
    ).toHaveText("Select Question Group");
    // Active groups only.
    await expect(
      field(page, "questionGroupId").getByRole("option", {
        name: GROUP,
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "mark")).toHaveAttribute(
      "placeholder",
      "Enter Mark",
    );
    await expect(field(page, "questionText")).toHaveAttribute(
      "placeholder",
      "Enter Question",
    );
    // No type yet: the Answer card is empty.
    await expect(answerCard(page).locator("input, select")).toHaveCount(0);

    await submit(page).click();
    await expect(fieldError(page, "type")).toHaveText("Select a question type");
    await expect(fieldError(page, "questionGroupId")).toHaveText(
      "Select a question group",
    );
    await expect(fieldError(page, "mark")).toHaveText(
      "Mark must be a number greater than 0",
    );
    await expect(fieldError(page, "questionText")).toHaveText(
      "Question is required",
    );
    await field(page, "mark").fill("0");
    await submit(page).click();
    await expect(fieldError(page, "mark")).toHaveText(
      "Mark must be a number greater than 0",
    );

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, QUESTIONS);
  });

  test("the Answer card follows the type; fewer options drop the extra ones", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${QUESTIONS}/new`);
    const type = field(page, "type");
    const count = field(page, "optionCount");

    // Single Choice (Question Create Type.png).
    await type.selectOption({ label: "Single Choice" });
    await expect(page.locator("label[for=optionCount]")).toHaveText(
      "Total Option*",
    );
    await expect(count.locator("option")).toHaveText([
      "Select Option",
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);
    await expect(page.locator("label[for=correct]")).toHaveText("Answer*");
    await expect(field(page, "correct").locator("option")).toHaveText([
      "Select Option",
    ]);
    await count.selectOption("4");
    await expect(optionInputs(page)).toHaveCount(4);
    for (let n = 1; n <= 4; n++) {
      await expect(page.locator(`label[for=options-${n - 1}]`)).toHaveText(
        `Option ${n}*`,
      );
      await expect(field(page, `options-${n - 1}`)).toHaveAttribute(
        "placeholder",
        "Enter option",
      );
    }
    await expect(field(page, "correct").locator("option")).toHaveText([
      "Select Option",
      "Option 1",
      "Option 2",
      "Option 3",
      "Option 4",
    ]);

    // Multiple Choice (Question Create Answer.png): a new type, an empty card.
    await type.selectOption({ label: "Multiple Choice" });
    await expect(count).toHaveValue("");
    await expect(optionInputs(page)).toHaveCount(0);
    await count.selectOption("4");
    const boxes = answerCard(page).getByRole("checkbox");
    await expect(boxes).toHaveCount(4);
    await expect(
      answerCard(page).getByRole("group", { name: "Answer" }),
    ).toBeVisible();
    for (const [index, text] of ["a", "b", "c", "d"].entries()) {
      await field(page, `options-${index}`).fill(text);
    }
    await boxes.nth(0).check();
    await boxes.nth(3).check();
    // 4 → 3: Option 4 and its tick go, the rest stay.
    await count.selectOption("3");
    await expect(optionInputs(page)).toHaveCount(3);
    await expect(boxes).toHaveCount(3);
    await expect(boxes.nth(0)).toBeChecked();
    await expect(boxes.nth(1)).not.toBeChecked();
    await expect(boxes.nth(2)).not.toBeChecked();
    for (const [index, text] of ["a", "b", "c"].entries()) {
      await expect(field(page, `options-${index}`)).toHaveValue(text);
    }
    // Back to 4: an empty Option 4, not ticked.
    await count.selectOption("4");
    await expect(field(page, "options-3")).toHaveValue("");
    await expect(boxes.nth(3)).not.toBeChecked();

    // True / False: the two radios, no options.
    await type.selectOption({ label: "True / False" });
    await expect(count).toHaveCount(0);
    await expect(answerCard(page).getByRole("radio")).toHaveCount(2);
    await expect(
      answerCard(page).getByRole("radio", { name: "True", exact: true }),
    ).not.toBeChecked();
    await expect(
      answerCard(page).getByRole("radio", { name: "False", exact: true }),
    ).not.toBeChecked();

    // Descriptive and File Submission: a teacher marks them by hand.
    for (const label of ["Descriptive", "File Submission"]) {
      await type.selectOption({ label });
      await expect(answerCard(page).locator("input, select")).toHaveCount(0);
      await expect(answerCard(page)).toContainText(
        "No answer needed. A teacher marks this question by hand.",
      );
    }
  });

  test("names the bad options and the missing answers; saves nothing", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${QUESTIONS}/new`);
    await fillQuestion(page, {
      ...Q1,
      options: ["Dhaka", "", " dhaka "],
      correct: [],
    });
    await submit(page).click();
    await expect(fieldError(page, "options-1")).toHaveText(
      "Option 2 is required",
    );
    await expect(fieldError(page, "options-2")).toHaveText(
      "Each option must be different",
    );
    await expect(fieldError(page, "correct")).toHaveText(
      "Choose the correct answer",
    );

    await field(page, "type").selectOption({ label: "Multiple Choice" });
    await field(page, "optionCount").selectOption("2");
    await field(page, "options-0").fill("Yes");
    await field(page, "options-1").fill("No");
    await submit(page).click();
    await expect(fieldError(page, "correct")).toHaveText(
      "Choose at least one correct answer",
    );

    await field(page, "type").selectOption({ label: "True / False" });
    await submit(page).click();
    await expect(fieldError(page, "correct")).toHaveText(
      "Choose the correct answer",
    );
    expect(await questionsOf(QUESTION_PREFIX)).toEqual([]);
  });

  test("creates one question of each type; the list shows the newest first", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInViaApi(page, ACCOUNTS.admin);
    for (const q of [Q1, Q2, Q3, Q4, Q5]) await addQuestion(page, QUESTIONS, q);

    expect(await questionsOf(QUESTION_PREFIX)).toMatchObject(
      [Q1, Q2, Q3, Q4, Q5].map(saved),
    );

    await search(page).fill(prefix);
    await expect(page).toHaveURL(/[?&]q=/);
    await expectRows(questionRows(page), [
      listRow(1, Q5),
      listRow(2, Q4),
      listRow(3, Q3),
      listRow(4, Q2),
      listRow(5, Q1),
    ]);
  });

  test("Enter Keyword finds a question by its text or its group", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, QUESTIONS);
    // Any case.
    await search(page).fill(Q3.text.toUpperCase());
    await expectRows(questionRows(page), [listRow(1, Q3)]);
    await search(page).fill(GROUP);
    await expect(questionRows(page)).toHaveCount(5);
    await showPage(page, `${QUESTIONS}?q=${encodeURIComponent(GROUP_2)}`);
    await expect(search(page)).toHaveValue(GROUP_2);
    await expect(page.getByText("No Data Available")).toBeVisible();
  });

  test("edits a question: filled in, options replaced; a bad id shows 404", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${QUESTIONS}?q=${encodeURIComponent(Q2.text)}`);
    await questionRows(page)
      .getByRole("link", { name: `Edit ${Q2.text}` })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Question Edit" }),
    ).toBeVisible();
    await expect(breadcrumb(page)).toHaveText(
      /Home\s*Homeworks\s*Question List\s*Edit/,
    );
    await expect(field(page, "type")).toHaveValue("MULTIPLE_CHOICE");
    await expect(field(page, "questionGroupId")).toHaveValue(
      String((await recordsNamed("question_group", GROUP))[0]?.id),
    );
    await expect(field(page, "mark")).toHaveValue("2");
    await expect(field(page, "questionText")).toHaveValue(Q2.text);
    await expect(field(page, "optionCount")).toHaveValue("4");
    const boxes = answerCard(page).getByRole("checkbox");
    await expect(boxes.nth(0)).toBeChecked();
    await expect(boxes.nth(1)).toBeChecked();
    await expect(boxes.nth(2)).not.toBeChecked();
    await expect(boxes.nth(3)).toBeChecked();

    // Five options now, 7 also right; the mark 2.5.
    await field(page, "optionCount").selectOption("5");
    await field(page, "options-4").fill("7");
    await boxes.nth(4).check();
    await field(page, "mark").fill("2.5");
    await submit(page, "Update").click();
    await expectPath(page, QUESTIONS);
    await expect(toast(page, "Question updated successfully")).toBeVisible();
    const [, q2] = await questionsOf(QUESTION_PREFIX);
    expect(q2).toMatchObject({
      mark: "2.50",
      options: ["2 ✓", "3 ✓", "4", "5 ✓", "7 ✓"],
    });

    // Back to 2 marks and four options, as the quiz needs it.
    await showPage(page, `${QUESTIONS}/${q2?.id}/edit`);
    await field(page, "optionCount").selectOption("4");
    await field(page, "mark").fill("2");
    await submit(page, "Update").click();
    await expectPath(page, QUESTIONS);
    expect((await questionsOf(QUESTION_PREFIX))[1]).toMatchObject(saved(Q2));

    for (const id of ["999999999", "abc", "0"]) {
      await page.goto(`${QUESTIONS}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
  });

  test("deletes an unused question; a group with questions stays", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    const temp: Question = { ...Q4, text: named("Q9 To delete") };
    await addQuestion(page, QUESTIONS, temp);
    await showPage(page, `${QUESTIONS}?q=${encodeURIComponent(temp.text)}`);
    await questionRows(page)
      .getByRole("button", { name: `Delete ${temp.text}` })
      .click();
    await confirmIn(page, "Delete this question?");
    await expect(toast(page, "Question deleted successfully")).toBeVisible();
    await expect(page.getByText("No Data Available")).toBeVisible();
    expect(await questionsOf(temp.text)).toEqual([]);

    await showPage(page, `${GROUPS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${GROUP}`, exact: true })
      .click();
    await confirmIn(page, "Delete this question group?");
    await expect(
      toast(page, "This question group has questions and can't be deleted."),
    ).toBeVisible();
    expect(await recordsNamed("question_group", GROUP)).toHaveLength(2);
  });

  test("the ZZ teacher has the same pages, under their own area", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, TEACHER_ACCOUNT, "t1");
    try {
      await showPage(page, HOME.teacher.path);
      await nav(page).getByRole("button", { name: "Homeworks" }).click();
      await expect(await groupLinks(page, "Homeworks")).toHaveText([
        "Homeworks",
        "Question Group",
        "Question List",
      ]);
      await nav(page)
        .getByRole("link", { name: "Question List", exact: true })
        .click();
      await expectPath(page, T_QUESTIONS);
      await expect(
        breadcrumb(page).getByRole("link", { name: "Home", exact: true }),
      ).toHaveAttribute("href", HOME.teacher.path);
      await search(page).fill(prefix);
      await expect(questionRows(page)).toHaveCount(5);

      await page.getByRole("link", { name: "Add Question" }).click();
      await expectPath(page, `${T_QUESTIONS}/new`);
      await fillQuestion(page, Q6);
      await submit(page).click();
      await expectPath(page, T_QUESTIONS);
      await expect(toast(page, "Question created successfully")).toBeVisible();
      expect((await questionsOf(QUESTION_PREFIX))[5]).toMatchObject(saved(Q6));

      await showPage(page, `${T_QUESTIONS}?q=${encodeURIComponent(Q6.text)}`);
      await questionRows(page)
        .getByRole("link", { name: `Edit ${Q6.text}` })
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Question Edit" }),
      ).toBeVisible();
      await expect(field(page, "questionGroupId")).toHaveValue(
        String((await recordsNamed("question_group", GROUP_2))[0]?.id),
      );

      // The admin's pages are not theirs.
      await page.goto(QUESTIONS);
      await expectPath(page, HOME.teacher.path);
    } finally {
      await context.close();
    }
  });

  // ---------------------------------------------------------- Homework

  test("the Homework list as designed, in the Homeworks menu", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, HOMEWORK);
    await expect(
      page.getByRole("heading", { level: 1, name: "Homework" }),
    ).toBeVisible();
    await expect(breadcrumb(page)).toHaveText(/Home\s*Homework/);
    await expect(
      breadcrumb(page).getByRole("link", { name: "Home", exact: true }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(
      page.getByRole("link", { name: "Add Homework" }),
    ).toHaveAttribute("href", `${HOMEWORK}/new`);
    await expect(
      page.getByRole("heading", { level: 2, name: "Homework" }),
    ).toBeVisible();
    for (const [name, placeholder] of [
      ["Filter by class", "Select Class"],
      ["Filter by section", "Select Section"],
      ["Filter by subject", "Select Subject"],
    ] as const) {
      await expect(
        page.getByRole("combobox", { name }).locator("option").first(),
      ).toHaveText(placeholder);
    }
    await expect(
      page.getByRole("combobox", { name: "Filter by section" }),
    ).toBeDisabled();
    await expect(homeworkSearch(page)).toHaveAttribute(
      "placeholder",
      "Enter Keyword",
    );
    await expect(homeworkTable(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Type",
      "Class (Section)",
      "Subject",
      "Date",
      "Submission Date",
      "Marks",
      "Document",
      "Action",
    ]);
    await expect(
      nav(page).getByRole("link", { name: "Homeworks", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("Homework Add: the empty form, as designed; Class → Section → Subject; messages", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${HOMEWORK}/new`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Homework" }),
    ).toBeVisible();
    await expect(breadcrumb(page)).toHaveText(/Home\s*Homework\s*Add New/);
    const card = page.getByRole("region", { name: "Homework", exact: true });
    await expect(card).toContainText(
      "Select Class, Subject, And Homework Details",
    );
    for (const [id, label] of [
      ["classId", "Class*"],
      ["sectionId", "Section*"],
      ["subjectId", "Subject*"],
      ["type", "Homework Type*"],
      ["marks", "Marks*"],
      ["status", "Status*"],
      ["date", "Date*"],
      ["submissionDate", "Submission Date*"],
      ["description", "Description"],
      ["document", "Document"],
    ] as const) {
      await expect(page.locator(`label[for=${id}]`)).toHaveText(label);
    }
    await expect(field(page, "type").locator("option")).toHaveText([
      "Select Homework Type",
      "Documents",
      "Quiz",
    ]);
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "date")).toHaveAttribute(
      "placeholder",
      "Enter Date",
    );
    await expect(field(page, "submissionDate")).toHaveAttribute(
      "placeholder",
      "Enter Submission Date",
    );
    await expect(field(page, "description")).toHaveAttribute(
      "placeholder",
      "Enter Description",
    );
    // The drop zone (Homework Add Document.png).
    await expect(field(page, "document")).toHaveText("Add file");
    await expect(card.getByText("or drop a file to upload")).toBeVisible();
    // No Question List card until the type is Quiz.
    await expect(
      page.getByRole("region", { name: "Question List" }),
    ).toHaveCount(0);

    // Section waits for a class, Subject for a section.
    await expect(field(page, "sectionId")).toBeDisabled();
    await expect(field(page, "subjectId")).toBeDisabled();
    await field(page, "classId").selectOption({ label: CLASS });
    await expect(field(page, "sectionId").locator("option")).toHaveText([
      "Select Section",
      SEC_A,
      SEC_B,
    ]);
    await field(page, "sectionId").selectOption({ label: SEC_A });
    await expect(field(page, "subjectId").locator("option")).toHaveText([
      "Select Subject",
      SUB.name,
    ]);
    await field(page, "subjectId").selectOption({ label: SUB.name });
    // Another section: the subject is chosen again.
    await field(page, "sectionId").selectOption({ label: SEC_B });
    await expect(field(page, "subjectId")).toHaveValue("");

    await field(page, "classId").selectOption("");
    await submit(page).click();
    for (const [id, message] of [
      ["classId", "Select a class"],
      ["sectionId", "Select a section"],
      ["subjectId", "Select a subject"],
      ["type", "Select a homework type"],
      ["date", "Date is required"],
      ["submissionDate", "Submission Date is required"],
    ] as const) {
      await expect(fieldError(page, id)).toHaveText(message);
    }

    await field(page, "type").selectOption({ label: "Documents" });
    await field(page, "marks").fill("0");
    await field(page, "date").fill("2026-12-10");
    await field(page, "submissionDate").fill("2026-12-09");
    await submit(page).click();
    await expect(fieldError(page, "marks")).toHaveText(
      "Marks must be a number greater than 0",
    );
    await expect(fieldError(page, "submissionDate")).toHaveText(
      "Submission Date can't be before Date",
    );

    await field(page, "type").selectOption({ label: "Quiz" });
    await submit(page).click();
    await expect(fieldError(page, "questionIds")).toHaveText(
      "Select at least one question",
    );
    expect(await homeworkOf(prefix)).toEqual([]);
  });

  test("the Document: a 6 MB file and an .exe renamed .pdf are refused; a dropped file is taken", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${HOMEWORK}/new`);
    const input = page.locator("input[type=file][name=document]");
    await input.setInputFiles(pdfFile("big.pdf", 6 * 1024 * 1024));
    await expect(fieldError(page, "document")).toHaveText(
      "Document must be 5 MB or smaller",
    );
    await input.setInputFiles({
      name: "setup.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]),
    });
    await expect(fieldError(page, "document")).toHaveText(
      "Document must be a PDF, DOC, DOCX, JPG or PNG file",
    );
    await page.getByRole("button", { name: "Remove Document" }).click();
    await expect(fieldError(page, "document")).toHaveCount(0);
    await expect(field(page, "document")).toHaveText("Add file");

    // Dropped on the box, like one picked with Add file.
    const zone = field(page, "document").locator("..");
    const dataTransfer = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(
        new File(["%PDF-1.4\n%dropped"], "dropped.pdf", {
          type: "application/pdf",
        }),
      );
      return transfer;
    });
    await zone.dispatchEvent("dragover", { dataTransfer });
    await zone.dispatchEvent("drop", { dataTransfer });
    await expect(zone).toContainText("dropped.pdf");
    await expect(field(page, "document")).toHaveText("Change file");
    await expect(fieldError(page, "document")).toHaveCount(0);
  });

  test("adds a Documents homework with a 1 MB PDF", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${HOMEWORK}/new`);
    await fillHomework(page, HW_DOC);
    await page
      .locator("input[type=file][name=document]")
      .setInputFiles(pdfFile("chapter-2.pdf", 1024 * 1024));
    await expect(field(page, "document").locator("..")).toContainText(
      "chapter-2.pdf",
    );
    await submit(page).click();
    await expectPath(page, HOMEWORK);
    await expect(toast(page, "Homework created successfully")).toBeVisible();

    const [saved] = await homeworkOf(prefix);
    expect(saved).toMatchObject({
      className: CLASS,
      sectionName: SEC_A,
      subjectName: SUB.name,
      type: "DOCUMENTS",
      marks: "100.00",
      date: "2026-12-08",
      submissionDate: "2026-12-15",
      description: "Read chapter 2.",
      status: "ACTIVE",
      questionIds: [],
    });
    expect(saved?.documentFileId).not.toBeNull();
    const [file] = await fileRows([saved?.documentFileId ?? 0]);
    expect(file).toMatchObject({
      originalName: "chapter-2.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024 * 1024 + 9,
    });

    await homeworkSearch(page).fill(prefix);
    await expectRows(homeworkRows(page), [
      [
        "1",
        "Documents",
        `${CLASS} (${SEC_A})`,
        SUB.name,
        "08 Dec 2026",
        "15 Dec 2026",
        "100",
        "Download",
        "",
      ],
    ]);
    const download = homeworkRows(page).getByRole("link", {
      name: /^Download the document of /,
    });
    await expect(download).toHaveAttribute(
      "href",
      `/api/files/${saved?.documentFileId}`,
    );
    const response = await page.request.get(
      `/api/files/${saved?.documentFileId}`,
    );
    expect(response.status()).toBe(200);
    expect(response.headers()["content-disposition"]).toMatch(/^attachment/);
  });

  test("adds a quiz from two groups: Marks 15, read-only; the ? dialog", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${HOMEWORK}/new`);
    await fillHomework(page, HW_QUIZ);
    const card = page.getByRole("region", { name: "Question List" });
    await expect(card).toContainText("Select The Questions For This Homework.");
    await expect(field(page, "marks")).toHaveValue("0");
    await expect(field(page, "marks")).toHaveAttribute("readonly", "");

    await field(page, "questionGroup").selectOption({ label: GROUP });
    const groupTable = card.getByRole("table", {
      name: "Questions of the group",
    });
    await expect(groupTable.getByRole("columnheader")).toHaveText([
      "Select",
      "Question",
      "Mark",
      "Type",
    ]);
    await expect(groupTable.locator("tbody tr")).toHaveCount(5);
    for (const q of [Q1, Q2, Q3, Q4]) await tick(page, q);
    await expect(
      page.getByText("Selected: 4 questions · 10 marks"),
    ).toBeVisible();
    // Another group: the ticks stay.
    await field(page, "questionGroup").selectOption({ label: GROUP_2 });
    await expect(groupTable.locator("tbody tr")).toHaveCount(1);
    await tick(page, Q6);
    await expect(
      page.getByText("Selected: 5 questions · 15 marks"),
    ).toBeVisible();
    await expect(field(page, "marks")).toHaveValue("15");
    await field(page, "questionGroup").selectOption({ label: GROUP });
    await expect(
      groupTable.getByRole("checkbox", { name: `Select ${Q1.text}` }),
    ).toBeChecked();

    // Documents clears the questions.
    await field(page, "type").selectOption({ label: "Documents" });
    await expect(card).toHaveCount(0);
    await field(page, "type").selectOption({ label: "Quiz" });
    await expect(
      page.getByText("Selected: 0 questions · 0 marks"),
    ).toBeVisible();
    await field(page, "questionGroup").selectOption({ label: GROUP });
    for (const q of [Q1, Q2, Q3, Q4]) await tick(page, q);
    await field(page, "questionGroup").selectOption({ label: GROUP_2 });
    await tick(page, Q6);

    await submit(page).click();
    await expectPath(page, HOMEWORK);
    await expect(toast(page, "Homework created successfully")).toBeVisible();
    const ids = (await questionsOf(QUESTION_PREFIX)).map((q) => q.id);
    const quiz = (await homeworkOf(prefix)).find((h) => h.type === "QUIZ");
    expect(quiz).toMatchObject({
      marks: "15.00",
      documentFileId: null,
      // Q1–Q4, then Q6, in the order they were ticked.
      questionIds: [ids[0], ids[1], ids[2], ids[3], ids[5]],
    });

    await homeworkSearch(page).fill(prefix);
    // Newest date first: the quiz (09 Dec), then the Documents (08 Dec).
    await expectRows(homeworkRows(page), [
      [
        "1",
        "Quiz",
        `${CLASS} (${SEC_A})`,
        SUB.name,
        "09 Dec 2026",
        "20 Dec 2026",
        "15",
        "—",
        "",
      ],
      [
        "2",
        "Documents",
        `${CLASS} (${SEC_A})`,
        SUB.name,
        "08 Dec 2026",
        "15 Dec 2026",
        "100",
        "Download",
        "",
      ],
    ]);
    // A Documents homework has no "?".
    await expect(
      homeworkRows(page)
        .nth(1)
        .getByRole("button", { name: /^Questions of / }),
    ).toHaveCount(0);
    await expect(
      homeworkRows(page)
        .nth(1)
        .getByRole("link", { name: /^Submissions of / }),
    ).toBeVisible();

    await homeworkRows(page)
      .first()
      .getByRole("button", { name: /^Questions of / })
      .click();
    const dialog = page.getByRole("dialog", { name: "Questions" });
    await expect(dialog).toBeVisible();
    const items = dialog.getByRole("listitem", { name: /^Question \d$/ });
    await expect(items).toHaveCount(5);
    await expect(items.first()).toContainText(`1. ${Q1.text}`);
    await expect(items.first()).toContainText("Single Choice · Mark: 2");
    await expect(items.first()).toContainText("Correct: Dhaka");
    await expect(items.nth(1)).toContainText("Correct: 5");
    await expect(items.nth(2)).toContainText("Correct: True");
    await expect(items.nth(4)).toContainText(`5. ${Q6.text}`);
    await expect(dialog).toContainText("Total: 15");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("a question used in homework keeps all but its status and can't be deleted", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${QUESTIONS}?q=${encodeURIComponent(Q1.text)}`);
    await questionRows(page)
      .getByRole("button", { name: `Delete ${Q1.text}` })
      .click();
    await confirmIn(page, "Delete this question?");
    await expect(
      toast(page, "This question is used in homework and can't be deleted."),
    ).toBeVisible();
    expect(await questionsOf(Q1.text)).toHaveLength(1);

    await questionRows(page)
      .getByRole("link", { name: `Edit ${Q1.text}` })
      .click();
    await expect(
      page.getByText(
        "This question is used in homework, so only its status can change.",
      ),
    ).toBeVisible();
    for (const id of ["type", "questionGroupId", "mark", "questionText"]) {
      await expect(field(page, id)).toBeDisabled();
    }
    await expect(field(page, "options-0")).toBeDisabled();
    await expect(field(page, "status")).toBeEnabled();
    await field(page, "status").selectOption({ label: "Inactive" });
    await submit(page, "Update").click();
    await expectPath(page, QUESTIONS);
    await expect(toast(page, "Question updated successfully")).toBeVisible();
    expect((await questionsOf(Q1.text))[0]).toMatchObject({
      ...saved(Q1),
      status: "INACTIVE",
    });

    // An inactive question is not offered to a new quiz…
    await showPage(page, `${HOMEWORK}/new`);
    await field(page, "type").selectOption({ label: "Quiz" });
    await field(page, "questionGroup").selectOption({ label: GROUP });
    await expect(
      page.getByRole("checkbox", { name: `Select ${Q1.text}` }),
    ).toHaveCount(0);
    // …but stays in the quiz that has it.
    const quiz = (await homeworkOf(prefix)).find((h) => h.type === "QUIZ");
    await showPage(page, `${HOMEWORK}/${quiz?.id}/edit`);
    await expect(
      page.getByRole("checkbox", { name: `Select ${Q1.text}` }),
    ).toBeChecked();

    // Back to Active for the checks that follow.
    const [q1] = await questionsOf(Q1.text);
    await showPage(page, `${QUESTIONS}/${q1?.id}/edit`);
    await field(page, "status").selectOption({ label: "Active" });
    await submit(page, "Update").click();
    await expectPath(page, QUESTIONS);
  });

  test("the filters and Enter Keyword narrow the list, in the URL", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, HOMEWORK);
    await page
      .getByRole("combobox", { name: "Filter by class" })
      .selectOption({ label: CLASS });
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await page
      .getByRole("combobox", { name: "Filter by section" })
      .selectOption({ label: SEC_A });
    await expect(page).toHaveURL(/[?&]section=\d+/);
    await page
      .getByRole("combobox", { name: "Filter by subject" })
      .selectOption({ label: SUB.name });
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expect(homeworkRows(page)).toHaveCount(2);
    await homeworkSearch(page).fill("chapter");
    await expect(page).toHaveURL(/[?&]q=chapter/);
    await expect(homeworkRows(page)).toHaveCount(1);
    await expect(homeworkRows(page)).toContainText("Documents");
    // A refresh keeps them all.
    await showPage(page);
    await expect(
      page.getByRole("combobox", { name: "Filter by section" }),
    ).toHaveValue(/\d+/);
    await expect(homeworkSearch(page)).toHaveValue("chapter");
    await expect(homeworkRows(page)).toHaveCount(1);
    await homeworkSearch(page).fill("no such homework");
    await expect(page.getByText("No Data Available")).toBeVisible();
  });

  test("edits both homework; a bad id shows 404", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    const [doc, quiz] = await homeworkOf(prefix);
    const fileId = doc?.documentFileId ?? 0;

    await showPage(page, `${HOMEWORK}/${doc?.id}/edit`);
    await expect(breadcrumb(page)).toHaveText(/Home\s*Homework\s*Edit/);
    const [schoolClass] = await recordsNamed("class", CLASS);
    await expect(field(page, "classId")).toHaveValue(String(schoolClass?.id));
    await expect(field(page, "type")).toHaveValue("DOCUMENTS");
    await expect(field(page, "marks")).toHaveValue("100");
    await expect(field(page, "date")).toHaveValue("2026-12-08");
    await expect(field(page, "description")).toHaveValue("Read chapter 2.");
    const zone = field(page, "document").locator("..");
    await expect(zone).toContainText("chapter-2.pdf");
    await expect(
      zone.getByRole("link", { name: "Download Document" }),
    ).toHaveAttribute("href", `/api/files/${fileId}`);
    await field(page, "marks").fill("50");
    await page.getByRole("button", { name: "Remove Document" }).click();
    await expect(field(page, "document")).toHaveText("Add file");
    await submit(page, "Update").click();
    await expectPath(page, HOMEWORK);
    await expect(toast(page, "Homework updated successfully")).toBeVisible();
    expect((await homeworkOf(prefix))[0]).toMatchObject({
      marks: "50.00",
      documentFileId: null,
    });
    expect(await fileRows([fileId])).toEqual([]);

    await showPage(page, `${HOMEWORK}/${quiz?.id}/edit`);
    await expect(field(page, "marks")).toHaveValue("15");
    await expect(
      page.getByText("Selected: 5 questions · 15 marks"),
    ).toBeVisible();
    await field(page, "questionGroup").selectOption({ label: GROUP });
    await untick(page, Q4);
    await expect(field(page, "marks")).toHaveValue("10");
    await field(page, "submissionDate").fill("2026-12-08");
    await submit(page, "Update").click();
    await expect(fieldError(page, "submissionDate")).toHaveText(
      "Submission Date can't be before Date",
    );
    await field(page, "submissionDate").fill("2026-12-20");
    await submit(page, "Update").click();
    await expectPath(page, HOMEWORK);
    const ids = (await questionsOf(QUESTION_PREFIX)).map((q) => q.id);
    expect((await homeworkOf(prefix))[1]).toMatchObject({
      marks: "10.00",
      questionIds: [ids[0], ids[1], ids[2], ids[5]],
    });

    for (const id of ["999999999", "abc", "0"]) {
      await page.goto(`${HOMEWORK}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
  });

  test("the ZZ teacher adds, edits and deletes a homework, under their own area", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, TEACHER_ACCOUNT, "t-hw");
    try {
      await showPage(page, T_HOMEWORK);
      await expect(
        nav(page).getByRole("link", { name: "Homeworks", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        breadcrumb(page).getByRole("link", { name: "Home", exact: true }),
      ).toHaveAttribute("href", HOME.teacher.path);
      // The admin's homework: teachers work on all classes (OQ-2).
      await homeworkSearch(page).fill(prefix);
      await expect(homeworkRows(page)).toHaveCount(2);

      await page.getByRole("link", { name: "Add Homework" }).click();
      await expectPath(page, `${T_HOMEWORK}/new`);
      await fillHomework(page, HW_TEACHER);
      await submit(page).click();
      await expectPath(page, T_HOMEWORK);
      await expect(toast(page, "Homework created successfully")).toBeVisible();
      const mine = (await homeworkOf(prefix)).find(
        (h) => h.sectionName === SEC_B,
      );
      expect(mine).toMatchObject({ type: "DOCUMENTS", marks: "20.00" });

      // The search applies after its debounce: wait for the one row.
      await homeworkSearch(page).fill("Teacher");
      await expect(homeworkRows(page)).toHaveCount(1);
      await homeworkRows(page)
        .getByRole("link", { name: /^Edit / })
        .click();
      await expectPath(page, `${T_HOMEWORK}/${mine?.id}/edit`);
      await field(page, "status").selectOption({ label: "Inactive" });
      await submit(page, "Update").click();
      await expectPath(page, T_HOMEWORK);
      expect(
        (await homeworkOf(prefix)).find((h) => h.id === mine?.id),
      ).toMatchObject({ status: "INACTIVE" });

      await homeworkSearch(page).fill("Teacher");
      await expect(homeworkRows(page)).toHaveCount(1);
      await homeworkRows(page)
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmIn(page, "Delete this homework?");
      await expect(toast(page, "Homework deleted successfully")).toBeVisible();
      expect(
        (await homeworkOf(prefix)).find((h) => h.id === mine?.id),
      ).toBeUndefined();

      // The admin's pages are not theirs.
      await page.goto(HOMEWORK);
      await expectPath(page, HOME.teacher.path);
    } finally {
      await context.close();
    }
  });

  test("an admin deletes a homework with its document", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${HOMEWORK}/new`);
    await fillHomework(page, { ...HW_DOC, description: "Delete me" });
    await page
      .locator("input[type=file][name=document]")
      .setInputFiles(pdfFile("delete-me.pdf", 4096));
    await submit(page).click();
    await expectPath(page, HOMEWORK);
    const made = (await homeworkOf(prefix)).find(
      (h) => h.description === "Delete me",
    );
    const fileId = made?.documentFileId ?? 0;
    expect(await fileRows([fileId])).toHaveLength(1);

    await showPage(page, `${HOMEWORK}?q=Delete`);
    await homeworkRows(page)
      .getByRole("button", { name: /^Delete / })
      .click();
    await confirmIn(page, "Delete this homework?");
    await expect(toast(page, "Homework deleted successfully")).toBeVisible();
    expect(await fileRows([fileId])).toEqual([]);
    expect((await page.request.get(`/api/files/${fileId}`)).status()).toBe(404);
  });

  test("a student can't open the question or homework pages", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.student);
    for (const path of [
      QUESTIONS,
      T_QUESTIONS,
      `${T_QUESTIONS}/new`,
      HOMEWORK,
      `${HOMEWORK}/new`,
      T_HOMEWORK,
    ]) {
      await page.goto(path);
      await expectPath(page, HOME.student.path);
    }
  });
});

// ------------------------------------------------------------------ Clean-up

async function deleteRows(
  page: Page,
  list: Locator,
  title: string,
): Promise<void> {
  while ((await list.count()) > 0) {
    const before = await list.count();
    await list
      .first()
      .getByRole("button", { name: /^Delete / })
      .click();
    await confirmIn(page, title);
    await expect(list).toHaveCount(before - 1);
  }
}

async function cleanUp(browser: Browser): Promise<void> {
  const { context, page } = await openAs(browser, ACCOUNTS.admin, "clean-up");
  try {
    await showPage(
      page,
      `${HOMEWORK}?${new URLSearchParams({ q: prefix, perPage: "100" })}`,
    );
    await deleteRows(page, homeworkRows(page), "Delete this homework?");

    await showPage(
      page,
      `${QUESTIONS}?${new URLSearchParams({ q: QUESTION_PREFIX, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      questionRows(page).filter({ hasText: QUESTION_PREFIX }),
      "Delete this question?",
    );

    await showPage(page, `${ASSIGNS}?perPage=100`);
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Subject Assign", exact: true })
        .getByRole("row")
        .filter({
          has: page.getByRole("rowheader", { name: new RegExp(`^${prefix} `) }),
        }),
      "Delete this subject assign?",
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
    await showPage(page, `${SUBJECTS}?perPage=100`);
    await deleteRows(
      page,
      page
        .getByRole("table", { name: "Subject", exact: true })
        .getByRole("row")
        .filter({ has: page.getByRole("cell", { name: SUB.code }) }),
      "Delete this subject?",
    );

    await showPage(
      page,
      `${STAFF}?${new URLSearchParams({ q: RUN, perPage: "100" })}`,
    );
    const staffRow = page.locator("tbody tr").filter({ hasText: TEACHER.code });
    if ((await staffRow.count()) > 0) {
      const name = (await staffRow.getByRole("rowheader").textContent()) ?? "";
      await staffRow.getByRole("button", { name: /^Delete / }).click();
      await confirmIn(page, `Delete ${name.trim()}?`);
      await expect(staffRow).toHaveCount(0);
    }

    for (const [path, name, title] of [
      [CLASSES, CLASS, "Delete this class?"],
      [SECTIONS, SEC_A, "Delete this section?"],
      [SECTIONS, SEC_B, "Delete this section?"],
      [GROUPS, GROUP, "Delete this question group?"],
      [GROUPS, GROUP_2, "Delete this question group?"],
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

    expect(await homeworkOf(prefix)).toEqual([]);
    expect(await questionsOf(QUESTION_PREFIX)).toEqual([]);
    expect(await recordsNamed("question_group", prefix)).toEqual([]);
    expect(await subjectAssignsOf(prefix)).toEqual([]);
    expect(await subjectsCoded(SUB.code)).toEqual([]);
    expect(
      (await staffCoded("ZZH-")).filter((s) => s.staffCode.endsWith(RUN_UPPER)),
    ).toEqual([]);
    for (const name of [
      "department",
      "designation",
      "class",
      "section",
    ] as const) {
      expect(await recordsNamed(name, prefix), name).toEqual([]);
    }
  } finally {
    await context.close();
  }
}
