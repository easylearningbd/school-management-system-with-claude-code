// S-02 My Subjects (student only, read-only), PRD §4.5, run against the
// TEST database. Its records are this run's only: a class "ZZ Test SS<run>
// Class 1" with sections "… ZZ A" and "… ZZ B", a department, a
// designation, two staff teachers, subjects "… Sub 1" (Theory, …-102),
// "… Sub 2" (Practical, …-101) and "… Sub 3" (Theory, …-103), Subject Assign
// ZZ A = Sub 1 + Sub 2 and ZZ B = Sub 3, a guardian, a student in each
// section and one enrolled only in session 2025 (so not in this session).
// Everything is deleted through the UI at the end; the database is only
// read (test-db.ts). It runs after the other specs (playwright.config.ts).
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
  guardiansNamed,
  recordsNamed,
  staffCoded,
  studentsAdmitted,
  subjectAssignsOf,
  subjectsCoded,
} from "./test-db";

const PAGE = "/dashboard/subjects";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ASSIGNS = "/admin/academic/subject-assign";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const STUDENTS = "/admin/students";
const GUARDIANS = "/admin/guardians";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test SS${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const CLASS = named("Class 1");
const SEC_A = named("ZZ A");
const SEC_B = named("ZZ B");
const DEPT = named("Dept");
const DESIG = named("Desig");
const CODE = `ZZS${RUN_UPPER}`;
type Sub = { name: string; code: string; type: "Theory" | "Practical" };
const SUB_1: Sub = {
  name: named("Sub 1"),
  code: `${CODE}-102`,
  type: "Theory",
};
const SUB_2: Sub = {
  name: named("Sub 2"),
  code: `${CODE}-101`,
  type: "Practical",
};
const SUB_3: Sub = {
  name: named("Sub 3"),
  code: `${CODE}-103`,
  type: "Theory",
};

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(
    createHash("sha256").update(`${RUN}|subjects`).digest("hex").slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");
const phone = (area: string) => `${area} ${RUN_DIGITS} 01`;
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

type Teacher = {
  code: string;
  lastName: string;
  name: string;
  email: string;
  phone: string;
  password: string;
};
const teacher = (n: number): Teacher => ({
  code: `ZZS-00${n}-${RUN_UPPER}`,
  // First name "ZZ Test" + this last name: the account's name is named("Tn").
  lastName: `SS${RUN} T${n}`,
  name: named(`T${n}`),
  email: `zz.ss.${RUN}.t${n}@school.test`,
  phone: phone(`01${n}`),
  password: password(n),
});
const T1 = teacher(1);
const T2 = teacher(2);
const GUARDIAN = { name: named("Guardian"), phone: phone("019") };
const ADMISSION = `ZZS-${RUN_UPPER}`;
type Kid = {
  admissionNo: string;
  firstName: string;
  lastName: string;
  section: string;
  email: string;
  password: string;
};
const kid = (n: number, section: string): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  firstName: `Zzsubj${"abc"[n - 1]}`,
  lastName: `S${RUN}`,
  section,
  email: `zz.ss.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
const KID_A = kid(1, SEC_A);
const KID_B = kid(2, SEC_B);
/** Enrolled in session 2025 only: not enrolled this session. */
const KID_NONE = kid(3, SEC_A);
const account = (s: Kid): Account => ({
  role: "student",
  name: `${s.firstName} ${s.lastName}`,
  email: s.email,
  password: s.password,
});

const NO_SUBJECTS = "No subjects have been assigned to your class yet";
const NOT_ENROLLED = "You are not enrolled in a class this session.";

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, text = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const table = (page: Page) =>
  page.getByRole("table", { name: "Subject", exact: true });
const rows = (page: Page) => table(page).locator("tbody tr");
/** What a row shows: SL, Name, Code, Type, "Teacher name teacher email". */
const row = (sl: number, s: Sub, t: Teacher) => [
  String(sl),
  s.name,
  s.code,
  s.type,
  `${t.name} ${t.email}`,
];

async function confirmIn(page: Page, title: string | RegExp): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

async function signIn(page: Page, who: Account, to: string) {
  await signInViaApi(page, who);
  await showPage(page, to);
}

/** A browser of its own (own IP for the sign-in limit), signed in as `who`. */
async function openAs(
  browser: Browser,
  who: Account,
  tag: string,
  viewport = { width: 1600, height: 1200 },
) {
  const ip = createHash("sha256").update(`${RUN}|subjects|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport,
  });
  const page = await context.newPage();
  await signInViaApi(page, who);
  return { context, page };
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

async function addSubject(page: Page, s: Sub) {
  await showPage(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(s.name);
  await field(page, "code").fill(s.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: s.type });
  await submit(page).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function addTeacher(page: Page, t: Teacher) {
  await showPage(page, `${STAFF}/new`);
  await field(page, "staffCode").fill(t.code);
  await field(page, "designationId").selectOption({ label: DESIG });
  await field(page, "departmentId").selectOption({ label: DEPT });
  await field(page, "firstName").fill("ZZ Test");
  await field(page, "lastName").fill(t.lastName);
  await field(page, "gender").selectOption({ label: "Male" });
  await field(page, "dateOfBirth").fill("1990-01-02");
  await field(page, "email").fill(t.email);
  await field(page, "phone").fill(t.phone);
  await field(page, "basicSalary").fill("10000");
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(t.password);
  await field(page, "confirmPassword").fill(t.password);
  await submit(page).click();
  await expectPath(page, STAFF);
  await expect(toast(page, "Staff created successfully")).toBeVisible();
}

async function addSubjectAssign(
  page: Page,
  section: string,
  items: [Sub, Teacher][],
) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: section });
  for (const [index, [s, t]] of items.entries()) {
    if (index > 0) {
      await page
        .getByRole("button", { name: "Add a subject and teacher" })
        .click();
    }
    await field(page, `rows-${index}-subjectId`).selectOption({
      label: `${s.name} (${s.code})`,
    });
    await field(page, `rows-${index}-teacherId`).selectOption({
      label: t.name,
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
  await field(page, "rollNo").fill("1");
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

/** The Subject Assign of `section`, in this session. */
async function assignOf(section: string) {
  const found = (await subjectAssignsOf(prefix)).find(
    (a) => a.sectionName === section && a.session === "2026",
  );
  if (!found) throw new Error(`no subject assign for ${section}`);
  return found;
}

async function subjectId(s: Sub): Promise<number> {
  const found = (await subjectsCoded(s.code))[0];
  if (!found) throw new Error(`no subject ${s.code}`);
  return found.id;
}

// ------------------------------------------------------------------ Tests

test.describe("S-02 My Subjects", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 1600, height: 1200 } });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, sections, subjects, teachers, Subject Assign and students", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signIn(page, ACCOUNTS.admin, CLASSES);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);

    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    for (const s of [SUB_1, SUB_2, SUB_3]) await addSubject(page, s);
    await addTeacher(page, T1);
    await addTeacher(page, T2);
    await addSubjectAssign(page, SEC_A, [
      [SUB_1, T1],
      [SUB_2, T2],
    ]);
    await addSubjectAssign(page, SEC_B, [[SUB_3, T1]]);

    await showPage(page, `${GUARDIANS}/new`);
    await field(page, "name").fill(GUARDIAN.name);
    await field(page, "phone").fill(GUARDIAN.phone);
    await submit(page).click();
    await expectPath(page, GUARDIANS);
    await addStudent(page, KID_A);
    await addStudent(page, KID_B);
    // Enrolled in 2025, so not in this session (2026).
    await showPage(page, STUDENTS);
    await switchSession(page, "2025");
    await addStudent(page, KID_NONE);
    await showPage(page, STUDENTS);
    await switchSession(page, "2026");

    expect(await studentsAdmitted(ADMISSION)).toHaveLength(3);
    expect(
      (await subjectAssignsOf(prefix)).map((a) => [
        a.sectionName,
        a.items.map((i) => i.subjectCode),
      ]),
    ).toEqual([
      [SEC_A, [SUB_1.code, SUB_2.code]],
      [SEC_B, [SUB_3.code]],
    ]);
  });

  test("the ZZ A student: the sidebar link opens the page, as designed, by code", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, account(KID_A), "a");
    try {
      await showPage(page, HOME.student.path);
      const link = nav(page).getByRole("link", {
        name: "My subjects",
        exact: true,
      });
      await link.click();
      await expectPath(page, PAGE);
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("heading", { level: 1, name: "Subject" }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toHaveText(/Home\s*Subject/);
      await expect(
        page.getByRole("heading", { level: 2, name: "Subject" }),
      ).toBeVisible();
      await expect(table(page).getByRole("columnheader")).toHaveText([
        "SL",
        "Name",
        "Code",
        "Type",
        "Teacher",
      ]);
      // By code: …-101 (Sub 2) before …-102 (Sub 1).
      await expectRows(rows(page), [row(1, SUB_2, T2), row(2, SUB_1, T1)]);
      const dot = (text: string) =>
        rows(page)
          .getByText(text, { exact: true })
          .locator("span[aria-hidden=true]");
      await expect(dot("Practical")).toHaveClass(/\bbg-success\b/);
      await expect(dot("Theory")).toHaveClass(/\bbg-muted-foreground\b/);
      // The email sits under the name, smaller and muted.
      await expect(
        rows(page).first().getByText(T2.email, { exact: true }),
      ).toHaveClass(/text-xs/);

      // Read-only: no buttons, filters, search or paging in the page.
      const main = page.getByRole("main");
      await expect(main.getByRole("button")).toHaveCount(0);
      await expect(main.getByRole("combobox")).toHaveCount(0);
      await expect(main.getByRole("searchbox")).toHaveCount(0);

      // A class or section in the URL changes nothing.
      const [klass] = await recordsNamed("class", CLASS);
      const [secB] = await recordsNamed("section", SEC_B);
      await showPage(
        page,
        `${PAGE}?${new URLSearchParams({
          class: String(klass?.id),
          section: String(secB?.id),
          classId: String(klass?.id),
          sectionId: String(secB?.id),
        })}`,
      );
      await expectRows(rows(page), [row(1, SUB_2, T2), row(2, SUB_1, T1)]);
    } finally {
      await context.close();
    }
  });

  test("Subject Assign changes show at once: a new teacher, an inactive subject, an inactive assign", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const admin = await openAs(browser, ACCOUNTS.admin, "admin");
    const student = await openAs(browser, account(KID_A), "a-2");
    try {
      const a = admin.page;
      const s = student.page;
      const editAssign = `${ASSIGNS}/${(await assignOf(SEC_A)).id}/edit`;
      const editSub2 = `${SUBJECTS}/${await subjectId(SUB_2)}/edit`;

      // Sub 1's teacher becomes T2.
      await showPage(a, editAssign);
      await field(a, "rows-0-teacherId").selectOption({ label: T2.name });
      await submit(a, "Update").click();
      await expectPath(a, ASSIGNS);
      await expect(
        toast(a, "Subject assign updated successfully"),
      ).toBeVisible();
      await showPage(s, PAGE);
      await expectRows(rows(s), [row(1, SUB_2, T2), row(2, SUB_1, T2)]);

      // Sub 2 Inactive: gone.
      await showPage(a, editSub2);
      await field(a, "status").selectOption({ label: "Inactive" });
      await submit(a, "Update").click();
      await expectPath(a, SUBJECTS);
      await expect(toast(a, "Subject updated successfully")).toBeVisible();
      await showPage(s, PAGE);
      await expectRows(rows(s), [row(1, SUB_1, T2)]);

      // The assign Inactive: none at all.
      await showPage(a, editAssign);
      await field(a, "status").selectOption({ label: "Inactive" });
      await submit(a, "Update").click();
      await expectPath(a, ASSIGNS);
      await expect(
        toast(a, "Subject assign updated successfully"),
      ).toBeVisible();
      await showPage(s, PAGE);
      await expect(s.getByText(NO_SUBJECTS)).toBeVisible();
      await expect(table(s)).toHaveCount(0);

      // Undo both.
      await showPage(a, editAssign);
      await field(a, "status").selectOption({ label: "Active" });
      await submit(a, "Update").click();
      await expectPath(a, ASSIGNS);
      await showPage(a, editSub2);
      await field(a, "status").selectOption({ label: "Active" });
      await submit(a, "Update").click();
      await expectPath(a, SUBJECTS);
      await showPage(s, PAGE);
      await expectRows(rows(s), [row(1, SUB_2, T2), row(2, SUB_1, T2)]);
      expect((await assignOf(SEC_A)).status).toBe("ACTIVE");
      expect((await subjectsCoded(SUB_2.code))[0]?.status).toBe("ACTIVE");
    } finally {
      await admin.context.close();
      await student.context.close();
    }
  });

  test("the ZZ B student sees only Sub 3; one not enrolled this session is told so", async ({
    browser,
  }) => {
    const b = await openAs(browser, account(KID_B), "b");
    try {
      await showPage(b.page, PAGE);
      await expectRows(rows(b.page), [row(1, SUB_3, T1)]);
      await expect(b.page.getByRole("main")).not.toContainText(SUB_1.name);
    } finally {
      await b.context.close();
    }
    const none = await openAs(browser, account(KID_NONE), "none");
    try {
      await showPage(none.page, PAGE);
      await expect(none.page.getByText(NOT_ENROLLED)).toBeVisible();
      await expect(table(none.page)).toHaveCount(0);
    } finally {
      await none.context.close();
    }
  });

  test("admin and teacher are sent to their own dashboards", async ({
    browser,
  }) => {
    for (const [who, home] of [
      [ACCOUNTS.admin, HOME.admin.path],
      [ACCOUNTS.teacher, HOME.teacher.path],
    ] as const) {
      const { context, page } = await openAs(browser, who, `away-${who.role}`);
      try {
        await page.goto(PAGE);
        await expectPath(page, home);
      } finally {
        await context.close();
      }
    }
  });

  test("on a phone, More ▸ My subjects opens the page, marked as current", async ({
    browser,
  }) => {
    const { context, page } = await openAs(browser, account(KID_A), "phone", {
      width: 390,
      height: 844,
    });
    try {
      await showPage(page, HOME.student.path);
      await nav(page).getByRole("button", { name: "More" }).click();
      const sheet = page.getByRole("dialog", { name: "More" });
      await sheet.getByRole("link", { name: "My subjects" }).click();
      await expectPath(page, PAGE);
      await expect(sheet).toBeHidden();
      await expect(rows(page)).toHaveCount(2);
      // The table scrolls sideways on a phone; the page itself doesn't.
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(width).toBeLessThanOrEqual(390);

      await nav(page).getByRole("button", { name: "More" }).click();
      await expect(
        sheet.getByRole("link", { name: "My subjects" }),
      ).toHaveAttribute("aria-current", "page");
    } finally {
      await context.close();
    }
  });
});

// ------------------------------------------------------------------ Clean-up

async function deleteRows(
  page: Page,
  list: Locator,
  title: (row: Locator) => Promise<string | RegExp>,
): Promise<void> {
  while ((await list.count()) > 0) {
    const before = await list.count();
    const first = list.first();
    const confirmTitle = await title(first);
    await first.getByRole("button", { name: /^Delete / }).click();
    await confirmIn(page, confirmTitle);
    await expect(list).toHaveCount(before - 1);
  }
}

async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${RUN}|subjects|clean-up`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1200 },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const fixed = (title: string | RegExp) => async () => title;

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

    // The students of this session, then the one of 2025.
    const studentRows = page.locator("tbody tr").filter({ hasText: ADMISSION });
    const byName = async (r: Locator) =>
      `Delete ${((await r.getByRole("link").first().textContent()) ?? "").trim()}?`;
    const ours = `${STUDENTS}?${new URLSearchParams({ q: ADMISSION, perPage: "100" })}`;
    await showPage(page, ours);
    await deleteRows(page, studentRows, byName);
    await switchSession(page, "2025");
    await showPage(page, ours);
    await deleteRows(page, studentRows, byName);
    await switchSession(page, "2026");

    await showPage(
      page,
      `${STAFF}?${new URLSearchParams({ q: RUN, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page
        .locator("tbody tr")
        .filter({ hasText: new RegExp(`ZZS-00\\d-${RUN_UPPER}`) }),
      async (r) =>
        `Delete ${((await r.getByRole("rowheader").textContent()) ?? "").trim()}?`,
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
      (await staffCoded("ZZS-")).filter((s) => s.staffCode.endsWith(RUN_UPPER)),
    ).toEqual([]);
    expect(await subjectsCoded(CODE)).toEqual([]);
    for (const name of [
      "class",
      "section",
      "department",
      "designation",
    ] as const) {
      expect(await recordsNamed(name, prefix), name).toEqual([]);
    }
    expect(await guardiansNamed(prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
