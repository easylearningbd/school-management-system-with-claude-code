// A-28 Question Group (PRD §4 Homework, Question Group 2.png): the name +
// status page under Homeworks ▸ Question Group, with an "SL" column and no
// row checkboxes or bulk delete. Teachers have the same page (OQ-11) at
// /teacher/homework/question-groups. Its records are named
// "ZZ Test QGroup <run id> …" and deleted through the UI at the end.
import { nameStatusChecklist } from "./name-status-checklist";
import {
  ACCOUNTS,
  expect,
  HOME,
  showPage,
  signInViaApi,
  test,
} from "./support";
import { recordsNamed } from "./test-db";

nameStatusChecklist({
  title: "Question Group",
  singular: "question group",
  plural: "question groups",
  path: "/admin/homework/question-groups",
  table: "question_group",
  selectable: false,
  serialLabel: "SL",
  navGroup: "Homeworks",
  navLabel: "Question Group",
  testLabel: "QGroup",
});

const TEACHER_PAGE = "/teacher/homework/question-groups";
const prefix = `ZZ Test QTeacher ${process.env.E2E_RUN_ID}`;

test.describe("Question Group for teachers", () => {
  test.describe.configure({ mode: "serial" });

  test("the teacher's page: same form and table, their own Home and menu", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    await showPage(page, TEACHER_PAGE);
    await expect(
      page.getByRole("heading", { level: 1, name: "Question Group" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toHaveText(/Home\s*Homework\s*Question Group/);
    await expect(
      breadcrumb.getByRole("link", { name: "Home", exact: true }),
    ).toHaveAttribute("href", HOME.teacher.path);
    await expect(
      page.getByRole("heading", { level: 2, name: "Add Question Group" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("table", { name: "Question Group", exact: true })
        .getByRole("columnheader"),
    ).toHaveText(["SL", "Name", "Status", "Action"]);

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("button", { name: "Homeworks", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav.getByRole("link", { name: "Question Group", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(nav.getByText("Submissions")).toHaveCount(0);
  });

  test("a teacher adds and deletes a question group", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    await showPage(page, `${TEACHER_PAGE}?perPage=100`);
    const name = `${prefix} A`;
    await page.locator("#name").fill(name);
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    const row = page
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
    await expect(row.getByText("Active")).toBeVisible();
    expect(await recordsNamed("question_group", prefix)).toMatchObject([
      { name, status: "ACTIVE" },
    ]);

    await row.getByRole("button", { name: `Delete ${name}` }).click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this question group?",
    });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(row).toHaveCount(0);
    expect(await recordsNamed("question_group", prefix)).toEqual([]);
  });
});
