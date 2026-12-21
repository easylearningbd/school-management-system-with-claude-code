// A-34 Promote Students (/admin/students/promote; PRD §4.3, BR-P9, OQ-37),
// run as the admin against the TEST database: the menu and the page as
// designed, then a promotion into the next session (NEXT): two of the
// class-section's three students get a 2027 class, created by the
// promotion, Active and never current, while their 2026 class stays as it
// was; the top bar lists 2027 as Upcoming; the student still sees the 2026
// class; Student Details ▸ Profile shows the Promotion History. Teachers and
// students are sent to their own dashboard.
//
// Its records are this run's (E2E_RUN_ID): two classes and a section with
// their Class Setups, a department, a guardian and ZZ Student 1, 2 and 3
// with logins; they stay, like the other specs' records. The promotions,
// the 2027 enrollments and the 2027 session are removed when the spec ends
// (promote-cleanup.ts; left-overs of a failed run first), as
// academic-session.spec.ts expects only 2026 and 2025. It runs last
// (chrome-promote), so no other spec sees 2027. Otherwise the database is
// only read (test-db.ts), to prove what was saved.
import { createHash } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { PROMOTE_ADMISSION, removePromotionsInto } from "./promote-cleanup";
import {
  ACCOUNTS,
  type Account,
  expect,
  expectDashboard,
  expectPath,
  showPage,
  signInViaApi,
  test,
} from "./support";
import {
  academicSessionNamed,
  currentSessionNames,
  enrollmentsOf,
  type NameStatusTableName,
  promotionsOf,
  recordsNamed,
  studentsAdmitted,
} from "./test-db";

const PROMOTE = "/admin/students/promote";
const STUDENTS = "/admin/students";
const DEPARTMENTS = "/admin/staff/departments";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const GUARDIANS = "/admin/guardians";

/** school_test's current session (academic-session.spec.ts) and the next. */
const CURRENT = "2026";
const NEXT = "2027";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test PR${RUN}`;
const DEPT = `${prefix} Dept`;
const CLASS_1 = `${prefix} Class 1`;
const CLASS_2 = `${prefix} Class 2`;
const SEC = `${prefix} ZZ A`;
const FROM = `${CLASS_1} (${SEC})`;
const TO = `${CLASS_2} (${SEC})`;
const ADMISSION = `${PROMOTE_ADMISSION}${RUN_UPPER}`;

const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|promote`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const GUARDIAN = { name: `${prefix} Guardian`, phone: `018 ${RUN_DIGITS} 07` };

type Kid = { n: number; admissionNo: string; name: string; account: Account };
function kid(n: number): Kid {
  const base = process.env.E2E_PR_PASSWORD;
  if (!base) {
    throw new Error(
      "E2E_PR_PASSWORD is not set; run through playwright.config.ts",
    );
  }
  const name = `ZZ Student ${n} PR${RUN}`;
  return {
    n,
    admissionNo: `${ADMISSION}-00${n}`,
    name,
    account: {
      role: "student",
      name,
      email: `zz.pr.${RUN}.s${n}@school.test`,
      password: `${base}${n}`,
    },
  };
}
const S1 = kid(1);
const S2 = kid(2);
const S3 = kid(3);

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const breadcrumb = (page: Page) =>
  page.getByRole("navigation", { name: "Breadcrumb" });
const list = (page: Page) =>
  page.getByRole("table", { name: "Promote List", exact: true });
const tick = (page: Page, s: Kid) =>
  page.getByRole("checkbox", { name: `Promote ${s.name}`, exact: true });
const roll = (page: Page, s: Kid) =>
  page.getByRole("textbox", { name: `Roll of ${s.name}`, exact: true });
const promoteButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Promote", exact: true });

/** Opens `path` and lets the page hydrate before anything is clicked. */
async function open(page: Page, path?: string): Promise<void> {
  await showPage(page, path);
  await page.waitForLoadState("networkidle");
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(browser: Browser, who: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|promote|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
}

async function studentId(s: Kid): Promise<number> {
  const record = (await studentsAdmitted(ADMISSION)).find(
    (r) => r.admissionNo === s.admissionNo,
  );
  if (!record) throw new Error(`no student ${s.admissionNo}`);
  return record.id;
}

/** The rows' cells as text, each row's header included. */
async function rowsOf(page: Page): Promise<string[][]> {
  const rows = list(page).locator("tbody tr");
  const texts: string[][] = [];
  for (const row of await rows.all()) {
    texts.push(
      (await row.locator("th, td").allInnerTexts()).map((text) =>
        text.replace(/\s+/g, " ").trim(),
      ),
    );
  }
  return texts;
}

// ------------------------------------------------------------------ Set-up

/**
 * Adds a name + status record. Saved = the form is cleared and the row is
 * in the database. The list isn't searched: school_test keeps every run's
 * records, so a new one may be past the first page.
 */
async function addNameStatus(
  page: Page,
  path: string,
  table: NameStatusTableName,
  name: string,
) {
  await open(page, path);
  await field(page, "name").fill(name);
  await button(page, "Submit").click();
  await expect(field(page, "name")).toHaveValue("");
  expect(
    (await recordsNamed(table, name)).map((record) => record.name),
  ).toEqual([name]);
}

async function addStudent(page: Page, s: Kid) {
  await open(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(s.admissionNo);
  await field(page, "rollNo").fill(String(s.n));
  await field(page, "firstName").fill("ZZ Student");
  await field(page, "lastName").fill(`${s.n} PR${RUN}`);
  await field(page, "dateOfBirth").fill("2016-02-03");
  await field(page, "gender").selectOption({ label: "Female" });
  await field(page, "departmentId").selectOption({ label: DEPT });
  await field(page, "classId").selectOption({ label: CLASS_1 });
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
  await field(page, "email").fill(s.account.email);
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(s.account.password);
  await field(page, "confirmPassword").fill(s.account.password);
  await button(page, "Submit").click();
  await expectPath(page, STUDENTS);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

/** Removes this spec's promotions into 2027 and the session, if unused. */
async function removeNextSession(): Promise<void> {
  await removePromotionsInto(NEXT);
  expect(
    await academicSessionNamed(NEXT),
    `session ${NEXT} is still in school_test: something else uses it`,
  ).toBeNull();
}

test.describe("Promote Students", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  // A failed run's left-overs first; school_test must start without 2027.
  test.beforeAll(removeNextSession);
  test.afterAll(removeNextSession);

  test("makes its classes, section, department, guardian and students", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, DEPARTMENTS, "department", DEPT);
    await addNameStatus(page, CLASSES, "class", CLASS_1);
    await addNameStatus(page, CLASSES, "class", CLASS_2);
    await addNameStatus(page, SECTIONS, "section", SEC);
    for (const name of [CLASS_1, CLASS_2]) {
      await open(page, `${SETUPS}/new`);
      await field(page, "classId").selectOption({ label: name });
      await page.getByRole("checkbox", { name: SEC, exact: true }).check();
      await button(page, "Submit").click();
      await expectPath(page, SETUPS);
    }
    await open(page, `${GUARDIANS}/new`);
    await field(page, "name").fill(GUARDIAN.name);
    await field(page, "phone").fill(GUARDIAN.phone);
    await button(page, "Submit").click();
    await expectPath(page, GUARDIANS);
    for (const s of [S1, S2, S3]) await addStudent(page, s);
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(3);
  });

  test("the menu and the page as designed; Search needs every field", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, STUDENTS);
    await nav(page)
      .getByRole("link", { name: "Promote Students", exact: true })
      .click();
    await expectPath(page, PROMOTE);
    await expect(
      nav(page).getByRole("link", { name: "Promote Students", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      nav(page).getByRole("link", { name: "Students", exact: true }),
    ).not.toHaveAttribute("aria-current", /.*/);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Promote List",
    );
    await expect(breadcrumb(page)).toHaveText(/Home\s*Promote List$/);
    const form = page.getByRole("form", { name: "Promote Student" });
    await expect(
      form.getByRole("heading", { name: "Promote Students In Next Session" }),
    ).toBeVisible();
    await expect(field(page, "session").locator("option")).toHaveText([
      "Select Session",
      `${CURRENT} (Current)`,
      NEXT,
    ]);
    // No list before a search.
    await expect(list(page)).toHaveCount(0);

    await button(page, "Search").click();
    await expect(field(page, "class-error")).toHaveText("Select a class");
    await expect(field(page, "section-error")).toHaveText("Select a section");
    await expect(field(page, "session-error")).toHaveText("Select a session");
    await expect(field(page, "toClass-error")).toHaveText("Select a class");
    await expect(field(page, "toSection-error")).toHaveText("Select a section");
    await expectPath(page, PROMOTE);
  });

  test(`NEXT: promotes the ticked students into ${NEXT}; their ${CURRENT} class stays`, async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, PROMOTE);
    await field(page, "class").selectOption({ label: CLASS_1 });
    await field(page, "section").selectOption({ label: SEC });
    await field(page, "session").selectOption({ label: NEXT });
    await expect(field(page, "session-hint")).toHaveText(
      `Adds their ${NEXT} class. Students see it when ${NEXT} becomes the current session.`,
    );
    await field(page, "toClass").selectOption({ label: CLASS_2 });
    await field(page, "toSection").selectOption({ label: SEC });
    await button(page, "Search").click();
    await expect(page).toHaveURL(/[?&]session=NEXT(&|$)/);
    await expect(list(page)).toBeVisible();
    await page.waitForLoadState("networkidle");

    // By roll: Admission No, Student Name, the guardian, Result, Roll.
    const headers = list(page).getByRole("columnheader");
    await expect(headers).toHaveText([
      "Select",
      "Admission No",
      "Student Name",
      "Guardian Name",
      "Mobile Number",
      "Result",
      "Roll",
    ]);
    expect((await rowsOf(page)).map((cells) => cells.slice(1, 6))).toEqual(
      [S1, S2, S3].map((s) => [
        s.admissionNo,
        s.name,
        GUARDIAN.name,
        GUARDIAN.phone,
        "Pending",
      ]),
    );
    for (const s of [S1, S2, S3]) {
      await expect(roll(page, s)).toHaveValue(String(s.n));
    }
    await expect(page.getByText("0 of 3 selected")).toBeVisible();
    await expect(promoteButton(page)).toBeDisabled();

    await tick(page, S1).check();
    await tick(page, S2).check();
    await expect(page.getByText("2 of 3 selected")).toBeVisible();
    await roll(page, S2).fill("5");
    await promoteButton(page).click();
    const dialog = page.getByRole("alertdialog", {
      name: `Promote 2 students from ${FROM} to ${TO} in ${NEXT}?`,
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      `Adds their ${NEXT} class. Students see it when ${NEXT} becomes the current session.`,
    );
    await dialog.getByRole("button", { name: "Promote", exact: true }).click();
    await expect(toast(page, `2 students promoted to ${TO}`)).toBeVisible();

    // They leave the list; the note says why.
    await expect(list(page).locator("tbody tr")).toHaveCount(1);
    expect((await rowsOf(page)).map((cells) => cells[1])).toEqual([
      S3.admissionNo,
    ]);
    await expect(
      page.getByText(
        `2 students already have a class in ${NEXT} and aren't listed.`,
      ),
    ).toBeVisible();
    await expect(page.getByText("0 of 1 selected")).toBeVisible();

    // The session was added, Active and not current; 2026 stays current.
    expect(await academicSessionNamed(NEXT)).toEqual({
      name: NEXT,
      status: "ACTIVE",
      isCurrent: 0,
    });
    expect(await currentSessionNames()).toEqual([CURRENT]);
    // A new enrollment each; the 2026 one is unchanged.
    const before = { className: CLASS_1, sectionName: SEC };
    const after = { className: CLASS_2, sectionName: SEC };
    expect(await enrollmentsOf(await studentId(S1))).toMatchObject([
      { session: CURRENT, ...before, rollNo: 1 },
      { session: NEXT, ...after, rollNo: 1 },
    ]);
    expect(await enrollmentsOf(await studentId(S2))).toMatchObject([
      { session: CURRENT, ...before, rollNo: 2 },
      { session: NEXT, ...after, rollNo: 5 },
    ]);
    expect(await enrollmentsOf(await studentId(S3))).toMatchObject([
      { session: CURRENT, ...before, rollNo: 3 },
    ]);
    const promoted = (s: Kid, toRollNo: number) => ({
      admissionNo: s.admissionNo,
      fromSession: CURRENT,
      fromPlace: FROM,
      fromRollNo: s.n,
      toSession: NEXT,
      toPlace: TO,
      toRollNo,
      result: "PENDING",
      promotedBy: ACCOUNTS.admin.email,
    });
    expect(await promotionsOf(ADMISSION)).toEqual([
      promoted(S1, 1),
      promoted(S2, 5),
    ]);
  });

  test(`the top bar lists ${NEXT} as Upcoming; ${CURRENT} stays current`, async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await open(page, "/admin/dashboard");
    const switcher = page.getByRole("button", {
      name: `Academic session, ${CURRENT}`,
    });
    await switcher.click();
    const sessions = page.getByRole("listbox", { name: "Academic session" });
    const option = (year: string) =>
      sessions.getByRole("option", { name: new RegExp(`^Session ${year}`) });
    await expect(option(NEXT)).toContainText("Upcoming");
    await expect(option(NEXT)).toHaveAttribute("aria-selected", "false");
    await expect(option(CURRENT)).toContainText("Current");
    await expect(option(CURRENT)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(sessions).toBeHidden();
  });

  test(`a promoted student still sees the ${CURRENT} class`, async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, S1.account, "s1");
    try {
      await page.goto("/dashboard/class-routine");
      const sheet = page.getByRole("region", {
        name: "Class routine, printable",
      });
      await expect(sheet).toContainText(`Class: ${CLASS_1}`);
      await expect(sheet).toContainText(`Section: ${SEC}`);
      await expect(sheet).not.toContainText(CLASS_2);
    } finally {
      await context.close();
    }
  });

  test("Student Details ▸ Profile: the Promotion History", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    const history = page.getByRole("table", {
      name: "Promotion History",
      exact: true,
    });
    for (const [s, toRoll] of [
      [S1, 1],
      [S2, 5],
    ] as const) {
      await open(page, `${STUDENTS}/${await studentId(s)}`);
      const rows = history.locator("tbody tr");
      await expect(rows).toHaveCount(1);
      const cells = (await rows.first().locator("th, td").allInnerTexts()).map(
        (text) => text.trim(),
      );
      expect(cells[0]).toMatch(/^\d{2} [A-Z][a-z]{2} \d{4}$/);
      expect(cells.slice(1)).toEqual([
        `${FROM}, Roll ${s.n}`,
        `${TO}, Roll ${toRoll}`,
        `${CURRENT} → ${NEXT}`,
        "Pending",
      ]);
    }
    await open(page, `${STUDENTS}/${await studentId(S3)}`);
    // DataTable shows its empty state under the table, inside the card.
    await expect(history.locator("tbody tr")).toHaveCount(0);
    await expect(
      page
        .getByRole("region", { name: "Promotion History", exact: true })
        .getByText("No Data Available"),
    ).toBeVisible();
  });

  test("teachers and students are sent to their own dashboard", async ({
    browser,
  }) => {
    for (const [who, role, tag] of [
      [ACCOUNTS.teacher, "teacher", "teacher"],
      [S3.account, "student", "s3"],
    ] as const) {
      const { context, page } = await openAs(browser, who, tag);
      try {
        await page.goto(PROMOTE);
        await expectDashboard(page, role, who);
      } finally {
        await context.close();
      }
    }
  });
});
