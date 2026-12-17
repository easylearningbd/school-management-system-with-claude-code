// A-19/A-20 Marks Grade (PRD §4; Marks Grade 2.png, Marks Grade Add 2.png)
// as the admin, against the TEST database. The test grades are "ZZ1 <run>"
// and "ZZ2 <run>", created INACTIVE: the seeded scale covers 0–100, so an
// Active one would overlap it. The seeded D is set Inactive and back, as it
// was. Everything made here is deleted through the UI at the end, and D is
// put back even if a test fails. The database is only read (test-db.ts).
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
} from "./support";
import { allMarksGrades, type MarksGradeDbRecord } from "./test-db";

const RUN = process.env.E2E_RUN_ID ?? "";
const ZZ1 = `ZZ1 ${RUN}`;
const ZZ2 = `ZZ2 ${RUN}`;
const LIST = "/admin/examination/marks-grades";
const OVERLAP = "75–85 overlaps A (70–79) and A+ (80–100).";
const GAP_D = "Active grades don't cover: 33–39.";

// The seeded scale as the list shows it: Name, Point, From, Upto, Remarks.
const SEEDED = [
  ["A+", "5.00", "80", "100", "A+"],
  ["A", "4.50", "70", "79", "A"],
  ["A-", "4.00", "60", "69", "A-"],
  ["B", "3.00", "50", "59", "B"],
  ["C", "2.00", "40", "49", "C"],
  ["D", "1.00", "33", "39", "D"],
  ["F", "0.00", "0", "32", "F"],
] as const;

const table = (page: Page) =>
  page.getByRole("table", { name: "Marks Grade", exact: true });
const bodyRows = (page: Page) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("cell") });
const row = (page: Page, name: string) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const gapNote = (page: Page) =>
  page.getByText("Active grades don't cover", { exact: false });
const field = (page: Page, id: string) => page.locator(`#${id}`);
const searchBox = (page: Page) =>
  page.getByRole("searchbox", { name: "Search marks grades" });

async function signIn(page: Page, path = LIST): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await showPage(page, path);
}

async function gradeNamed(name: string): Promise<MarksGradeDbRecord> {
  const grade = (await allMarksGrades()).find((g) => g.name === name);
  if (!grade) throw new Error(`no marks grade ${name}`);
  return grade;
}

type GradeForm = {
  name?: string;
  point?: string;
  from?: string;
  upto?: string;
  remarks?: string;
  status?: "Active" | "Inactive";
};

async function fillGrade(page: Page, values: GradeForm): Promise<void> {
  if (values.name !== undefined) await field(page, "name").fill(values.name);
  if (values.point !== undefined) await field(page, "point").fill(values.point);
  if (values.from !== undefined) {
    await field(page, "percentFrom").fill(values.from);
  }
  if (values.upto !== undefined) {
    await field(page, "percentUpto").fill(values.upto);
  }
  if (values.remarks !== undefined) {
    await field(page, "remarks").fill(values.remarks);
  }
  if (values.status !== undefined) {
    await field(page, "status").selectOption({ label: values.status });
  }
}

/** Opens the grade's edit page from the list's pencil. */
async function openEdit(page: Page, name: string): Promise<void> {
  await showPage(page, `${LIST}?perPage=100`);
  await row(page, name)
    .getByRole("link", { name: `Edit ${name}` })
    .click();
  await expect(page.getByRole("button", { name: "Update" })).toBeVisible();
  await expect(field(page, "name")).toHaveValue(name);
}

/** Edits the grade's status from its edit page; back on the list after. */
async function setStatus(
  page: Page,
  name: string,
  status: "Active" | "Inactive",
): Promise<void> {
  await openEdit(page, name);
  await fillGrade(page, { status });
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(toast(page, "Marks grade updated successfully")).toBeVisible();
  await expectPath(page, LIST);
}

test.describe("Marks Grade pages", () => {
  test.describe.configure({ mode: "serial" });
  // The seeded D as it was, to put back exactly.
  let seededD: MarksGradeDbRecord;

  test.beforeAll(async () => {
    seededD = await gradeNamed("D");
    expect(seededD.status).toBe("ACTIVE");
  });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser, seededD);
  });

  test("the list matches the design: the seeded scale A+ → F, no gap note, the sidebar", async ({
    page,
  }) => {
    await signIn(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Marks Grade" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Home" }),
    ).toHaveAttribute("href", HOME.admin.path);
    await expect(
      breadcrumb.getByText("Marks Grade", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("link", { name: "Add Marks Grade" }),
    ).toHaveAttribute("href", `${LIST}/new`);
    await expect(searchBox(page)).toHaveAttribute(
      "placeholder",
      "Enter Keyword",
    );
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Name",
      "Point",
      "Percent From",
      "Percent Upto",
      "Remarks",
      "Status",
      "Action",
    ]);

    // The seeded scale, highest band first; no other grade is in the way.
    const saved = await allMarksGrades();
    expect(saved.map((grade) => grade.name)).toEqual(
      SEEDED.map(([name]) => name),
    );
    await expect(bodyRows(page)).toHaveCount(SEEDED.length);
    for (const [
      index,
      [name, point, from, upto, remarks],
    ] of SEEDED.entries()) {
      await expect(bodyRows(page).nth(index).getByRole("cell")).toHaveText([
        `${index + 1}`,
        point,
        from,
        upto,
        remarks,
        "Active",
        "",
      ]);
      await expect(bodyRows(page).nth(index).getByRole("rowheader")).toHaveText(
        name,
      );
    }
    await expect(gapNote(page)).toHaveCount(0);
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("10");

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("button", { name: "Examination", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav.getByRole("link", { name: "Marks Grade", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("searches the names: “A” shows A+, A and A-, and survives a refresh", async ({
    page,
  }) => {
    await signIn(page);
    await searchBox(page).fill("A");
    await expectPath(page, `${LIST}?q=A`);
    await expect(table(page).getByRole("rowheader")).toHaveText([
      "A+",
      "A",
      "A-",
    ]);
    await showPage(page);
    await expect(searchBox(page)).toHaveValue("A");
    await expect(table(page).getByRole("rowheader")).toHaveText([
      "A+",
      "A",
      "A-",
    ]);

    await searchBox(page).fill(`zz-no-grade-${RUN}`.slice(0, 20));
    await expect(page.getByText("No Data Available")).toBeVisible();
    await searchBox(page).fill("");
    await expectPath(page, LIST);
    await expect(bodyRows(page)).toHaveCount(SEEDED.length);
  });

  test("the add page matches the design; Cancel goes back to the list", async ({
    page,
  }) => {
    await signIn(page, `${LIST}/new`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Marks Grade" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Marks Grade" }),
    ).toHaveAttribute("href", LIST);
    await expect(breadcrumb.getByText("Add New")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("form", { name: "Marks Grade" })).toBeVisible();

    for (const [id, label, placeholder] of [
      ["name", "Name*", "Enter Name"],
      ["point", "Point*", "Enter Point"],
      ["percentFrom", "Percent From*", "Enter Percent From"],
      ["percentUpto", "Percent Upto*", "Enter Percent Upto"],
      ["remarks", "Remarks", "Enter Remarks"],
    ] as const) {
      await expect(page.locator(`label[for=${id}]`)).toHaveText(label);
      await expect(field(page, id)).toHaveAttribute("placeholder", placeholder);
    }
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(
      page.getByRole("button", { name: "Submit", exact: true }),
    ).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("link", { name: "Marks Grade", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
  });

  test("checks each field in the browser and sends nothing", async ({
    page,
  }) => {
    await signIn(page, `${LIST}/new`);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        posts.push(request.url());
      }
    });
    const submit = page.getByRole("button", { name: "Submit", exact: true });

    await submit.click();
    await expect(fieldError(page, "name")).toHaveText("Name is required");
    await expect(fieldError(page, "point")).toHaveText("Point is required");
    await expect(fieldError(page, "percentFrom")).toHaveText(
      "Percent From is required",
    );
    await expect(fieldError(page, "percentUpto")).toHaveText(
      "Percent Upto is required",
    );

    const steps: [GradeForm, string, string][] = [
      [
        { name: ZZ1, point: "6", from: "75", upto: "85" },
        "point",
        "Point must be between 0.00 and 5.00",
      ],
      [{ point: "2.555" }, "point", "Point must be between 0.00 and 5.00"],
      [
        { point: "4.25", from: "7.5" },
        "percentFrom",
        "Percent From must be a whole number from 0 to 100",
      ],
      [
        { from: "75", upto: "101" },
        "percentUpto",
        "Percent Upto must be a whole number from 0 to 100",
      ],
      [
        { from: "90", upto: "80" },
        "percentUpto",
        "Percent Upto must be greater than or equal to Percent From",
      ],
      [
        { name: "x".repeat(21), upto: "95" },
        "name",
        "Name must be 20 characters or less",
      ],
    ];
    for (const [values, id, message] of steps) {
      await fillGrade(page, values);
      await submit.click();
      await expect(fieldError(page, id)).toHaveText(message);
      await expect(field(page, id)).toHaveAttribute("aria-invalid", "true");
    }
    expect(posts).toEqual([]);
  });

  test("adds ZZ1 Inactive (75–85); a seeded name in another case is refused", async ({
    page,
  }) => {
    await signIn(page, `${LIST}/new`);
    await fillGrade(page, {
      name: "a+",
      point: "4.25",
      from: "75",
      upto: "85",
      status: "Inactive",
    });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(fieldError(page, "name")).toHaveText(
      "A grade with this name already exists",
    );

    await fillGrade(page, { name: ZZ1 });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(toast(page, "Marks grade created successfully")).toBeVisible();
    await expectPath(page, LIST);
    await expect(row(page, ZZ1).getByRole("cell")).toHaveText([
      /^\d+$/,
      "4.25",
      "75",
      "85",
      "N/A",
      "Inactive",
      "",
    ]);
    await showPage(page);
    await expect(row(page, ZZ1)).toBeVisible();
    expect(await gradeNamed(ZZ1)).toMatchObject({
      point: "4.25",
      percentFrom: 75,
      percentUpto: 85,
      remarks: null,
      status: "INACTIVE",
    });
  });

  test("ZZ1 can't become Active: the message names A and A+; it stays Inactive", async ({
    page,
  }) => {
    await signIn(page);
    await openEdit(page, ZZ1);
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByText("Edit", { exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(field(page, "point")).toHaveValue("4.25");
    await expect(field(page, "percentFrom")).toHaveValue("75");
    await expect(field(page, "status")).toHaveValue("INACTIVE");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("link", { name: "Marks Grade", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await fillGrade(page, { status: "Active" });
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(fieldError(page, "percentFrom")).toHaveText(OVERLAP);
    await showPage(page);
    expect((await gradeNamed(ZZ1)).status).toBe("INACTIVE");

    // Cancel leaves without saving.
    await fillGrade(page, { point: "1.5" });
    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
    expect((await gradeNamed(ZZ1)).point).toBe("4.25");
  });

  test("D Inactive opens a 33–39 gap; ZZ2 may then take it, and D can't come back until ZZ2 goes", async ({
    page,
  }) => {
    await signIn(page);
    await setStatus(page, "D", "Inactive");
    await expect(gapNote(page)).toHaveText(GAP_D);
    await showPage(page);
    await expect(gapNote(page)).toHaveText(GAP_D);

    // ZZ2 Active in D's place is accepted while D is Inactive.
    await showPage(page, `${LIST}/new`);
    await fillGrade(page, {
      name: ZZ2,
      point: "1.00",
      from: "33",
      upto: "39",
      remarks: "Test band",
      status: "Active",
    });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(toast(page, "Marks grade created successfully")).toBeVisible();
    await expectPath(page, LIST);
    await expect(row(page, ZZ2)).toBeVisible();
    await expect(gapNote(page)).toHaveCount(0);

    // Making D Active runs the same check, against ZZ2 now.
    await openEdit(page, "D");
    await fillGrade(page, { status: "Active" });
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(fieldError(page, "percentFrom")).toHaveText(
      `33–39 overlaps ${ZZ2} (33–39).`,
    );

    await setStatus(page, ZZ2, "Inactive");
    await expect(gapNote(page)).toHaveText(GAP_D);
    await setStatus(page, "D", "Active");
    await expect(gapNote(page)).toHaveCount(0);
    await showPage(page);
    await expect(gapNote(page)).toHaveCount(0);
    expect(await gradeNamed("D")).toEqual(seededD);
  });

  test("deletes the ZZ grades after asking; Cancel keeps one", async ({
    page,
  }) => {
    await signIn(page, `${LIST}?perPage=100`);
    for (const name of [ZZ1, ZZ2]) {
      await row(page, name)
        .getByRole("button", { name: `Delete ${name}` })
        .click();
      const dialog = page.getByRole("alertdialog", {
        name: `Delete grade ${name}?`,
      });
      await expect(dialog).toContainText(`“${name}” will be deleted.`);
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(row(page, name)).toBeVisible();

      await row(page, name)
        .getByRole("button", { name: `Delete ${name}` })
        .click();
      await dialog.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(
        toast(page, "Marks grade deleted successfully"),
      ).toBeVisible();
      await expect(row(page, name)).toHaveCount(0);
    }
    await showPage(page);
    expect((await allMarksGrades()).map((grade) => grade.name)).toEqual(
      SEEDED.map(([name]) => name),
    );
  });

  test("an unknown or malformed id shows the 404 page", async ({ page }) => {
    await signIn(page);
    for (const id of ["999999", "abc", "0", "-1"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
      await expect(field(page, "point")).toHaveCount(0);
    }
  });
});

/**
 * Deletes the ZZ grades this run made and puts D back as it was, through the
 * UI, whatever the tests left. Nothing else is touched.
 */
async function cleanUp(
  browser: Browser,
  seededD: MarksGradeDbRecord | undefined,
): Promise<void> {
  const page = await browser.newPage();
  try {
    await signIn(page, `${LIST}?perPage=100`);
    for (const name of [ZZ1, ZZ2]) {
      if ((await row(page, name).count()) === 0) continue;
      await row(page, name)
        .getByRole("button", { name: `Delete ${name}` })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await expect(row(page, name)).toHaveCount(0);
    }
    if (seededD && (await gradeNamed("D")).status !== seededD.status) {
      await setStatus(page, "D", "Active");
    }
  } finally {
    await page.close();
  }
}
