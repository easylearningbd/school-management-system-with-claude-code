// A-18 Exam Type (PRD §4, Exam Type 2.png): the admin-only name + status
// page under Examination ▸ Type, with an "SL" column and no row checkboxes
// or bulk delete. Its records are named "ZZ Test Exam <run id> …" and
// deleted through the UI at the end; the seeded exam types are only read.
// Also the Examination menus of every role (PRD §4.1).
import type { Page } from "@playwright/test";
import { nameStatusChecklist } from "./name-status-checklist";
import {
  ACCOUNTS,
  expect,
  HOME,
  showPage,
  signInViaApi,
  test,
  type Role,
} from "./support";

const PATH = "/admin/examination/exam-types";
// Every built Examination page: admin only.
const EXAMINATION_PAGES = [
  PATH,
  "/admin/examination/marks-grades",
  "/admin/examination/marks-grades/new",
  "/admin/examination/marks-grades/1/edit",
  "/admin/examination/settings",
];

nameStatusChecklist({
  title: "Exam Type",
  singular: "exam type",
  plural: "exam types",
  path: PATH,
  table: "exam_type",
  selectable: false,
  serialLabel: "SL",
  navGroup: "Examination",
  navLabel: "Type",
  testLabel: "Exam",
});

const mainNav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

/** Opens a sidebar group (if closed) and returns its items' names. */
async function groupItems(page: Page, group: string) {
  const nav = mainNav(page);
  const button = nav.getByRole("button", { name: group, exact: true });
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    await button.click();
  }
  await expect(button).toHaveAttribute("aria-expanded", "true");
  // useId's ids hold characters a #selector would need escaped.
  const list = nav.locator(
    `[id="${await button.getAttribute("aria-controls")}"]`,
  );
  return list.getByRole("link");
}

test.describe("Exam Type seed data", () => {
  test("lists First Term, Mid Term and Final Exam, Active, as designed", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, PATH);
    const table = page.getByRole("table", { name: "Exam Type", exact: true });
    const rows = table.getByRole("row");
    // Seeded first, so they are the oldest rows: SL 1-3.
    for (const [index, name] of [
      "First Term Exam",
      "Mid Term Exam",
      "Final Exam",
    ].entries()) {
      const row = rows.nth(index + 1);
      await expect(row.getByRole("cell").first()).toHaveText(`${index + 1}`);
      await expect(row.getByRole("rowheader")).toHaveText(name);
      await expect(row.getByText("Active", { exact: true })).toBeVisible();
    }
  });
});

test.describe("Examination in the menus (PRD §4.1)", () => {
  test("the admin's group: Type, Marks Grade, Exam Assign, Marks Register, Settings, all built", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, PATH);
    const items = await groupItems(page, "Examination");
    await expect(items).toHaveText([
      "Type",
      "Marks Grade",
      "Exam Assign",
      "Marks Register",
      "Settings",
    ]);
    await expect(items.filter({ hasText: "Marks Register" })).toHaveAttribute(
      "href",
      "/admin/examination/marks-register",
    );
    await expect(items.filter({ hasText: "Exam Assign" })).toHaveAttribute(
      "href",
      "/admin/examination/exam-assign",
    );
    await expect(items.filter({ hasText: "Marks Grade" })).toHaveAttribute(
      "href",
      "/admin/examination/marks-grades",
    );
    await expect(items.filter({ hasText: "Settings" })).toHaveAttribute(
      "href",
      "/admin/examination/settings",
    );
    for (const gone of ["Results", "Merit list", "Marksheet"]) {
      await expect(mainNav(page).getByText(gone, { exact: true })).toHaveCount(
        0,
      );
    }
  });

  test("the teacher's: Examination ▸ Marks Register built; Report ▸ Marksheet, Merit List disabled", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    await page.goto(HOME.teacher.path);
    await expect(page.getByText(HOME.teacher.marker).first()).toBeVisible();

    const examination = await groupItems(page, "Examination");
    await expect(examination).toHaveText(["Marks Register"]);
    await expect(examination.first()).toHaveAttribute(
      "href",
      "/teacher/examination/marks-register",
    );

    const report = await groupItems(page, "Report");
    await expect(report).toHaveText(["Marksheet", "Merit List"]);
    for (const item of await report.all()) {
      await expect(item).toHaveAttribute("aria-disabled", "true");
    }
    await expect(
      mainNav(page).getByText("Reports", { exact: true }),
    ).toBeVisible();
    await expect(mainNav(page).getByText("Exams", { exact: true })).toHaveCount(
      0,
    );
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent home from every Examination page`, async ({
      page,
    }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const path of EXAMINATION_PAGES) {
        await page.goto(path);
        await expect(page).toHaveURL(HOME[role].path);
      }
    });
  }
});
