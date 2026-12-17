// A-21/A-22 Exam Assign (admin only), PRD §4, run against the TEST
// database. Its records are this run's only: a class "ZZ Test EA<run> Class
// 1" with sections "… ZZ A" and "… ZZ B", subjects "… Sub 1–3" coded
// "ZZ-EA<RUN>-…", exam types "… Exam 1" and "… Exam 2" (and "… Exam 3", only
// so the list has a second page), Subject Assign ZZ A = Sub 1, 2, 3 and
// ZZ B = Sub 1, 2 with the seeded Teacher One (only referenced). Everything
// is deleted through the UI at the end, exam assigns first; the database is
// only read (test-db.ts). It runs after the other specs
// (playwright.config.ts).
import { createHash } from "node:crypto";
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
  allExamAssignCount,
  allExamAssignPartCount,
  examAssignsOf,
  recordsNamed,
  subjectAssignsOf,
  subjectsCoded,
} from "./test-db";

const LIST = "/admin/examination/exam-assign";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ASSIGNS = "/admin/academic/subject-assign";
const EXAM_TYPES = "/admin/examination/exam-types";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test EA${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SEC_B = named("ZZ B");
const EXAM_1 = named("Exam 1");
const EXAM_2 = named("Exam 2");
const EXAM_3 = named("Exam 3");
const CODE = `ZZ-EA${RUN_UPPER}`;
type Sub = { code: string; name: string };
const subject = (n: number): Sub => ({
  code: `${CODE}-${n}`,
  name: named(`Sub ${n}`),
});
const SUB_1 = subject(1);
const SUB_2 = subject(2);
const SUB_3 = subject(3);
const TEACHER_ONE = "Teacher One";
/** The keyword that finds this run's assigns only (every name has it). */
const OURS = `${LIST}?${new URLSearchParams({ q: `EA${RUN}`, perPage: "100" })}`;

const pair = (section: string) => `${CLASS} (${section})`;
/** "Final Exam · One (A) · English": an assign's name in buttons and messages. */
const label = (type: string, section: string, sub: Sub) =>
  `${type} · ${pair(section)} · ${sub.name}`;

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const fieldError = (page: Page, id: string) => page.locator(`#${id}-error`);
const submit = (page: Page, text: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const table = (page: Page) =>
  page.getByRole("table", { name: "Exam Assign", exact: true });
/** The list's rows of this run's class. */
const ourRows = (page: Page) =>
  table(page).locator("tbody tr").filter({ hasText: CLASS });
const chip = (page: Page, text: string) =>
  page.getByRole("button", { name: `Remove ${text}`, exact: true });
const banner = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "Already assigned" });
const titleOf = (page: Page, sub: Sub, row: number) =>
  page.getByRole("textbox", {
    name: `Title, ${sub.name}, row ${row}`,
    exact: true,
  });
const marksOf = (page: Page, sub: Sub, row: number) =>
  page.getByRole("textbox", {
    name: `Marks, ${sub.name}, row ${row}`,
    exact: true,
  });
const addRow = (page: Page, sub: Sub) =>
  page.getByRole("button", { name: `Add a mark row to ${sub.name}` });
const form = (page: Page) => page.getByRole("form", { name: "Exam Assign" });
const card = (page: Page, sub: Sub) =>
  page.getByRole("region", { name: sub.name, exact: true });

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

/** Picks `text` in a multi-select (typing narrows the list), then closes it. */
async function pick(page: Page, id: string, list: string, text: string) {
  const input = field(page, id);
  await input.click();
  await input.fill(text);
  await page
    .getByRole("listbox", { name: list })
    .getByRole("option", { name: text, exact: true })
    .click();
  await expect(chip(page, text)).toBeVisible();
  await input.press("Escape");
}

/** The options a multi-select offers now. */
async function offered(page: Page, id: string, list: string) {
  const input = field(page, id);
  await input.click();
  const options = page.getByRole("listbox", { name: list });
  await expect(options).toBeVisible();
  const texts = await options.getByRole("option").allTextContents();
  await input.press("Escape");
  return texts.map((text) => text.trim());
}

const SUBJECT_LIST = "Select Subject";
const TYPE_LIST = "Select Exam Type";

/** Ticks or unticks a section, then waits for the subjects it allows. */
async function tick(page: Page, section: string, on = true) {
  const box = page.getByRole("checkbox", { name: section, exact: true });
  if (on) await box.check();
  else await box.uncheck();
  await expect(field(page, "subjects")).toBeEnabled();
}

/**
 * Fills the Add page and submits it: every exam type x section x subject,
 * each subject with its rows (the first row is there, "Written").
 */
async function addAssigns(
  page: Page,
  types: string[],
  sections: string[],
  marks: [Sub, [string, string][]][],
) {
  await showPage(page, `${LIST}/new`);
  for (const type of types) await pick(page, "examTypeIds", TYPE_LIST, type);
  await field(page, "classId").selectOption({ label: CLASS });
  for (const section of sections) await tick(page, section);
  for (const [sub] of marks) {
    await pick(page, "subjects", SUBJECT_LIST, sub.name);
  }
  for (const [sub, rows] of marks) await fillCard(page, sub, rows);
  await expect(
    page.getByText(
      `Creates ${types.length * sections.length * marks.length} exam assign`,
    ),
  ).toBeVisible();
  await submit(page).click();
}

async function fillCard(page: Page, sub: Sub, rows: [string, string][]) {
  for (const [index, [title, mark]] of rows.entries()) {
    if (index > 0) await addRow(page, sub).click();
    await titleOf(page, sub, index + 1).fill(title);
    await marksOf(page, sub, index + 1).fill(mark);
  }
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
      label: TEACHER_ONE,
    });
  }
  await submit(page).click();
  await expectPath(page, ASSIGNS);
  await expect(
    toast(page, "Subject assign created successfully"),
  ).toBeVisible();
}

test.describe("Exam Assign", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, sections, exam types, subjects and Subject Assign", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signIn(page, ACCOUNTS.admin, CLASSES);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    for (const type of [EXAM_1, EXAM_2, EXAM_3]) {
      await addNameStatus(page, EXAM_TYPES, type);
    }

    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    for (const s of [SUB_1, SUB_2, SUB_3]) await addSubject(page, s);
    await addSubjectAssign(page, SEC_A, [SUB_1, SUB_2, SUB_3]);
    await addSubjectAssign(page, SEC_B, [SUB_1, SUB_2]);

    expect(await subjectAssignsOf(prefix)).toHaveLength(2);
    expect(await examAssignsOf(prefix)).toEqual([]);
  });

  test("the sidebar, the list and the Add page: design and the form's choices", async ({
    page,
  }) => {
    const empty = (await allExamAssignCount()) === 0;
    await signIn(page, ACCOUNTS.admin, LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Exam Assign" }),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("button", { name: "Examination", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Exam Assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs).toHaveText(/Home.*Exam Assign/);
    for (const [name, value] of [
      ["Filter by class", "Select Class"],
      ["Filter by section", "Select Section"],
      ["Filter by exam type", "Select Exam Type"],
      ["Filter by subject", "Select Subject"],
    ] as const) {
      const select = page.getByRole("combobox", { name });
      await expect(select.locator("option:checked")).toHaveText(value);
    }
    await expect(
      page.getByRole("combobox", { name: "Filter by section" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("searchbox", { name: "Search exam assigns" }),
    ).toHaveAttribute("placeholder", "Enter Keyword");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Exam Title",
      "Class (Section)",
      "Subjects",
      "Total Mark",
      "Mark Distribution",
      "Action",
    ]);
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("10");
    if (empty) await expect(page.getByText("No Data Available")).toBeVisible();

    await page.getByRole("link", { name: "Add Exam Assign" }).click();
    await expectPath(page, `${LIST}/new`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Exam Assign" }),
    ).toBeVisible();
    await expect(crumbs).toHaveText(/Home.*Exam Assign.*Add New/);
    await expect(
      nav(page).getByRole("link", { name: "Exam Assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    for (const [id, text] of [
      ["examTypeIds", "Exam Type*"],
      ["classId", "Class*"],
      ["subjects", "Subjects*"],
    ] as const) {
      await expect(page.locator(`label[for=${id}]`)).toHaveText(text);
    }
    await expect(page.locator("legend")).toHaveText("Section*");
    await expect(field(page, "examTypeIds")).toHaveAttribute(
      "placeholder",
      "Select Exam Type",
    );
    await expect(field(page, "subjects")).toHaveAttribute(
      "placeholder",
      "Select Subject",
    );
    await expect(field(page, "subjects")).toBeDisabled();
    await expect(form(page).getByRole("checkbox")).toHaveCount(0);

    await submit(page).click();
    await expect(fieldError(page, "examTypeIds")).toHaveText(
      "Select at least one exam type",
    );
    await expect(fieldError(page, "classId")).toHaveText("Select a class");
    await expect(fieldError(page, "sectionIds")).toHaveText(
      "Select at least one section",
    );
    await expect(fieldError(page, "subjects")).toHaveText(
      "Select at least one subject",
    );

    // The exam types' keys: Enter picks, Backspace drops the last, Escape closes.
    const types = field(page, "examTypeIds");
    await types.click();
    await types.fill(EXAM_1);
    await types.press("Enter");
    await expect(chip(page, EXAM_1)).toBeVisible();
    await types.press("Backspace");
    await expect(chip(page, EXAM_1)).toHaveCount(0);
    await types.press("Escape");
    await expect(page.getByRole("listbox", { name: TYPE_LIST })).toBeHidden();

    // The class's sections, then the subjects every ticked one has.
    await field(page, "classId").selectOption({ label: CLASS });
    await expect(form(page).getByRole("checkbox")).toHaveCount(2);
    await tick(page, SEC_A);
    await tick(page, SEC_B);
    expect(await offered(page, "subjects", SUBJECT_LIST)).toEqual([
      SUB_1.name,
      SUB_2.name,
    ]);
    await tick(page, SEC_B, false);
    expect(await offered(page, "subjects", SUBJECT_LIST)).toEqual([
      SUB_1.name,
      SUB_2.name,
      SUB_3.name,
    ]);

    // A card per subject, in the order chosen, its first row "Written".
    await pick(page, "subjects", SUBJECT_LIST, SUB_3.name);
    await pick(page, "subjects", SUBJECT_LIST, SUB_1.name);
    await expect(form(page).locator("h3")).toHaveText([SUB_3.name, SUB_1.name]);
    await expect(titleOf(page, SUB_3, 1)).toHaveValue("Written");
    await expect(card(page, SUB_3)).toContainText("Total Mark: 0");
    await marksOf(page, SUB_3, 1).fill("33.5");
    await addRow(page, SUB_3).click();
    await marksOf(page, SUB_3, 2).fill("66.5");
    await expect(card(page, SUB_3)).toContainText("Total Mark: 100");

    // ZZ B lacks Sub 3: ticking it drops Sub 3 and its card.
    await tick(page, SEC_B);
    await expect(chip(page, SUB_3.name)).toHaveCount(0);
    await expect(card(page, SUB_3)).toHaveCount(0);
    await expect(form(page).locator("h3")).toHaveText([SUB_1.name]);
    // A chip's × drops its card.
    await chip(page, SUB_1.name).click();
    await expect(card(page, SUB_1)).toHaveCount(0);

    // Another class: the sections start again.
    await field(page, "classId").selectOption({ label: "Select Class" });
    await expect(form(page).getByRole("checkbox")).toHaveCount(0);
    await field(page, "classId").selectOption({ label: CLASS });
    for (const section of [SEC_A, SEC_B]) {
      await expect(
        page.getByRole("checkbox", { name: section, exact: true }),
      ).not.toBeChecked();
    }
    await expect(field(page, "subjects")).toBeDisabled();

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
    expect(await examAssignsOf(prefix)).toEqual([]);
  });

  test("each check of the mark rows says what is wrong; nothing is saved", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page, ACCOUNTS.admin, `${LIST}/new`);
    await pick(page, "examTypeIds", TYPE_LIST, EXAM_1);
    await field(page, "classId").selectOption({ label: CLASS });
    await tick(page, SEC_A);
    await pick(page, "subjects", SUBJECT_LIST, SUB_1.name);
    const markError = (row: number) =>
      fieldError(page, `subjects-0-parts-${row}-mark`);
    const titleError = (row: number) =>
      fieldError(page, `subjects-0-parts-${row}-title`);
    const cardError = page.locator("#subjects-0-card-error");

    for (const [mark, message] of [
      ["", "Marks must be a number greater than 0"],
      ["0", "Marks must be a number greater than 0"],
      ["-1", "Marks must be a number greater than 0"],
      ["12.345", "Marks can have at most 2 decimals"],
    ]) {
      await marksOf(page, SUB_1, 1).fill(mark ?? "");
      await submit(page).click();
      await expect(markError(0)).toHaveText(message ?? "");
    }

    await marksOf(page, SUB_1, 1).fill("70");
    await titleOf(page, SUB_1, 1).fill("");
    await submit(page).click();
    await expect(titleError(0)).toHaveText("Title is required");
    await expect(markError(0)).toHaveCount(0);
    await titleOf(page, SUB_1, 1).fill("x".repeat(51));
    await submit(page).click();
    await expect(titleError(0)).toHaveText(
      "Title must be 50 characters or less",
    );

    // " written " is "Written" again; 999 + 1.01 is over 1000.
    await titleOf(page, SUB_1, 1).fill("Written");
    await marksOf(page, SUB_1, 1).fill("999");
    await addRow(page, SUB_1).click();
    await titleOf(page, SUB_1, 2).fill(" written ");
    await marksOf(page, SUB_1, 2).fill("1.01");
    await expect(card(page, SUB_1)).toContainText("Total Mark: 1000.01");
    await submit(page).click();
    await expect(titleError(1)).toHaveText(
      `Each title can be used once in ${SUB_1.name}`,
    );
    await expect(cardError).toHaveText("Total Mark can't be more than 1000");
    await titleOf(page, SUB_1, 2).fill("MCQ");
    await marksOf(page, SUB_1, 2).fill("1");
    await expect(card(page, SUB_1)).toContainText("Total Mark: 1000");

    // No rows: the card says so.
    for (const row of [2, 1]) {
      await page
        .getByRole("button", { name: `Remove ${SUB_1.name}, row ${row}` })
        .click();
    }
    await submit(page).click();
    await expect(cardError).toHaveText("Add at least one mark row");

    // Ten rows at most.
    for (let n = 0; n < 10; n++) await addRow(page, SUB_1).click();
    await expect(addRow(page, SUB_1)).toBeDisabled();

    await expect(page).toHaveURL(new RegExp(`${LIST}/new$`));
    expect(await examAssignsOf(prefix)).toEqual([]);
  });

  test("both exam types x both sections x Sub 1 and Sub 2 make 8 exam assigns", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, LIST);
    await addAssigns(
      page,
      [EXAM_1, EXAM_2],
      [SEC_A, SEC_B],
      [
        [
          SUB_1,
          [
            ["Written", "70"],
            ["MCQ", "30"],
          ],
        ],
        [SUB_2, [["Written", "100"]]],
      ],
    );
    await expectPath(page, LIST);
    await expect(
      toast(page, "8 exam assigns created successfully"),
    ).toBeVisible();

    const saved = await examAssignsOf(prefix);
    expect(saved).toHaveLength(8);
    expect(saved.every((assign) => assign.session === "2026")).toBe(true);
    for (const assign of saved) {
      const first = assign.subjectName === SUB_1.name;
      expect(assign.totalMark).toBe("100.00");
      expect(assign.parts).toEqual(
        first ? ["Written 70.00", "MCQ 30.00"] : ["Written 100.00"],
      );
    }

    // Newest first: the last made (Exam 2 · ZZ B · Sub 2) on top.
    await showPage(page, OURS);
    const made: [string, string, Sub][] = [];
    for (const type of [EXAM_1, EXAM_2]) {
      for (const section of [SEC_A, SEC_B]) {
        for (const sub of [SUB_1, SUB_2]) made.push([type, section, sub]);
      }
    }
    expect(await rowTexts(ourRows(page))).toEqual(
      made
        .reverse()
        .map(([type, section, sub], index) => [
          String(index + 1),
          type,
          pair(section),
          sub.name,
          "100",
          sub === SUB_1 ? "Written 70 MCQ 30" : "Written 100",
          "",
        ]),
    );
  });

  test("an assign that exists already: nothing is saved, and every one is named", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, LIST);
    await addAssigns(page, [EXAM_1], [SEC_A], [[SUB_1, [["Written", "100"]]]]);
    await expect(banner(page)).toHaveText(
      `Already assigned, so nothing was saved: ${label(EXAM_1, SEC_A, SUB_1)}.`,
    );
    await expect(page).toHaveURL(new RegExp(`${LIST}/new$`));

    // Sub 3 is new, Sub 1 isn't: still nothing is saved.
    await addAssigns(
      page,
      [EXAM_1, EXAM_2],
      [SEC_A],
      [
        [SUB_1, [["Written", "100"]]],
        [SUB_3, [["Written", "100"]]],
      ],
    );
    await expect(banner(page)).toHaveText(
      `Already assigned, so nothing was saved: ${label(EXAM_1, SEC_A, SUB_1)}; ${label(EXAM_2, SEC_A, SUB_1)}.`,
    );
    await page.reload();
    expect(await examAssignsOf(prefix)).toHaveLength(8);
  });

  test("the filters, alone and with the keyword, survive paging and a refresh", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page, ACCOUNTS.admin, LIST);
    // Four more (12 in all: two pages of 10); 33.5 + 66.5 is 100 exactly.
    await addAssigns(
      page,
      [EXAM_3],
      [SEC_A, SEC_B],
      [
        [
          SUB_1,
          [
            ["Written", "33.5"],
            ["Viva", "66.5"],
          ],
        ],
        [SUB_2, [["Practical", "40.25"]]],
      ],
    );
    await expectPath(page, LIST);
    await expect(
      toast(page, "4 exam assigns created successfully"),
    ).toBeVisible();
    const third = (await examAssignsOf(prefix)).filter(
      (assign) => assign.examTypeName === EXAM_3,
    );
    expect(
      third.map((assign) => [assign.subjectName, assign.totalMark]),
    ).toEqual([
      [SUB_1.name, "100.00"],
      [SUB_2.name, "40.25"],
      [SUB_1.name, "100.00"],
      [SUB_2.name, "40.25"],
    ]);

    const filter = (name: string) => page.getByRole("combobox", { name });
    const search = page.getByRole("searchbox", { name: "Search exam assigns" });

    await filter("Filter by class").selectOption({ label: CLASS });
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await expect(ourRows(page)).toHaveCount(10);
    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/[?&]page=2/);
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await expect(ourRows(page)).toHaveCount(2);
    await page.reload();
    await expect(ourRows(page)).toHaveCount(2);
    await expect(
      filter("Filter by class").locator("option:checked"),
    ).toHaveText(CLASS);

    // A change starts again at page 1.
    await filter("Filter by section").selectOption({ label: SEC_A });
    await expect(page).toHaveURL(/[?&]section=\d+/);
    await expect(page).not.toHaveURL(/[?&]page=/);
    await expect(ourRows(page)).toHaveCount(6);
    await filter("Filter by exam type").selectOption({ label: EXAM_3 });
    await expect(page).toHaveURL(/[?&]type=\d+/);
    await expect(ourRows(page)).toHaveCount(2);
    await filter("Filter by subject").selectOption({ label: SUB_1.name });
    await expect(page).toHaveURL(/[?&]subject=\d+/);
    await expect(ourRows(page)).toHaveCount(1);
    expect(await rowTexts(ourRows(page))).toEqual([
      [
        "1",
        EXAM_3,
        pair(SEC_A),
        SUB_1.name,
        "100",
        "Written 33.50 Viva 66.50",
        "",
      ],
    ]);

    // The keyword: each word in the exam type, class, section, subject or
    // a part title.
    await filter("Filter by subject").selectOption({ label: "Select Subject" });
    await expect(page).not.toHaveURL(/[?&]subject=/);
    await expect(ourRows(page)).toHaveCount(2);
    await search.fill("exam 3 practical");
    await expect(page).toHaveURL(/[?&]q=exam\+3\+practical/);
    await expect(ourRows(page)).toHaveCount(1);
    await expect(ourRows(page)).toContainText(SUB_2.name);
    await page.reload();
    await expect(search).toHaveValue("exam 3 practical");
    await expect(
      filter("Filter by section").locator("option:checked"),
    ).toHaveText(SEC_A);
    await expect(ourRows(page)).toHaveCount(1);
    await search.fill("viva");
    await expect(page).toHaveURL(/[?&]q=viva/);
    await expect(ourRows(page)).toHaveCount(1);
    await expect(ourRows(page)).toContainText(SUB_1.name);

    // The keyword alone: Viva is in both sections' Sub 1 of Exam 3.
    await showPage(page, `${LIST}?q=${encodeURIComponent(`EA${RUN} viva`)}`);
    await expect(ourRows(page)).toHaveCount(2);

    // Values that aren't choices are ignored.
    await showPage(page, `${LIST}?class=abc&type=999999999&section=7`);
    await expect(
      filter("Filter by class").locator("option:checked"),
    ).toHaveText("Select Class");
    await expect(
      filter("Filter by exam type").locator("option:checked"),
    ).toHaveText("Select Exam Type");
    await expect(table(page).locator("tbody tr")).toHaveCount(10);
  });

  test("edit: the choices are locked, a row is added and the total follows; an unknown id is not found", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, OURS);
    await page
      .getByRole("link", { name: `Edit ${label(EXAM_1, SEC_A, SUB_1)}` })
      .click();
    await expect(page).toHaveURL(new RegExp(`${LIST}/\\d+/edit$`));
    const editUrl = page.url();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toHaveText(/Home.*Exam Assign.*Edit/);
    await expect(
      nav(page).getByRole("link", { name: "Exam Assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    for (const [id, value] of [
      ["examType", EXAM_1],
      ["class", CLASS],
      ["section", SEC_A],
      ["subject", SUB_1.name],
    ] as const) {
      await expect(field(page, id)).toHaveValue(value);
      await expect(field(page, id)).toBeDisabled();
    }
    await expect(titleOf(page, SUB_1, 1)).toHaveValue("Written");
    await expect(marksOf(page, SUB_1, 1)).toHaveValue("70");
    await expect(titleOf(page, SUB_1, 2)).toHaveValue("MCQ");
    await expect(marksOf(page, SUB_1, 2)).toHaveValue("30");
    await expect(card(page, SUB_1)).toContainText("Total Mark: 100");

    await addRow(page, SUB_1).click();
    await titleOf(page, SUB_1, 3).fill("mcq");
    await marksOf(page, SUB_1, 3).fill("20");
    await submit(page, "Update").click();
    await expect(fieldError(page, "edit-parts-2-title")).toHaveText(
      `Each title can be used once in ${SUB_1.name}`,
    );
    await titleOf(page, SUB_1, 3).fill("Practical");
    await expect(card(page, SUB_1)).toContainText("Total Mark: 120");
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Exam assign updated successfully")).toBeVisible();

    const edited = (await examAssignsOf(prefix)).find(
      (assign) =>
        assign.examTypeName === EXAM_1 &&
        assign.sectionName === SEC_A &&
        assign.subjectName === SUB_1.name,
    );
    expect(edited?.totalMark).toBe("120.00");
    expect(edited?.parts).toEqual([
      "Written 70.00",
      "MCQ 30.00",
      "Practical 20.00",
    ]);
    await showPage(page, OURS);
    const row = ourRows(page).filter({
      has: page.getByRole("link", {
        name: `Edit ${label(EXAM_1, SEC_A, SUB_1)}`,
      }),
    });
    expect((await rowTexts(row))[0]?.slice(4, 6)).toEqual([
      "120",
      "Written 70 MCQ 30 Practical 20",
    ]);

    for (const id of ["999999999", "abc"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
    }
    // Another session's page doesn't show this session's assign.
    await showPage(page, OURS);
    await switchSession(page, "2025");
    await expect(ourRows(page)).toHaveCount(0);
    await page.goto(editUrl);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await page.goto(LIST);
    await switchSession(page, "2026");
    await showPage(page, OURS);
    await expect(ourRows(page)).toHaveCount(12);
  });

  test("delete asks first and takes the mark rows too", async ({ page }) => {
    const before = await allExamAssignPartCount();
    await signIn(page, ACCOUNTS.admin, OURS);
    const name = label(EXAM_3, SEC_B, SUB_1);
    await page
      .getByRole("button", { name: `Delete ${name}`, exact: true })
      .click();
    const dialog = page.getByRole("alertdialog", { name: `Delete ${name}?` });
    await expect(dialog).toContainText("Its mark distribution is deleted too.");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Exam assign deleted successfully")).toBeVisible();
    await page.reload();
    await expect(ourRows(page)).toHaveCount(11);
    await expect(
      page.getByRole("button", { name: `Delete ${name}`, exact: true }),
    ).toHaveCount(0);
    expect(await examAssignsOf(prefix)).toHaveLength(11);
    expect(await allExamAssignPartCount()).toBe(before - 2);
  });

  test("earlier pages keep what exam assigns use (BR-G3)", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, ACCOUNTS.admin, `${EXAM_TYPES}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${EXAM_1}`, exact: true })
      .click();
    await confirmIn(page, "Delete this exam type?");
    await expect(
      toast(
        page,
        "This exam type is used by exam routines or exam assigns and can't be deleted.",
      ),
    ).toBeVisible();
    await page.reload();
    expect(await recordsNamed("exam_type", EXAM_1)).toHaveLength(1);

    // Subject Assign may not take away a subject with exam assigns.
    const leftBehind = `${SUB_1.name} has exam assigns in ${pair(SEC_A)}. Delete them first.`;
    const assignA = `${pair(SEC_A)} subject assign`;
    await showPage(page, `${ASSIGNS}?perPage=100`);
    await page.getByRole("link", { name: `Edit ${assignA}` }).click();
    let row = -1;
    for (let index = 0; index < 3; index++) {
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
    await page.reload();
    const assigns = await subjectAssignsOf(prefix);
    expect(assigns).toHaveLength(2);
    expect(assigns.find((a) => a.sectionName === SEC_A)?.items).toHaveLength(3);
    expect(await examAssignsOf(prefix)).toHaveLength(11);
  });

  test("a teacher and a student have no Exam Assign, and its pages send them home", async ({
    page,
  }) => {
    const [saved] = await examAssignsOf(prefix);
    for (const account of [ACCOUNTS.teacher, ACCOUNTS.student]) {
      await page.context().clearCookies();
      await signInViaApi(page, account);
      await page.goto(HOME[account.role].path);
      await expect(
        page.getByText(HOME[account.role].marker).first(),
      ).toBeVisible();
      await expect(nav(page).getByText("Exam Assign")).toHaveCount(0);
      for (const path of [LIST, `${LIST}/new`, `${LIST}/${saved?.id}/edit`]) {
        await page.goto(path);
        await expectPath(page, HOME[account.role].path);
      }
    }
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
  const ip = createHash("sha256").update(`${RUN}|assign|clean-up`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const fixed = (title: string | RegExp) => async () => title;

    // Exam assigns first: everything else is in use while they are there.
    await showPage(page, OURS);
    await deleteRows(page, ourRows(page), fixed(/^Delete .+ · .+ · .+\?$/));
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
      [EXAM_TYPES, EXAM_1, "Delete this exam type?"],
      [EXAM_TYPES, EXAM_2, "Delete this exam type?"],
      [EXAM_TYPES, EXAM_3, "Delete this exam type?"],
      [CLASSES, CLASS, "Delete this class?"],
      [SECTIONS, SEC_A, "Delete this section?"],
      [SECTIONS, SEC_B, "Delete this section?"],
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

    expect(await subjectAssignsOf(prefix)).toEqual([]);
    expect(await subjectsCoded(CODE)).toEqual([]);
    for (const table of ["class", "section", "exam_type"] as const) {
      expect(await recordsNamed(table, prefix), table).toEqual([]);
    }
  } finally {
    await context.close();
  }
}
