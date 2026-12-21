// A-09 Subject Assign list and A-10 add / edit (PRD §4.3), run as the admin
// against the TEST database. Its records are this run's only: classes and
// sections "ZZ Test SA<run> …", subjects coded "ZZ-SA<run>-…", their Class
// Setup and their assigns. The seeded teachers are only picked, never
// changed. Everything is deleted through the UI at the end: assigns, then
// the setup, then subjects, classes and sections. The database is only read
// (test-db.ts). It runs after the Class, Section, Subject and Class Setup
// checks (playwright.config.ts), which count those tables' rows.
import { createHash } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  fieldError,
  HOME,
  LOGIN_PAGE,
  showPage,
  signInViaApi,
  test,
  type Role,
} from "./support";
import {
  classSetupOf,
  recordsNamed,
  subjectAssignCount,
  subjectAssignItemCount,
  subjectAssignsOf,
  subjectsCoded,
} from "./test-db";

const LIST = "/admin/academic/subject-assign";
const NEW = `${LIST}/new`;
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";

const RUN = process.env.E2E_RUN_ID ?? "";
const prefix = `ZZ Test SA${RUN}`;
const name = (suffix: string) => `${prefix} ${suffix}`;
const codePrefix = `ZZ-SA${RUN.toUpperCase()}`;
const CLASS_1 = name("Class 1");
const CLASS_2 = name("Class 2");
const SEC_1 = name("Sec 1");
const SEC_2 = name("Sec 2");

type TestSubject = { code: string; name: string; type: "Theory" | "Practical" };
const subject = (n: string, type: TestSubject["type"]): TestSubject => ({
  code: `${codePrefix}-${n}`,
  name: name(`Subject ${n}`),
  type,
});
const S101 = subject("101", "Theory");
const S102 = subject("102", "Practical");
const S103 = subject("103", "Theory"); // inactive
const S104 = subject("104", "Theory");
const label = (s: TestSubject) => `${s.name} (${s.code})`;

const TEACHER_ONE = "Teacher One";
const TEACHER_TWO = "Teacher Two";
const ALREADY =
  "Subjects are already assigned to this class and section. Please edit the existing record.";

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const table = (page: Page) =>
  page.getByRole("table", { name: "Subject Assign", exact: true });
const rowOf = (page: Page, className: string, sectionName: string) =>
  table(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", {
        name: `${className} ${sectionName}`,
        exact: true,
      }),
    });
const pairName = (className: string, sectionName: string) =>
  `${className} (${sectionName}) subject assign`;
const field = (page: Page, id: string) => page.locator(`#${id}`);
const subjectSelect = (page: Page, row: number) =>
  field(page, `rows-${row}-subjectId`);
const teacherSelect = (page: Page, row: number) =>
  field(page, `rows-${row}-teacherId`);
const addRow = (page: Page) =>
  page.getByRole("button", { name: "Add a subject and teacher" });
const removeRow = (page: Page, row: number) =>
  page.getByRole("button", { name: `Remove row ${row + 1}` });
const submit = (page: Page, text: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const popup = (page: Page) =>
  page.getByRole("dialog", { name: "Subject And Teacher" });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

/**
 * Opens `path` and lets the page hydrate (the network settles) before a
 * field is set: a choice made before React takes over the form is lost.
 */
async function openForm(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

async function signIn(page: Page, path: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await openForm(page, path);
}

/** The labels of a select's options. */
async function optionsOf(page: Page, id: string): Promise<string[]> {
  const labels = await field(page, id).locator("option").allTextContents();
  return labels.map((text) => text.trim());
}

/** Adds a record on the Class or Section page (its own two-panel form). */
async function addNameStatus(
  page: Page,
  path: string,
  recordName: string,
): Promise<void> {
  if (!page.url().endsWith(`${path}?perPage=100`)) {
    await page.goto(`${path}?perPage=100`);
  }
  await field(page, "name").fill(recordName);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    page.getByRole("rowheader", { name: recordName, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addSubject(
  page: Page,
  s: TestSubject,
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  await openForm(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(s.name);
  await field(page, "code").fill(s.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: s.type });
  await field(page, "status").selectOption({ label: status });
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

/** Fills row `row` of the Add / Edit form. */
async function fillRow(
  page: Page,
  row: number,
  s: TestSubject,
  teacher: string,
): Promise<void> {
  await subjectSelect(page, row).selectOption({ label: label(s) });
  await teacherSelect(page, row).selectOption({ label: teacher });
}

/** Adds an assign on the Add page and waits for the list. */
async function addAssign(
  page: Page,
  className: string,
  sectionName: string,
  rows: [TestSubject, string][],
): Promise<void> {
  await openForm(page, NEW);
  await field(page, "classId").selectOption({ label: className });
  await field(page, "sectionId").selectOption({ label: sectionName });
  for (const [index, [s, teacher]] of rows.entries()) {
    if (index > 0) await addRow(page).click();
    await fillRow(page, index, s, teacher);
  }
  await submit(page).click();
  await expectPath(page, LIST);
  await expect(
    toast(page, "Subject assign created successfully"),
  ).toBeVisible();
}

async function confirmDelete(page: Page, title: string): Promise<void> {
  const dialog = page.getByRole("alertdialog", { name: title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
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

test.describe("Subject Assign pages", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its classes, sections, Class Setup and subjects", async ({
    page,
  }) => {
    await signIn(page, `${CLASSES}?perPage=100`);
    await addNameStatus(page, CLASSES, CLASS_1);
    await addNameStatus(page, CLASSES, CLASS_2);
    await addNameStatus(page, SECTIONS, SEC_1);
    await addNameStatus(page, SECTIONS, SEC_2);

    // Class 1 links Sec 1 and Sec 2; Class 2 has no setup.
    await openForm(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await page.getByRole("checkbox", { name: SEC_1, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_2, exact: true }).check();
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expectPath(page, SETUPS);

    await addSubject(page, S101);
    await addSubject(page, S102);
    await addSubject(page, S103, "Inactive");
    await addSubject(page, S104);

    expect(await classSetupOf(CLASS_1)).toMatchObject({
      sections: [SEC_1, SEC_2],
    });
    expect(await classSetupOf(CLASS_2)).toBeNull();
    expect(
      (await subjectsCoded(codePrefix)).map((s) => [s.code, s.status]),
    ).toEqual([
      [S101.code, "ACTIVE"],
      [S102.code, "ACTIVE"],
      [S103.code, "INACTIVE"],
      [S104.code, "ACTIVE"],
    ]);
  });

  test("matches the designs: the list, the empty state and the Add page", async ({
    page,
  }) => {
    await signIn(page, LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Subject Assign" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Home" }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(
      breadcrumb.getByText("Subject Assign", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "Sr No",
      "Class (Section)",
      "Subject/teacher",
      "Status",
      "Action",
    ]);
    const main = page.getByRole("main");
    await expect(main.getByRole("checkbox")).toHaveCount(0);
    await expect(main.getByRole("searchbox")).toHaveCount(0);
    await expect(
      nav(page).getByRole("link", { name: "Subject assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    // Nobody assigns in 2025: its list is the empty state (Subject Assign.png).
    await switchSession(page, "2025");
    await expect(page.getByText("No Data Available")).toBeVisible();
    await expect(
      page.getByText("Please Add New Entity Regarding This Table"),
    ).toBeVisible();
    await switchSession(page, "2026");

    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Subject Assign",
    ]);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("form", { name: "Subject Assign" }),
    ).toBeVisible();
    await expect(page.locator("label[for=classId]")).toHaveText("Class*");
    await expect(page.locator("label[for=sectionId]")).toHaveText("Section*");
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(
      page.getByRole("heading", { name: "Add Subject And Teacher" }),
    ).toBeVisible();
    // One empty row, as designed.
    await expect(page.locator("label[for=rows-0-subjectId]")).toHaveText(
      "Subject*",
    );
    await expect(page.locator("label[for=rows-0-teacherId]")).toHaveText(
      "Teacher*",
    );
    await expect(subjectSelect(page, 0)).toHaveValue("");
    await expect(teacherSelect(page, 0)).toHaveValue("");
    expect((await optionsOf(page, "rows-0-subjectId"))[0]).toBe(
      "Select Subject",
    );
    expect((await optionsOf(page, "rows-0-teacherId"))[0]).toBe(
      "Select Teacher",
    );
    await expect(removeRow(page, 0)).toBeVisible();
    await expect(subjectSelect(page, 1)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      LIST,
    );
    await expect(submit(page)).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Subject assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    // + adds rows until every subject is in one.
    const subjectCount = (await optionsOf(page, "rows-0-subjectId")).length - 1;
    for (let rows = 1; rows < subjectCount; rows += 1) {
      await addRow(page).click();
    }
    await expect(subjectSelect(page, subjectCount - 1)).toBeVisible();
    await expect(addRow(page)).toBeDisabled();
    await removeRow(page, subjectCount - 1).click();
    await expect(addRow(page)).toBeEnabled();
    await expect(addRow(page)).toBeFocused();
  });

  test("offers set-up classes, their own sections and active subjects", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const classes = await optionsOf(page, "classId");
    expect(classes[0]).toBe("Select Class");
    expect(classes).toContain(CLASS_1);
    expect(classes).not.toContain(CLASS_2);

    // Section waits for a class, then lists only that class's sections.
    await expect(field(page, "sectionId")).toBeDisabled();
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await expect(field(page, "sectionId")).toBeEnabled();
    expect(await optionsOf(page, "sectionId")).toEqual([
      "Select Section",
      SEC_1,
      SEC_2,
    ]);
    await field(page, "sectionId").selectOption({ label: SEC_2 });

    // Another class clears the section.
    const other = classes.find((c) => c !== "Select Class" && c !== CLASS_1);
    if (other) {
      await field(page, "classId").selectOption({ label: other });
      await expect(field(page, "sectionId")).toHaveValue("");
      expect(await optionsOf(page, "sectionId")).not.toContain(SEC_1);
    }
    await field(page, "classId").selectOption({ label: "Select Class" });
    await expect(field(page, "sectionId")).toBeDisabled();
    await expect(field(page, "sectionId")).toHaveValue("");

    const subjects = await optionsOf(page, "rows-0-subjectId");
    expect(subjects).toEqual(
      expect.arrayContaining([label(S101), label(S102), label(S104)]),
    );
    expect(subjects).not.toContain(label(S103));
    const teachers = await optionsOf(page, "rows-0-teacherId");
    expect(teachers).toEqual(
      expect.arrayContaining([TEACHER_ONE, TEACHER_TWO]),
    );
    expect(teachers).not.toContain("Admin One");
  });

  test("an incomplete form shows its messages and saves nothing", async ({
    page,
  }) => {
    await signIn(page, NEW);
    const before = await subjectAssignCount("2026");

    await submit(page).click();
    await expect(fieldError(page, "classId")).toHaveText("Class is required");
    await expect(fieldError(page, "sectionId")).toHaveText(
      "Section is required",
    );
    await expect(fieldError(page, "rows-0-subjectId")).toHaveText(
      "Subject is required",
    );
    await expect(fieldError(page, "rows-0-teacherId")).toHaveText(
      "Teacher is required",
    );
    await expect(field(page, "classId")).toBeFocused();

    // A row with its subject but no teacher.
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await field(page, "sectionId").selectOption({ label: SEC_1 });
    await subjectSelect(page, 0).selectOption({ label: label(S101) });
    await submit(page).click();
    await expect(fieldError(page, "rows-0-subjectId")).toHaveCount(0);
    await expect(fieldError(page, "rows-0-teacherId")).toHaveText(
      "Teacher is required",
    );

    // No rows at all.
    await removeRow(page, 0).click();
    await submit(page).click();
    await expect(page.locator("#rows-error")).toHaveText(
      "Add at least one subject and teacher",
    );
    expect(await subjectAssignCount("2026")).toBe(before);
  });

  test("a subject can't be chosen twice", async ({ page }) => {
    await signIn(page, NEW);
    await subjectSelect(page, 0).selectOption({ label: label(S101) });
    await addRow(page).click();
    const taken = subjectSelect(page, 1).locator("option", {
      hasText: label(S101),
    });
    await expect(taken).toBeDisabled();
    await expect(
      subjectSelect(page, 0).locator("option", { hasText: label(S101) }),
    ).toBeEnabled();

    // Forced past the disabled option, the schema still refuses it.
    await taken.evaluate((option) => option.removeAttribute("disabled"));
    await subjectSelect(page, 1).selectOption({ label: label(S101) });
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await field(page, "sectionId").selectOption({ label: SEC_1 });
    await teacherSelect(page, 0).selectOption({ label: TEACHER_ONE });
    await teacherSelect(page, 1).selectOption({ label: TEACHER_ONE });
    await submit(page).click();
    await expect(fieldError(page, "rows-1-subjectId")).toHaveText(
      "This subject is already added",
    );
    expect(await subjectAssignsOf(prefix)).toEqual([]);
  });

  test("adds an assign: two subjects, one teacher; the list shows the pair", async ({
    page,
  }) => {
    await signIn(page, LIST);
    await addAssign(page, CLASS_1, SEC_1, [
      [S101, TEACHER_ONE],
      [S102, TEACHER_ONE],
    ]);
    const row = rowOf(page, CLASS_1, SEC_1);
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("rowheader")).toContainText(CLASS_1);
    await expect(row.getByRole("cell").nth(2)).toHaveText("Active");
    // Newest first.
    await expect(
      table(page).getByRole("row").nth(1).getByRole("rowheader"),
    ).toHaveText(`${CLASS_1} ${SEC_1}`);

    await page.reload();
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(1);
    expect(await subjectAssignsOf(prefix)).toMatchObject([
      {
        session: "2026",
        className: CLASS_1,
        sectionName: SEC_1,
        status: "ACTIVE",
        items: [
          { subjectCode: S101.code, teacherEmail: "teacher1@school.test" },
          { subjectCode: S102.code, teacherEmail: "teacher1@school.test" },
        ],
      },
    ]);
  });

  test("the eye opens the Subject And Teacher popup; X, Close and Esc close it", async ({
    page,
  }) => {
    await signIn(page, LIST);
    const eye = rowOf(page, CLASS_1, SEC_1).getByRole("button", {
      name: "View subjects and teachers",
    });

    await eye.click();
    await expect(popup(page)).toBeVisible();
    await expect(popup(page).getByRole("columnheader")).toHaveText([
      "Subject",
      "Type",
      "Teacher",
    ]);
    const lines = popup(page).getByRole("row");
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(1).getByRole("cell")).toHaveText([
      `${label(S101)}Mandatory`,
      "Theory",
      TEACHER_ONE,
    ]);
    await expect(lines.nth(2).getByRole("cell")).toHaveText([
      `${label(S102)}Mandatory`,
      "Practical",
      TEACHER_ONE,
    ]);

    // The X.
    await popup(page).getByRole("button", { name: "Close" }).first().click();
    await expect(popup(page)).toBeHidden();
    await expect(eye).toBeFocused();

    // Close at the bottom.
    await eye.click();
    await popup(page)
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await expect(popup(page)).toBeHidden();
    await expect(eye).toBeFocused();

    // Esc.
    await eye.click();
    await expect(popup(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup(page)).toBeHidden();
    await expect(eye).toBeFocused();
  });

  test("the same class and section again is refused", async ({ page }) => {
    await signIn(page, NEW);
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await field(page, "sectionId").selectOption({ label: SEC_1 });
    await fillRow(page, 0, S104, TEACHER_TWO);
    await submit(page).click();
    await expect(fieldError(page, "sectionId")).toHaveText(ALREADY);
    await expectPath(page, NEW);
    expect(await subjectAssignsOf(prefix)).toHaveLength(1);
  });

  test("edit is filled in; removing, adding and re-teaching rows keeps the ids that stay", async ({
    page,
  }) => {
    const [saved] = await subjectAssignsOf(prefix);
    if (!saved) throw new Error("the assign of the add test is missing");
    const row101 = saved.items[0]?.id;

    await signIn(page, LIST);
    await page
      .getByRole("link", { name: `Edit ${pairName(CLASS_1, SEC_1)}` })
      .click();
    await expectPath(page, `${LIST}/${saved.id}/edit`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Subject Assign" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByText("Edit", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      nav(page).getByRole("link", { name: "Subject assign", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(field(page, "classId").locator("option:checked")).toHaveText(
      CLASS_1,
    );
    await expect(field(page, "sectionId").locator("option:checked")).toHaveText(
      SEC_1,
    );
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(subjectSelect(page, 0).locator("option:checked")).toHaveText(
      label(S101),
    );
    await expect(subjectSelect(page, 1).locator("option:checked")).toHaveText(
      label(S102),
    );
    await expect(teacherSelect(page, 1).locator("option:checked")).toHaveText(
      TEACHER_ONE,
    );

    await removeRow(page, 1).click();
    await teacherSelect(page, 0).selectOption({ label: TEACHER_TWO });
    await addRow(page).click();
    await fillRow(page, 1, S104, TEACHER_TWO);
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(
      toast(page, "Subject assign updated successfully"),
    ).toBeVisible();

    await rowOf(page, CLASS_1, SEC_1)
      .getByRole("button", { name: "View subjects and teachers" })
      .click();
    const lines = popup(page).getByRole("row");
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(1).getByRole("cell")).toHaveText([
      `${label(S101)}Mandatory`,
      "Theory",
      TEACHER_TWO,
    ]);
    await expect(lines.nth(2).getByRole("cell")).toHaveText([
      `${label(S104)}Mandatory`,
      "Theory",
      TEACHER_TWO,
    ]);
    await page.keyboard.press("Escape");

    const [after] = await subjectAssignsOf(prefix);
    expect(after?.id).toBe(saved.id);
    expect(after?.items).toEqual([
      {
        id: row101,
        subjectCode: S101.code,
        teacherEmail: "teacher2@school.test",
      },
      {
        id: expect.any(Number),
        subjectCode: S104.code,
        teacherEmail: "teacher2@school.test",
      },
    ]);
  });

  test("unknown and invalid ids show the 404 page", async ({ page }) => {
    await signIn(page, LIST);
    for (const id of ["999999", "abc", "0", "1.5"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
      await expect(field(page, "classId")).toHaveCount(0);
    }
  });

  test("a subject, section or Class Setup in use can't be removed (BR-A1, BR-G3)", async ({
    page,
  }) => {
    // The subject.
    await signIn(page, `${SUBJECTS}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${label(S101)}` }).click();
    await confirmDelete(page, "Delete this subject?");
    await expect(
      toast(
        page,
        "This subject is used in Subject Assign and can't be deleted.",
      ),
    ).toBeVisible();

    // Unticking Sec 1 from Class 1's setup.
    await page.goto(`${SETUPS}?perPage=100`);
    await page
      .getByRole("link", { name: `Edit ${CLASS_1} class setup` })
      .click();
    await page.getByRole("checkbox", { name: SEC_1, exact: true }).uncheck();
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(fieldError(page, "sectionIds")).toHaveText(
      `Section ${SEC_1} is used in Subject Assign for this class and can't be removed.`,
    );

    // The whole setup.
    await page.goto(`${SETUPS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${CLASS_1} class setup` })
      .click();
    await confirmDelete(page, "Delete this class setup?");
    await expect(
      toast(
        page,
        "This class setup is used in Subject Assign and can't be deleted.",
      ),
    ).toBeVisible();

    // Nothing changed.
    expect(await classSetupOf(CLASS_1)).toMatchObject({
      sections: [SEC_1, SEC_2],
    });
    expect((await subjectsCoded(codePrefix)).map((s) => s.code)).toContain(
      S101.code,
    );
  });

  test("another session has its own list: 2025 doesn't show this assign", async ({
    page,
  }) => {
    const [saved] = await subjectAssignsOf(prefix);
    await signIn(page, LIST);
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(1);
    await switchSession(page, "2025");
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(0);
    await page.goto(`${LIST}/${saved?.id}/edit`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await page.goto(LIST);
    await switchSession(page, "2026");
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(1);
  });

  test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await signIn(page, `${SECTIONS}?perPage=100`);
    // Enough assigns for a second page of 10: each needs a section of
    // Class 1. Sec 2 is free; the rest get new sections.
    const missing = Math.max(0, 11 - (await subjectAssignCount("2026")));
    const extra = Array.from({ length: Math.max(0, missing - 1) }, (_, i) =>
      name(`P${String(i + 1).padStart(2, "0")}`),
    );
    for (const section of extra) await addNameStatus(page, SECTIONS, section);
    if (extra.length > 0) {
      await page.goto(`${SETUPS}?perPage=100`);
      await page
        .getByRole("link", { name: `Edit ${CLASS_1} class setup` })
        .click();
      for (const section of extra) {
        await page
          .getByRole("checkbox", { name: section, exact: true })
          .check();
      }
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expectPath(page, SETUPS);
    }
    const sections = missing > 0 ? [SEC_2, ...extra] : [];
    for (const section of sections) {
      await addAssign(page, CLASS_1, section, [[S101, TEACHER_ONE]]);
    }
    const total = await subjectAssignCount("2026");
    expect(total).toBeGreaterThan(10);

    await page.goto(LIST);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).getByRole("cell").first();
    await expect(rows).toHaveCount(11);
    await expect(serial(1)).toHaveText("1");
    await expect(serial(10)).toHaveText("10");

    await page.getByRole("link", { name: "Next page" }).click();
    await expectPath(page, `${LIST}?page=2`);
    await expect(serial(1)).toHaveText("11");
    await page.reload();
    await expectPath(page, `${LIST}?page=2`);
    await expect(serial(1)).toHaveText("11");

    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("25");
    await expectPath(page, `${LIST}?perPage=25`);
    await expect(rows).toHaveCount(Math.min(total, 25) + 1);
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("25");
  });

  test("deleting an assign asks first and removes its rows", async ({
    page,
  }) => {
    const [saved] = await subjectAssignsOf(prefix);
    if (!saved) throw new Error("the assign of the add test is missing");
    expect(await subjectAssignItemCount(saved.id)).toBe(2);

    await signIn(page, `${LIST}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${pairName(CLASS_1, SEC_1)}` })
      .click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this subject assign?",
    });
    await expect(dialog).toContainText("This cannot be undone.");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(
      toast(page, "Subject assign deleted successfully"),
    ).toBeVisible();
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(0);

    await page.reload();
    await expect(rowOf(page, CLASS_1, SEC_1)).toHaveCount(0);
    expect(
      (await subjectAssignsOf(prefix)).some((a) => a.id === saved.id),
    ).toBe(false);
    expect(await subjectAssignItemCount(saved.id)).toBe(0);
  });
});

test.describe("Subject Assign pages: access", () => {
  const paths = [LIST, NEW, `${LIST}/1/edit`];

  test("signed out: the staff login, then back to the page", async ({
    page,
  }) => {
    for (const path of paths) {
      await page.goto(path);
      await expectPath(
        page,
        `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(path)}`,
      );
    }
    await page.locator("#email").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(ACCOUNTS.admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectPath(page, paths.at(-1) ?? "");
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const path of paths) {
        const response = await page.request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(307);
        expect(await response.text()).not.toContain("Select Subject");
        await page.goto(path);
        await expectPath(page, HOME[role].path);
      }
    });
  }
});

/**
 * Deletes this run's records through the UI, in the order the checklist
 * asks: assigns, then the setup, then subjects, classes and sections. Then
 * checks that none is left. Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${prefix}|subject-assign`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);

    // Assigns (all of this run's are in 2026, the current session).
    await showPage(page, `${LIST}?perPage=100`);
    const assigns = table(page)
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", {
          name: new RegExp(`^${prefix} Class`),
        }),
      });
    while ((await assigns.count()) > 0) {
      const before = await assigns.count();
      await assigns
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page, "Delete this subject assign?");
      await expect(assigns).toHaveCount(before - 1);
    }

    // The setup.
    await showPage(page, `${SETUPS}?perPage=100`);
    const setup = page.getByRole("button", {
      name: `Delete ${CLASS_1} class setup`,
    });
    if ((await setup.count()) > 0) {
      await setup.click();
      await confirmDelete(page, "Delete this class setup?");
      await expect(setup).toHaveCount(0);
    }

    // Subjects.
    await showPage(page, `${SUBJECTS}?perPage=100`);
    const subjects = page
      .getByRole("table", { name: "Subject", exact: true })
      .getByRole("row")
      .filter({
        has: page.getByRole("cell", { name: new RegExp(`^${codePrefix}-`) }),
      });
    while ((await subjects.count()) > 0) {
      const before = await subjects.count();
      await subjects
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page, "Delete this subject?");
      await expect(subjects).toHaveCount(before - 1);
    }

    // Classes and sections.
    for (const path of [CLASSES, SECTIONS]) {
      await showPage(page, `${path}?perPage=100`);
      const mine = page
        .getByRole("rowheader")
        .filter({ hasText: new RegExp(`^${prefix} `) });
      const names = await mine.allTextContents();
      if (names.length === 0) continue;
      for (const recordName of names) {
        await page
          .getByRole("checkbox", { name: `Select ${recordName}`, exact: true })
          .check();
      }
      await page.getByRole("button", { name: /^Delete Selected/ }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(mine).toHaveCount(0);
    }

    expect(await subjectAssignsOf(prefix)).toEqual([]);
    expect(await classSetupOf(CLASS_1)).toBeNull();
    expect(await subjectsCoded(codePrefix)).toEqual([]);
    expect(await recordsNamed("class", prefix)).toEqual([]);
    expect(await recordsNamed("section", prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
