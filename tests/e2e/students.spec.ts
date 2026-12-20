// A-31 Student List, A-32 Student Create / Edit, A-55 Student Details, T-02
// and T-18 (the teacher's read-only list and details), PRD §4.3 Students,
// run against the TEST database. Everything it makes is this run's own:
// classes, sections, a shift, a category, departments and guardians named
// "ZZ Test ST<run> …" (guardian mobiles start 000), and students whose
// Admission No starts "ZZT-<RUN>-". It never edits or deletes anything else,
// and deletes its own records through the UI at the end: the students first
// (which removes their accounts), then the guardians, category, shift,
// departments, Class Setup, classes and sections. Test files are made in a
// temp folder outside the project. The database is only read (test-db.ts).
// It runs last (playwright.config.ts): the other checklists count classes,
// sections, shifts, categories, departments and guardians.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Locator, Page } from "@playwright/test";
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
  allStorageKeys,
  classSetupOf,
  enrollmentsOf,
  fileRows,
  guardiansNamed,
  loginRowsOf,
  recordsNamed,
  sessionsOfUser,
  studentDocuments,
  studentsAdmitted,
  type StudentDbRecord,
} from "./test-db";

const LIST = "/admin/students";
const NEW = `${LIST}/new`;
const TEACHER_LIST = "/teacher/students";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SHIFTS = "/admin/academic/shifts";
const SETUPS = "/admin/academic/class-setup";
const CATEGORIES = "/admin/students/categories";
const DEPARTMENTS = "/admin/staff/departments";
const GUARDIANS = "/admin/guardians";
const PASSWORD_PAGE = "/dashboard/profile/password";

const RUN = process.env.E2E_RUN_ID ?? "";
const prefix = `ZZ Test ST${RUN}`;
const name = (suffix: string) => `${prefix} ${suffix}`;
const CLASS_1 = name("Class 1");
const CLASS_2 = name("Class 2");
const SEC_1 = name("Sec 1");
const SEC_2 = name("Sec 2");
const SHIFT = name("Shift");
const CATEGORY = name("Category");
// A and B are active; C is inactive. FULL moves to B, which then goes
// inactive; every other student is in A.
const DEPT_A = name("Dept A");
const DEPT_B = name("Dept B");
const DEPT_C = name("Dept C");
const inactive = (label: string) => `${label} (Inactive)`;
// Six digits of this run, so its mobile numbers are its own.
const RUN_DIGITS = String(
  parseInt(createHash("sha256").update(RUN).digest("hex").slice(0, 8), 16) %
    1_000_000,
).padStart(6, "0");
const phone = (n: number) => `000 ${RUN_DIGITS} ${String(n).padStart(2, "0")}`;
const GUARDIAN = { name: name("Guardian"), phone: phone(51) };
const GUARDIAN_OFF = { name: name("Guardian Off"), phone: phone(52) };
const guardianLabel = (g: { name: string; phone: string }) =>
  `${g.name} (${g.phone})`;

const ADMISSION_PREFIX = `ZZT-${RUN.toUpperCase()}`;
const admission = (n: number) =>
  `${ADMISSION_PREFIX}-${String(n).padStart(3, "0")}`;
const LAST = `T${RUN}`;

type StudentForm = {
  admissionNo: string;
  rollNo: string;
  firstName: string;
  dateOfBirth: string;
  admissionDate: string;
  sectionName: string;
  /** Dept A when left out. */
  department?: string;
};
const fullNameOf = (s: { firstName: string }) => `${s.firstName} ${LAST}`;

// Only the required fields; Default Password.
const MINIMAL: StudentForm = {
  admissionNo: admission(1),
  rollNo: "1",
  firstName: "Zzmina",
  dateOfBirth: "2016-02-03",
  admissionDate: "2026-01-05",
  sectionName: SEC_1,
};
const MINIMAL_USERNAME = MINIMAL.admissionNo.toLowerCase();
// Every field, a photo, a previous school document and three documents.
const FULL = {
  admissionNo: admission(2),
  rollNo: "2",
  firstName: "Zzfiona",
  dateOfBirth: "2016-05-06",
  admissionDate: "2026-01-10",
  sectionName: SEC_1,
  arabicName: "فيونا",
  mobile: phone(61),
  email: `zzt.${RUN}.fiona@school.test`,
  residenceAddress: "House 2, Road 3, Banani, Dhaka",
  emergencyContact: phone(62),
  placeOfBirth: "Chattogram",
  nationality: "Bangladeshi",
  cprNumber: "ZZ-CPR-1",
  spokenLanguage: "Bangla",
  idCertificate: "ZZ-ID-1",
  healthStatus: "Good",
  rankInFamily: "2",
  siblingsCount: "1",
  previousSchoolInfo: "ZZ Previous School, Class Two",
  username: `zzfiona.${RUN}`,
};
// Made by the duplicate checks: roll 1 again, in Sec 2.
const OTHER: StudentForm = {
  admissionNo: admission(3),
  rollNo: "1",
  firstName: "Zzomar",
  dateOfBirth: "2015-07-08",
  admissionDate: "2026-02-01",
  sectionName: SEC_2,
};
// FULL after the edit.
const EDITED_ROLL = "9876";
// Nine more, so Dept A has eleven students: its filter has a page 2.
const EXTRA_COUNT = 9;

// Passwords are made per run and never printed.
const FULL_PASSWORD = `Pw${randomBytes(9).toString("hex")}7`;
const MINIMAL_NEW_PASSWORD = `Pw${randomBytes(9).toString("hex")}8`;
const DEFAULT_PASSWORD = "123456";

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? "uploads-test");
const FILES = path.join(tmpdir(), `sunrise-e2e-students-${RUN}`);
const file = (fileName: string) => path.join(FILES, fileName);
const MB = 1024 * 1024;
// A 1×1 GIF: a real image, but not one BR-G5 accepts.
const GIF_BASE64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const PDF_HEADER = Buffer.from("%PDF-1.4\n%ZZ test document\n");
const ZIP_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const fileInput = (page: Page, inputName: string) =>
  page.locator(`input[type="file"][name="${inputName}"]`);
const table = (page: Page) =>
  page.getByRole("table", { name: "Student List", exact: true });
const bodyRows = (page: Page) => table(page).locator("tbody tr");
const rowOf = (page: Page, admissionNo: string) =>
  bodyRows(page).filter({ hasText: admissionNo });
const submit = (page: Page, label: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: label, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const tabs = (page: Page) =>
  page.getByRole("navigation", { name: "Student details" });
const searchList = (keyword: string, extra: Record<string, string> = {}) =>
  `${LIST}?${new URLSearchParams({ q: keyword, ...extra })}`;

async function signIn(page: Page, role: Role, to: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS[role]);
  await showPage(page, to);
}

/** A browser of its own (own IP for the sign-in limit), signed in or not. */
async function openAs(browser: Browser, role: Role | null, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|students|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  const page = await context.newPage();
  if (role) await signInViaApi(page, ACCOUNTS[role]);
  return { context, page };
}

/** Fills and sends a sign-in form; returns once the answer has come. */
async function signInWithForm(
  page: Page,
  loginPage: string,
  identifier: string,
  password: string,
): Promise<void> {
  await page.goto(loginPage);
  await field(page, "email").fill(identifier);
  await field(page, "password").fill(password);
  const answer = page.waitForResponse((r) =>
    /\/api\/auth\/sign-in\/(email|username)$/.test(r.url()),
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  await answer;
}

async function confirmIn(page: Page, title: string): Promise<Locator> {
  const dialog = page.getByRole("alertdialog", { name: title });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function confirmDelete(page: Page, title: string): Promise<void> {
  const dialog = await confirmIn(page, title);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Adds a record on a two-panel name + status page (Class, Section…). */
async function addNameStatus(
  page: Page,
  pagePath: string,
  recordName: string,
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  await showPage(page, `${pagePath}?perPage=100`);
  await field(page, "name").fill(recordName);
  await field(page, "status").selectOption({ label: status });
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name: recordName, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addGuardian(
  page: Page,
  guardian: { name: string; phone: string },
  status: "Active" | "Inactive",
): Promise<void> {
  await showPage(page, `${GUARDIANS}/new`);
  await field(page, "name").fill(guardian.name);
  await field(page, "phone").fill(guardian.phone);
  await field(page, "status").selectOption({ label: status });
  await submit(page).click();
  await expectPath(page, GUARDIANS);
  await expect(toast(page, "Guardian created successfully")).toBeVisible();
}

async function chooseGuardian(
  page: Page,
  guardian: { name: string; phone: string },
): Promise<void> {
  const box = field(page, "guardianId");
  await box.click();
  await box.fill(guardian.name);
  await page
    .getByRole("option", { name: guardianLabel(guardian), exact: true })
    .click();
  await expect(box).toHaveValue(guardianLabel(guardian));
}

/** Sets a department Active or Inactive on the Department page. */
async function setDepartmentStatus(
  page: Page,
  departmentName: string,
  status: "Active" | "Inactive",
): Promise<void> {
  await showPage(page, `${DEPARTMENTS}?perPage=100`);
  await page
    .getByRole("button", { name: `Edit ${departmentName}`, exact: true })
    .click();
  await field(page, "status").selectOption({ label: status });
  await submit(page, "Update").click();
  await expect(toast(page, "Department updated successfully")).toBeVisible();
}

/** Fills the required fields of Student Create. */
async function fillRequired(page: Page, s: StudentForm): Promise<void> {
  await field(page, "admissionNo").fill(s.admissionNo);
  await field(page, "rollNo").fill(s.rollNo);
  await field(page, "firstName").fill(s.firstName);
  await field(page, "lastName").fill(LAST);
  await field(page, "dateOfBirth").fill(s.dateOfBirth);
  await field(page, "departmentId").selectOption({
    label: s.department ?? DEPT_A,
  });
  await field(page, "classId").selectOption({ label: CLASS_1 });
  await field(page, "sectionId").selectOption({ label: s.sectionName });
  await field(page, "admissionDate").fill(s.admissionDate);
  await chooseGuardian(page, GUARDIAN);
}

async function saveNew(page: Page): Promise<void> {
  await submit(page).click();
  await expectPath(page, LIST);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

/** Adds a document row and fills it. */
async function addDocument(
  page: Page,
  index: number,
  documentName: string,
  fileName: string,
): Promise<void> {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await field(page, `documents-${index}-name`).fill(documentName);
  await fileInput(page, `documents.${index}.file`).setInputFiles(
    file(fileName),
  );
}

async function studentOf(admissionNo: string): Promise<StudentDbRecord> {
  const found = (await studentsAdmitted(admissionNo)).find(
    (s) => s.admissionNo === admissionNo,
  );
  if (!found) throw new Error(`no student ${admissionNo} in school_test`);
  return found;
}

const onDisk = (storageKey: string) =>
  existsSync(path.join(UPLOAD_DIR, storageKey));

/** UPLOAD_DIR holds exactly the files the file table lists. */
async function expectNoStrayFiles(): Promise<void> {
  const stored = existsSync(UPLOAD_DIR) ? await readdir(UPLOAD_DIR) : [];
  expect(stored.sort()).toEqual((await allStorageKeys()).sort());
}

async function loaded(img: Locator): Promise<void> {
  await expect
    .poll(() =>
      img.evaluate((el) =>
        el instanceof HTMLImageElement && el.complete ? el.naturalWidth : 0,
      ),
    )
    .toBeGreaterThan(0);
}

test.describe("Student pages", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await mkdir(FILES, { recursive: true });
    // Real images, drawn by the browser.
    const page = await browser.newPage();
    const drawn: [string, string, string][] = [
      ["photo.png", "image/png", "#c2410c"],
      ["new-photo.jpg", "image/jpeg", "#15803d"],
      ["copy.jpg", "image/jpeg", "#1d4ed8"],
    ];
    for (const [fileName, type, color] of drawn) {
      const dataUrl = await page.evaluate(
        ([mime, fill]) => {
          const canvas = document.createElement("canvas");
          canvas.width = 48;
          canvas.height = 48;
          const context = canvas.getContext("2d");
          if (context) {
            context.fillStyle = fill;
            context.fillRect(0, 0, 48, 48);
          }
          return canvas.toDataURL(mime);
        },
        [type, color] as const,
      );
      expect(dataUrl.startsWith(`data:${type};`), fileName).toBe(true);
      await writeFile(
        file(fileName),
        Buffer.from(dataUrl.split(",")[1] ?? "", "base64"),
      );
    }
    await page.close();
    const pdf = (size: number) => {
      const bytes = Buffer.alloc(Math.max(size, PDF_HEADER.length), 0x20);
      bytes.set(PDF_HEADER);
      return bytes;
    };
    await writeFile(file("birth.pdf"), pdf(2048));
    await writeFile(file("previous.pdf"), pdf(4096));
    await writeFile(file("report.pdf"), pdf(3072));
    const docx = Buffer.alloc(2048);
    docx.set(ZIP_HEADER);
    await writeFile(file("transcript.docx"), docx);
    await writeFile(file("photo.gif"), Buffer.from(GIF_BASE64, "base64"));
    await writeFile(file("notes.pdf"), "A text file, renamed to .pdf.\n");
    await writeFile(file("big.pdf"), pdf(11 * MB));
    for (const n of [1, 2, 3]) {
      await writeFile(file(`part-${n}.pdf`), pdf(8 * MB));
    }
  });

  test.afterAll(async ({ browser }) => {
    try {
      await cleanUp(browser);
    } finally {
      await rm(FILES, { recursive: true, force: true });
    }
  });

  test("makes its classes, sections, Class Setup, shift, category, departments and guardians", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, CLASSES, CLASS_1);
    await addNameStatus(page, CLASSES, CLASS_2);
    await addNameStatus(page, SECTIONS, SEC_1);
    await addNameStatus(page, SECTIONS, SEC_2);
    await addNameStatus(page, SHIFTS, SHIFT);
    await addNameStatus(page, CATEGORIES, CATEGORY);
    await addNameStatus(page, DEPARTMENTS, DEPT_A);
    await addNameStatus(page, DEPARTMENTS, DEPT_B);
    await addNameStatus(page, DEPARTMENTS, DEPT_C, "Inactive");

    // Class 1 links Sec 1 and Sec 2; Class 2 has no setup.
    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await page.getByRole("checkbox", { name: SEC_1, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_2, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    await addGuardian(page, GUARDIAN, "Active");
    await addGuardian(page, GUARDIAN_OFF, "Inactive");

    expect(await classSetupOf(CLASS_1)).toMatchObject({
      sections: [SEC_1, SEC_2],
    });
    expect(await classSetupOf(CLASS_2)).toBeNull();
    expect(
      (await recordsNamed("department", prefix)).map((d) => [d.name, d.status]),
    ).toEqual([
      [DEPT_A, "ACTIVE"],
      [DEPT_B, "ACTIVE"],
      [DEPT_C, "INACTIVE"],
    ]);
    expect(
      (await guardiansNamed(prefix)).map((g) => [g.name, g.status]),
    ).toEqual([
      [GUARDIAN.name, "ACTIVE"],
      [GUARDIAN_OFF.name, "INACTIVE"],
    ]);
  });

  test("matches the designs: the list and the form; Class 2, Dept C and the inactive guardian are not offered", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Student List" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Student List", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    for (const label of ["Export", "Bulk Update"]) {
      const button = page.getByRole("button", { name: label });
      await expect(button).toBeDisabled();
      await expect(button).toHaveAttribute("title", "Not available yet");
    }
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "",
      "SL",
      "Name",
      "Roll No",
      "Department",
      "Class (Section)",
      "Guardian",
      "Gender",
      "Mobile",
      "Status",
      "Action",
    ]);
    await expect(
      page.getByRole("checkbox", { name: "Select all students on this page" }),
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Filter by class" }),
    ).toBeEnabled();
    await expect(
      page.getByRole("combobox", { name: "Filter by section" }),
    ).toBeDisabled();
    const departmentFilter = page.getByRole("combobox", {
      name: "Filter by department",
    });
    await expect(departmentFilter).toBeEnabled();
    await expect(departmentFilter).toHaveValue("");
    // Every department by name, inactive ones marked.
    const departmentOptions = await departmentFilter
      .locator("option")
      .allTextContents();
    expect(departmentOptions[0]).toBe("Select Department");
    expect(
      departmentOptions.filter((label) => label.startsWith(prefix)),
    ).toEqual([DEPT_A, DEPT_B, inactive(DEPT_C)]);
    await expect(
      page.getByRole("searchbox", { name: "Search students" }),
    ).toHaveAttribute("placeholder", "Enter Keyword");
    await expect(
      nav(page).getByRole("button", { name: "Student Info", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Students", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    // The filters offer classes with a setup only.
    const classFilter = page
      .getByRole("combobox", { name: "Filter by class" })
      .locator("option");
    await expect(classFilter.filter({ hasText: CLASS_1 })).toHaveCount(1);
    await expect(classFilter.filter({ hasText: CLASS_2 })).toHaveCount(0);

    await page.getByRole("link", { name: "Add Student" }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Student Create" }),
    ).toBeVisible();
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Student List",
    ]);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const importButton = page.getByRole("button", { name: "Import" });
    await expect(importButton).toBeDisabled();
    await expect(importButton).toHaveAttribute("title", "Not available yet");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Basic Information",
      "Academic Information",
      "Guardian",
      "Contact Information",
      "Other Information",
      "Account Information",
      "Upload Documents",
    ]);
    // Department * is the Academic Information card's first field; only
    // the active departments are offered.
    const academic = main.getByRole("region", {
      name: "Academic Information",
    });
    await expect(academic.locator("label").first()).toHaveText("Department*");
    await expect(field(page, "departmentId")).toBeEnabled();
    await expect(field(page, "departmentId")).toHaveValue("");
    const departmentChoices = await field(page, "departmentId")
      .locator("option")
      .allTextContents();
    expect(departmentChoices[0]).toBe("Select Department");
    expect(
      departmentChoices.filter((label) => label.startsWith(prefix)),
    ).toEqual([DEPT_A, DEPT_B]);
    await expect(main.getByText("No active departments yet")).toHaveCount(0);
    await expect(main.getByText("Not available yet")).toHaveCount(0);
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await expect(field(page, "rankInFamily")).toHaveValue("1");
    await expect(field(page, "siblingsCount")).toHaveValue("0");
    await expect(field(page, "arabicName")).toHaveAttribute("dir", "auto");
    await expect(
      page.getByRole("radio", { name: "Default Password (123456)" }),
    ).toBeChecked();
    await expect(main.getByText("Residence Address").first()).toBeVisible();
    await expect(
      main.getByText("Student Spoken Language At Home").first(),
    ).toBeVisible();
    // Previous school fields show only when ticked.
    await expect(field(page, "previousSchoolInfo")).toHaveCount(0);
    await page
      .getByRole("checkbox", { name: "Attend School Previously" })
      .check();
    await expect(field(page, "previousSchoolInfo")).toBeVisible();
    await expect(main.getByText("Previous School Documents")).toBeVisible();

    // Classes with a setup only; active guardians only.
    const classOptions = await field(page, "classId")
      .locator("option")
      .allTextContents();
    expect(classOptions).toContain(CLASS_1);
    expect(classOptions).not.toContain(CLASS_2);
    const box = field(page, "guardianId");
    await box.click();
    await box.fill(prefix);
    await expect(
      page.getByRole("option", { name: guardianLabel(GUARDIAN), exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: guardianLabel(GUARDIAN_OFF) }),
    ).toHaveCount(0);
    await box.press("Escape");

    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
  });

  test("section: disabled until a class is chosen, then only that class's sections", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    const section = field(page, "sectionId");
    await expect(section).toBeDisabled();
    await field(page, "classId").selectOption({ label: CLASS_1 });
    await expect(section).toBeEnabled();
    await expect(section.locator("option")).toHaveText([
      "Select Section",
      SEC_1,
      SEC_2,
    ]);
    await section.selectOption({ label: SEC_2 });
    await field(page, "classId").selectOption({ label: "Select Class" });
    await expect(section).toBeDisabled();
    await expect(section).toHaveValue("");
  });

  test("checks each field: messages under the fields, nothing saved", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await submit(page).click();
    const required: [string, string][] = [
      ["admissionNo", "Admission No is required"],
      ["rollNo", "Roll No is required"],
      ["firstName", "First Name is required"],
      ["lastName", "Last Name is required"],
      ["dateOfBirth", "Date Of Birth is required"],
      ["departmentId", "Department is required"],
      ["classId", "Class is required"],
      ["sectionId", "Section is required"],
      ["admissionDate", "Admission Date is required"],
      ["guardianId", "Guardian is required"],
    ];
    for (const [id, message] of required) {
      await expect(fieldError(page, id), id).toHaveText(message);
    }
    await expect(field(page, "admissionNo")).toBeFocused();

    await field(page, "admissionNo").fill("ZZ T#1");
    await field(page, "rollNo").fill("0");
    await field(page, "firstName").fill("x".repeat(51));
    await field(page, "dateOfBirth").fill("2016-01-01");
    await field(page, "admissionDate").fill("2015-12-31");
    await field(page, "mobile").fill("12");
    await field(page, "email").fill("not-an-email");
    await field(page, "rankInFamily").fill("0");
    await field(page, "siblingsCount").fill("21");
    await field(page, "username").fill("ab");
    await page.getByRole("radio", { name: "Custom Password" }).check();
    await field(page, "password").fill("Abcdef12");
    await field(page, "confirmPassword").fill("Abcdef13");
    await addDocument(page, 0, "", "birth.pdf");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await field(page, "documents-1-name").fill("ZZ No File");
    await submit(page).click();
    const invalid: [string, string][] = [
      ["admissionNo", "Admission No may only have letters, digits and hyphens"],
      ["rollNo", "Roll No must be a whole number from 1 to 9999"],
      ["firstName", "First Name must be 50 characters or less"],
      ["admissionDate", "Admission Date can't be before the Date Of Birth"],
      ["mobile", "Enter a valid mobile number"],
      ["email", "Enter a valid email address"],
      ["rankInFamily", "Rank In Family must be a whole number from 1 to 20"],
      [
        "siblingsCount",
        "Number Of Brothers/sisters must be a whole number from 0 to 20",
      ],
      [
        "username",
        "Username must be 3–30 characters: letters, digits, dots, hyphens or underscores",
      ],
      ["confirmPassword", "Passwords do not match"],
      ["documents-0-name", "Name is required"],
      ["documents-1-file", "Choose a file"],
    ];
    for (const [id, message] of invalid) {
      await expect(fieldError(page, id), id).toHaveText(message);
    }

    // Dates in the future.
    await field(page, "dateOfBirth").fill("2099-01-01");
    await field(page, "admissionDate").fill("2099-01-02");
    await submit(page).click();
    await expect(fieldError(page, "dateOfBirth")).toHaveText(
      "Date Of Birth must be in the past",
    );
    await expect(fieldError(page, "admissionDate")).toHaveText(
      "Admission Date can't be in the future",
    );
    await expectPath(page, NEW);
    expect(await studentsAdmitted(ADMISSION_PREFIX)).toEqual([]);
  });

  test("adds a student with only the required fields: username from the Admission No, a forced password change", async ({
    page,
    browser,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, MINIMAL);
    await saveNew(page);
    await showPage(page, searchList(MINIMAL.admissionNo));
    const row = rowOf(page, MINIMAL.admissionNo);
    await expect(row).toHaveCount(1);
    // The Name column is the row header; the other columns are cells.
    await expect(row.getByRole("rowheader")).toHaveText(
      `${fullNameOf(MINIMAL)}${MINIMAL.admissionNo}`,
    );
    await expect(row.getByRole("cell")).toHaveText([
      "",
      "1",
      "1",
      DEPT_A,
      `${CLASS_1}${SEC_1}`,
      GUARDIAN.name,
      "N/A",
      "N/A",
      "Active",
      "",
    ]);

    const saved = await studentOf(MINIMAL.admissionNo);
    expect(saved).toMatchObject({
      username: MINIMAL_USERNAME,
      loginEmail: `${MINIMAL_USERNAME}@students.invalid`,
      userName: fullNameOf(MINIMAL),
      role: "student",
      status: "ACTIVE",
      mustChangePassword: 1,
      email: null,
      imageFileId: null,
      departmentName: DEPT_A,
    });
    expect(await loginRowsOf(saved.userId)).toEqual({
      users: 1,
      accounts: 1,
      sessions: 0,
    });
    expect(await enrollmentsOf(saved.id)).toEqual([
      {
        session: "2026",
        className: CLASS_1,
        sectionName: SEC_1,
        shiftName: null,
        rollNo: 1,
      },
    ]);

    // First sign-in with the username and 123456: Update Password first.
    const student = await openAs(browser, null, "minimal-first");
    // Page loads of Update Password, prefetches aside. A redirect kept in a
    // layout once made the browser load it again and again.
    let passwordLoads = 0;
    student.page.on("request", (request) => {
      const isPage = new URL(request.url()).pathname === PASSWORD_PAGE;
      if (isPage && !request.headers()["next-router-prefetch"])
        passwordLoads += 1;
    });
    try {
      await signInWithForm(
        student.page,
        LOGIN_PAGE.student,
        MINIMAL_USERNAME,
        DEFAULT_PASSWORD,
      );
      await expectPath(student.page, PASSWORD_PAGE);
      await expect(
        student.page.getByText("Please set a new password to continue."),
      ).toBeVisible();
      await student.page.goto(HOME.student.path);
      await expectPath(student.page, PASSWORD_PAGE);
      // Once after signing in, once after opening the dashboard.
      expect(passwordLoads).toBe(2);
      await field(student.page, "currentPassword").fill(DEFAULT_PASSWORD);
      await field(student.page, "newPassword").fill(MINIMAL_NEW_PASSWORD);
      await field(student.page, "confirmPassword").fill(MINIMAL_NEW_PASSWORD);
      await student.page.getByRole("button", { name: "Update" }).click();
      await expectPath(student.page, HOME.student.path);
      await expect(
        student.page.getByText(HOME.student.marker).first(),
      ).toBeVisible();
    } finally {
      await student.context.close();
    }
    expect((await studentOf(MINIMAL.admissionNo)).mustChangePassword).toBe(0);

    // The new password works, and the student is not sent back.
    const again = await openAs(browser, null, "minimal-again");
    try {
      await signInWithForm(
        again.page,
        LOGIN_PAGE.student,
        MINIMAL_USERNAME,
        MINIMAL_NEW_PASSWORD,
      );
      await expectPath(again.page, HOME.student.path);
    } finally {
      await again.context.close();
    }
  });

  test("adds a student with every field, a photo and documents; signs in by email and by username", async ({
    page,
    browser,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, FULL);
    await field(page, "arabicName").fill(FULL.arabicName);
    await field(page, "gender").selectOption({ label: "Female" });
    await field(page, "religion").selectOption({ label: "Islam" });
    await field(page, "bloodGroup").selectOption({ label: "A+" });
    await field(page, "studentCategoryId").selectOption({ label: CATEGORY });
    await fileInput(page, "image").setInputFiles(file("photo.png"));
    await field(page, "shiftId").selectOption({ label: SHIFT });
    await page
      .getByRole("checkbox", { name: "Attend School Previously" })
      .check();
    await field(page, "previousSchoolInfo").fill(FULL.previousSchoolInfo);
    await fileInput(page, "previousSchoolFile").setInputFiles(
      file("previous.pdf"),
    );
    for (const id of [
      "mobile",
      "email",
      "residenceAddress",
      "emergencyContact",
      "placeOfBirth",
      "nationality",
      "cprNumber",
      "spokenLanguage",
      "idCertificate",
      "healthStatus",
      "rankInFamily",
      "siblingsCount",
      "username",
    ] as const) {
      await field(page, id).fill(FULL[id]);
    }
    await page.getByRole("radio", { name: "Custom Password" }).check();
    await field(page, "password").fill(FULL_PASSWORD);
    await field(page, "confirmPassword").fill(FULL_PASSWORD);
    await addDocument(page, 0, "Birth Certificate", "birth.pdf");
    await addDocument(page, 1, "Transcript", "transcript.docx");
    await addDocument(page, 2, "Photo Copy", "copy.jpg");
    // The photo's preview shows before saving.
    await loaded(page.getByRole("img", { name: "Image: the image chosen" }));
    await saveNew(page);

    await showPage(page, searchList(FULL.admissionNo));
    const row = rowOf(page, FULL.admissionNo);
    await expect(row.getByRole("cell").nth(7)).toHaveText(FULL.mobile);
    await expect(row.getByRole("cell").nth(6)).toHaveText("Female");
    // The photo is decorative (alt=""): the name is next to it.
    await loaded(row.locator("img"));

    const saved = await studentOf(FULL.admissionNo);
    expect(saved).toMatchObject({
      username: FULL.username,
      loginEmail: FULL.email,
      email: FULL.email,
      mobile: FULL.mobile,
      mustChangePassword: 0,
      attendedPreviously: 1,
      previousSchoolInfo: FULL.previousSchoolInfo,
      departmentName: DEPT_A,
    });
    expect(saved.imageFileId).not.toBeNull();
    expect(saved.previousSchoolFileId).not.toBeNull();
    const documents = await studentDocuments(saved.id);
    expect(documents.map((d) => d.name)).toEqual([
      "Birth Certificate",
      "Transcript",
      "Photo Copy",
    ]);
    const files = await fileRows([
      saved.imageFileId ?? 0,
      saved.previousSchoolFileId ?? 0,
      ...documents.map((d) => d.fileId),
    ]);
    expect(files.map((f) => [f.originalName, f.mimeType])).toEqual([
      ["photo.png", "image/png"],
      ["previous.pdf", "application/pdf"],
      ["birth.pdf", "application/pdf"],
      [
        "transcript.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
      ["copy.jpg", "image/jpeg"],
    ]);
    for (const f of files)
      expect(onDisk(f.storageKey), f.originalName).toBe(true);
    expect(await enrollmentsOf(saved.id)).toEqual([
      {
        session: "2026",
        className: CLASS_1,
        sectionName: SEC_1,
        shiftName: SHIFT,
        rollNo: 2,
      },
    ]);

    // Signs in by email and by username, not sent to Update Password.
    for (const [tag, identifier] of [
      ["full-email", FULL.email],
      ["full-username", FULL.username.toUpperCase()],
    ] as const) {
      const student = await openAs(browser, null, tag);
      try {
        await signInWithForm(
          student.page,
          LOGIN_PAGE.student,
          identifier,
          FULL_PASSWORD,
        );
        await expectPath(student.page, HOME.student.path);
        await expect(
          student.page.getByText(HOME.student.marker).first(),
        ).toBeVisible();
      } finally {
        await student.context.close();
      }
    }
  });

  test("refuses a used Admission No, a roll used in the section, a used email or username", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, {
      ...OTHER,
      // The same Admission No in another case, and roll 1 in Sec 1 again.
      admissionNo: MINIMAL.admissionNo.toLowerCase(),
      sectionName: SEC_1,
    });
    await field(page, "email").fill(FULL.email.toUpperCase());
    await field(page, "username").fill(FULL.username);
    await submit(page).click();
    await expect(fieldError(page, "admissionNo")).toHaveText(
      "A student with this Admission No already exists",
    );
    await expect(fieldError(page, "rollNo")).toHaveText(
      `Roll No 1 is already used in ${CLASS_1} (${SEC_1})`,
    );
    await expect(fieldError(page, "email")).toHaveText(
      "This email is already used by another account",
    );
    await expect(fieldError(page, "username")).toHaveText(
      "This username is already taken",
    );
    // A staff account's email is taken too.
    await field(page, "email").fill(ACCOUNTS.teacher.email);
    await submit(page).click();
    await expect(fieldError(page, "email")).toHaveText(
      "This email is already used by another account",
    );
    expect(await studentsAdmitted(OTHER.admissionNo)).toEqual([]);

    // Fixed: its own Admission No, Sec 2 (roll 1 is free there), no email,
    // and the username taken from the Admission No.
    await field(page, "admissionNo").fill(OTHER.admissionNo);
    await field(page, "sectionId").selectOption({ label: SEC_2 });
    await field(page, "email").fill("");
    await field(page, "username").fill("");
    await saveNew(page);
    const saved = await studentOf(OTHER.admissionNo);
    expect(saved.username).toBe(OTHER.admissionNo.toLowerCase());
    expect((await enrollmentsOf(saved.id))[0]).toMatchObject({
      sectionName: SEC_2,
      rollNo: 1,
    });
  });

  test("refuses a GIF, a renamed text file, an 11 MB document, six documents and over 20 MB: nothing saved, no file left", async ({
    page,
  }) => {
    const before = existsSync(UPLOAD_DIR) ? await readdir(UPLOAD_DIR) : [];
    const attempt = { ...OTHER, admissionNo: admission(99), rollNo: "99" };
    await signIn(page, "admin", NEW);
    await fillRequired(page, attempt);

    await fileInput(page, "image").setInputFiles(file("photo.gif"));
    await expect(fieldError(page, "image")).toHaveText(
      "Image must be a JPG, PNG or WEBP file",
    );
    await page.getByRole("button", { name: "Remove Image" }).click();
    await expect(fieldError(page, "image")).toHaveCount(0);

    await addDocument(page, 0, "ZZ Notes", "notes.pdf");
    await expect(fieldError(page, "documents-0-file")).toHaveText(
      "Document must be a PDF, DOC, DOCX, JPG or PNG file",
    );
    await fileInput(page, "documents.0.file").setInputFiles(file("big.pdf"));
    await expect(fieldError(page, "documents-0-file")).toHaveText(
      "Document must be 10 MB or smaller",
    );
    await submit(page).click();
    await expectPath(page, NEW);

    // Six documents in one save.
    await fileInput(page, "documents.0.file").setInputFiles(file("birth.pdf"));
    for (let index = 1; index < 6; index += 1) {
      await addDocument(page, index, `ZZ Doc ${index}`, "birth.pdf");
    }
    await submit(page).click();
    await expect(page.locator("#documents-error")).toHaveText(
      "You can add at most 5 documents in one save. Save, then add more documents by editing the student.",
    );
    for (let index = 5; index >= 3; index -= 1) {
      await page
        .getByRole("button", { name: `Remove document row ${index + 1}` })
        .click();
    }

    // Three 8 MB documents: each is allowed, together they are over 20 MB.
    for (const index of [0, 1, 2]) {
      await fileInput(page, `documents.${index}.file`).setInputFiles(
        file(`part-${index + 1}.pdf`),
      );
    }
    await submit(page).click();
    await expect(page.locator("#documents-error")).toHaveText(
      "Files in one save can total 20 MB at most. Save, then add more documents by editing the student.",
    );
    await expectPath(page, NEW);

    expect(await studentsAdmitted(attempt.admissionNo)).toEqual([]);
    const after = existsSync(UPLOAD_DIR) ? await readdir(UPLOAD_DIR) : [];
    expect(after.sort()).toEqual(before.sort());
    await expectNoStrayFiles();
  });

  test("picking a guardian shows the students already linked as siblings", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await chooseGuardian(page, GUARDIAN);
    const siblings = page.getByRole("region", { name: "Siblings" });
    await expect(siblings).toContainText(
      "Students already linked to this guardian",
    );
    await expect(siblings.getByText("3", { exact: true })).toBeVisible();
    // Oldest admission first.
    await expect(siblings.getByRole("heading", { level: 4 })).toHaveText([
      fullNameOf(MINIMAL),
      fullNameOf(FULL),
      fullNameOf(OTHER),
    ]);
  });

  test("edit: filled in; department, section and roll change; a new photo replaces the old file; documents removed and added", async ({
    page,
  }) => {
    const before = await studentOf(FULL.admissionNo);
    const oldPhoto = (await fileRows([before.imageFileId ?? 0]))[0];
    const oldDocuments = await studentDocuments(before.id);
    const transcript = oldDocuments.find((d) => d.name === "Transcript");
    const transcriptFile = (await fileRows([transcript?.fileId ?? 0]))[0];
    expect(oldPhoto && transcriptFile).toBeTruthy();

    await signIn(page, "admin", searchList(FULL.admissionNo));
    await rowOf(page, FULL.admissionNo)
      .getByRole("link", {
        name: `Edit ${fullNameOf(FULL)} (${FULL.admissionNo})`,
      })
      .click();
    await expectPath(page, `${LIST}/${before.id}/edit`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Student Edit" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByText("Edit", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(field(page, "admissionNo")).toHaveValue(FULL.admissionNo);
    await expect(field(page, "firstName")).toHaveValue(FULL.firstName);
    await expect(field(page, "dateOfBirth")).toHaveValue(FULL.dateOfBirth);
    await expect(
      field(page, "departmentId").locator("option:checked"),
    ).toHaveText(DEPT_A);
    await expect(field(page, "classId")).toHaveValue(/\d+/);
    await expect(field(page, "sectionId").locator("option:checked")).toHaveText(
      SEC_1,
    );
    await expect(field(page, "guardianId")).toHaveValue(
      guardianLabel(GUARDIAN),
    );
    await expect(field(page, "email")).toHaveValue(FULL.email);
    await expect(field(page, "username")).toHaveValue(FULL.username);
    await expect(field(page, "username")).toBeDisabled();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Import" })).toHaveCount(0);
    const saved = page.getByRole("list", { name: "Saved documents" });
    await expect(saved.getByRole("listitem")).toHaveCount(3);

    await field(page, "departmentId").selectOption({ label: DEPT_B });
    await field(page, "sectionId").selectOption({ label: SEC_2 });
    await field(page, "rollNo").fill(EDITED_ROLL);
    await fileInput(page, "image").setInputFiles(file("new-photo.jpg"));
    await page
      .getByRole("button", { name: "Remove document Transcript" })
      .click();
    await expect(saved.getByRole("listitem")).toHaveCount(2);
    await addDocument(page, 0, "Report Card", "report.pdf");
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Student updated successfully")).toBeVisible();

    const after = await studentOf(FULL.admissionNo);
    expect(after.imageFileId).not.toBe(before.imageFileId);
    expect(after.departmentName).toBe(DEPT_B);
    expect(await enrollmentsOf(after.id)).toEqual([
      {
        session: "2026",
        className: CLASS_1,
        sectionName: SEC_2,
        shiftName: SHIFT,
        rollNo: Number(EDITED_ROLL),
      },
    ]);
    expect((await studentDocuments(after.id)).map((d) => d.name)).toEqual([
      "Birth Certificate",
      "Photo Copy",
      "Report Card",
    ]);
    // The replaced photo and the removed document are gone, row and file.
    expect(
      await fileRows([oldPhoto?.id ?? 0, transcriptFile?.id ?? 0]),
    ).toEqual([]);
    expect(onDisk(oldPhoto?.storageKey ?? "")).toBe(false);
    expect(onDisk(transcriptFile?.storageKey ?? "")).toBe(false);
    await expectNoStrayFiles();

    // A refresh shows the change.
    await showPage(page, searchList(FULL.admissionNo));
    await expect(
      rowOf(page, FULL.admissionNo).getByRole("cell").nth(2),
    ).toHaveText(EDITED_ROLL);
    await expect(
      rowOf(page, FULL.admissionNo).getByRole("cell").nth(3),
    ).toHaveText(DEPT_B);
  });

  test("department: kept on reopen; once inactive it stays the student's, marked (Inactive), and saves; new students aren't offered it", async ({
    page,
  }) => {
    const saved = await studentOf(FULL.admissionNo);
    const edit = `${LIST}/${saved.id}/edit`;
    await signIn(page, "admin", edit);
    await expect(
      field(page, "departmentId").locator("option:checked"),
    ).toHaveText(DEPT_B);

    await setDepartmentStatus(page, DEPT_B, "Inactive");
    expect(
      (await recordsNamed("department", DEPT_B)).map((d) => d.status),
    ).toEqual(["INACTIVE"]);

    // Student Create offers the active departments only.
    await showPage(page, NEW);
    const offered = await field(page, "departmentId")
      .locator("option")
      .allTextContents();
    expect(offered.filter((label) => label.startsWith(prefix))).toEqual([
      DEPT_A,
    ]);

    // The student's own stays offered and chosen, and saves as it is.
    await showPage(page, edit);
    const department = field(page, "departmentId");
    await expect(department.locator("option:checked")).toHaveText(
      inactive(DEPT_B),
    );
    expect(
      (await department.locator("option").allTextContents()).filter((label) =>
        label.startsWith(prefix),
      ),
    ).toEqual([DEPT_A, inactive(DEPT_B)]);
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Student updated successfully")).toBeVisible();
    expect((await studentOf(FULL.admissionNo)).departmentName).toBe(DEPT_B);
    await showPage(page, searchList(FULL.admissionNo));
    await expect(
      rowOf(page, FULL.admissionNo).getByRole("cell").nth(3),
    ).toHaveText(DEPT_B);
  });

  test("Inactive ends the student's session and refuses sign-in; Active lets them in again", async ({
    page,
    browser,
  }) => {
    const student = await openAs(browser, null, "full-inactive");
    try {
      await signInWithForm(
        student.page,
        LOGIN_PAGE.student,
        FULL.email,
        FULL_PASSWORD,
      );
      await expectPath(student.page, HOME.student.path);
      expect(await sessionsOfUser(FULL.email)).toBeGreaterThan(0);

      const saved = await studentOf(FULL.admissionNo);
      await signIn(page, "admin", `${LIST}/${saved.id}/edit`);
      await field(page, "status").selectOption({ label: "Inactive" });
      await submit(page, "Update").click();
      await expect(toast(page, "Student updated successfully")).toBeVisible();
      expect((await studentOf(FULL.admissionNo)).status).toBe("INACTIVE");
      expect(await sessionsOfUser(FULL.email)).toBe(0);

      // The open page is signed out on its next request.
      await student.page.reload();
      await expectPath(
        student.page,
        `${LOGIN_PAGE.student}?callbackUrl=${encodeURIComponent(HOME.student.path)}`,
      );
      await signInWithForm(
        student.page,
        LOGIN_PAGE.student,
        FULL.email,
        FULL_PASSWORD,
      );
      await expect(
        student.page.getByText(
          "Your account is inactive. Please contact the school office.",
        ),
      ).toBeVisible();
      expect(await sessionsOfUser(FULL.email)).toBe(0);

      await showPage(page, `${LIST}/${saved.id}/edit`);
      await field(page, "status").selectOption({ label: "Active" });
      await submit(page, "Update").click();
      await expect(toast(page, "Student updated successfully")).toBeVisible();
      await showPage(page, searchList(FULL.admissionNo));
      await expect(
        rowOf(page, FULL.admissionNo).getByRole("cell").nth(8),
      ).toHaveText("Active");
    } finally {
      await student.context.close();
    }
    const again = await openAs(browser, null, "full-active-again");
    try {
      await signInWithForm(
        again.page,
        LOGIN_PAGE.student,
        FULL.username,
        FULL_PASSWORD,
      );
      await expectPath(again.page, HOME.student.path);
    } finally {
      await again.context.close();
    }
  });

  test("list: class, section and department filters, the keyword, and SL running on to page 2", async ({
    page,
  }) => {
    // Nine more students in Sec 1 and Dept A, so this run has twelve.
    await signIn(page, "admin", NEW);
    for (let n = 1; n <= EXTRA_COUNT; n += 1) {
      await showPage(page, NEW);
      await fillRequired(page, {
        admissionNo: admission(3 + n),
        rollNo: String(10 + n),
        firstName: `Zzextra${n}`,
        dateOfBirth: "2016-01-01",
        admissionDate: "2026-01-01",
        sectionName: SEC_1,
      });
      await saveNew(page);
    }

    await showPage(page, searchList(ADMISSION_PREFIX));
    await expect(bodyRows(page)).toHaveCount(10);
    // Newest first.
    await expect(bodyRows(page).first()).toContainText(
      admission(3 + EXTRA_COUNT),
    );
    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("link", { name: "Page 2" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("q"))
      .toBe(ADMISSION_PREFIX);
    await expect(bodyRows(page)).toHaveCount(2);
    await expect(bodyRows(page).first().getByRole("cell").nth(1)).toHaveText(
      "11",
    );
    await expect(bodyRows(page).first()).toContainText(FULL.admissionNo);
    await expect(bodyRows(page).last()).toContainText(MINIMAL.admissionNo);

    // Class, then section: only Sec 2's two students.
    await showPage(page, searchList(ADMISSION_PREFIX));
    await page
      .getByRole("combobox", { name: "Filter by class" })
      .selectOption({ label: CLASS_1 });
    await expect
      .poll(() => new URL(page.url()).searchParams.has("class"))
      .toBe(true);
    const sectionFilter = page.getByRole("combobox", {
      name: "Filter by section",
    });
    await expect(sectionFilter).toBeEnabled();
    await sectionFilter.selectOption({ label: SEC_2 });
    await expect(bodyRows(page)).toHaveCount(2);
    await expect(bodyRows(page).getByRole("rowheader")).toContainText([
      fullNameOf(OTHER),
      fullNameOf(FULL),
    ]);
    // Kept on refresh.
    await showPage(page);
    await expect(sectionFilter).toHaveValue(/\d+/);
    await expect(bodyRows(page)).toHaveCount(2);

    // Department with them: Sec 2 has OTHER in Dept A and FULL in Dept B.
    const departmentFilter = page.getByRole("combobox", {
      name: "Filter by department",
    });
    await departmentFilter.selectOption({ label: DEPT_A });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(OTHER.admissionNo);
    await departmentFilter.selectOption({ label: inactive(DEPT_B) });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.admissionNo);
    await expect(bodyRows(page).first().getByRole("cell").nth(3)).toHaveText(
      DEPT_B,
    );
    const filtered = new URL(page.url()).searchParams;
    expect(filtered.get("class")).toMatch(/^\d+$/);
    expect(filtered.get("section")).toMatch(/^\d+$/);
    expect(filtered.get("department")).toMatch(/^\d+$/);
    expect(filtered.get("q")).toBe(ADMISSION_PREFIX);

    // Department alone: Dept A's eleven, over two pages; page 2 and a
    // refresh keep the filter, and a new choice starts at page 1.
    await showPage(page, searchList(ADMISSION_PREFIX));
    await departmentFilter.selectOption({ label: DEPT_A });
    await expect
      .poll(() => new URL(page.url()).searchParams.has("department"))
      .toBe(true);
    const deptA = new URL(page.url()).searchParams.get("department") ?? "";
    await expect(bodyRows(page)).toHaveCount(10);
    await pagination.getByRole("link", { name: "Page 2" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("page"))
      .toBe("2");
    expect(new URL(page.url()).searchParams.get("department")).toBe(deptA);
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(MINIMAL.admissionNo);
    await showPage(page);
    await expect(departmentFilter).toHaveValue(deptA);
    await expect(bodyRows(page)).toHaveCount(1);
    await departmentFilter.selectOption({ label: inactive(DEPT_B) });
    await expect
      .poll(() => new URL(page.url()).searchParams.has("page"))
      .toBe(false);
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.admissionNo);

    // With the keyword: FULL is not in Dept A.
    await showPage(
      page,
      `${LIST}?${new URLSearchParams({ q: FULL.firstName, department: deptA })}`,
    );
    await expect(page.getByText("No Data Available")).toBeVisible();
    await expect(departmentFilter).toHaveValue(deptA);

    // An id that isn't a department is ignored: all twelve, placeholder shown.
    for (const department of ["abc", "999999999"]) {
      await showPage(page, searchList(ADMISSION_PREFIX, { department }));
      await expect(departmentFilter, department).toHaveValue("");
      await expect(bodyRows(page), department).toHaveCount(10);
      await expect(
        page
          .getByRole("navigation", { name: "Pagination" })
          .getByRole("link", { name: "Page 2" }),
        department,
      ).toBeVisible();
    }

    // The keyword: first name, "First Last", Admission No, roll, mobile.
    const keywords: [string, string][] = [
      [FULL.firstName, FULL.admissionNo],
      [fullNameOf(FULL), FULL.admissionNo],
      [MINIMAL.admissionNo, MINIMAL.admissionNo],
      [EDITED_ROLL, FULL.admissionNo],
      [FULL.mobile, FULL.admissionNo],
      [FULL.firstName.toUpperCase(), FULL.admissionNo],
    ];
    for (const [keyword, expected] of keywords) {
      await showPage(page, searchList(keyword));
      await expect(bodyRows(page), keyword).toHaveCount(1);
      await expect(bodyRows(page).first(), keyword).toContainText(expected);
    }
    await showPage(page, searchList(`${ADMISSION_PREFIX} nobody-zz`));
    await expect(page.getByText("No Data Available")).toBeVisible();

    // A name opens the details.
    await showPage(page, searchList(FULL.admissionNo));
    await rowOf(page, FULL.admissionNo)
      .getByRole("link", { name: fullNameOf(FULL), exact: true })
      .click();
    const saved = await studentOf(FULL.admissionNo);
    await expectPath(page, `${LIST}/${saved.id}`);
  });

  test("details: the header, cards and every tab, by click and by URL", async ({
    page,
  }) => {
    const saved = await studentOf(FULL.admissionNo);
    const details = `${LIST}/${saved.id}`;
    const fullName = fullNameOf(FULL);
    await signIn(page, "admin", details);
    await expect(
      page.getByRole("heading", { level: 1, name: `${fullName} Details View` }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Student List",
    ]);
    await expect(
      breadcrumb.getByRole("link", { name: "Student List" }),
    ).toHaveAttribute("href", LIST);
    await expect(
      breadcrumb.getByText(fullName, { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const main = page.getByRole("main");
    await expect(main).toContainText(`Class Section${CLASS_1} - (${SEC_2})`);
    // No attendance yet: no percentage, and no approved leave.
    await expect(main).toContainText("Attendance—0 Leaves");
    await expect(main).toContainText("Admission Date10 Jan 2026");
    // No fees assigned: nothing due (Fees part 3).
    await expect(main).toContainText("Due Fees$0.00Outstanding balance");
    await expect(main).toContainText(`Admission No: ${FULL.admissionNo}`);
    await expect(main).toContainText(`Roll: ${EDITED_ROLL}`);
    await loaded(main.locator("img").first());
    await expect(main.getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      `${details}/edit`,
    );
    await expect(main.getByRole("button", { name: "Delete" })).toBeVisible();
    await expect(tabs(page).getByRole("link")).toHaveText([
      "Profile",
      "Guardian",
      "Fees",
      "Result",
      "Exam",
      "Attendance",
      "Leave",
    ]);

    // Profile, open by default.
    await expect(
      tabs(page).getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("aria-current", "page");
    const personal = main.getByRole("region", { name: "Personal Details" });
    await expect(personal).toContainText(
      [
        `Personal Details${fullName}`,
        `Name${fullName}`,
        `Admission Number${FULL.admissionNo}`,
        "Date Of Birth06 May 2016",
        "GenderFemale",
        `Department${DEPT_B}`,
      ].join(""),
    );
    const contact = main.getByRole("region", { name: "Contact Details" });
    await expect(contact).toContainText(
      [
        `Contact Details${FULL.mobile}`,
        `Mobile${FULL.mobile}`,
        `Email${FULL.email}`,
        `Nationality${FULL.nationality}`,
        `Place Of Birth${FULL.placeOfBirth}`,
        `Address${FULL.residenceAddress}`,
      ].join(""),
    );

    // Each tab by click: its URL, its own content, only it current.
    const checks: [string, string, (panel: Locator) => Promise<void>][] = [
      [
        "Guardian",
        "guardian",
        async (panel) => {
          await expect(panel.getByRole("heading", { level: 3 })).toHaveText([
            "Father Details",
            "Mother Details",
            "Guardian Details",
          ]);
          await expect(
            panel.getByRole("region", { name: "Guardian Details" }),
          ).toContainText(
            `Name${GUARDIAN.name}Phone${GUARDIAN.phone}EmailN/ARelationN/AProfessionN/A`,
          );
          await expect(
            panel.getByRole("region", { name: "Father Details" }),
          ).toContainText("NameN/APhoneN/AProfessionN/ANationalityN/A");
        },
      ],
      [
        "Fees",
        "fees",
        async (panel) => {
          await expect(panel).toContainText(
            "Total Fees$0.00Total Paid$0.00Total Due$0.00Total Discount$0.00Total Fine$0.00",
          );
          await expect(panel.getByText("No Data Available")).toBeVisible();
          await expect(
            panel
              .getByRole("table", { name: "Fees" })
              .getByRole("columnheader"),
          ).toHaveText([
            "SL",
            "Group",
            "Type",
            "Due Date",
            "Amount ($)",
            "Discount ($)",
            "Tax ($)",
            "Payable ($)",
            "Status",
            "Fine Type",
            "Percentage",
            "Fine ($)",
          ]);
        },
      ],
      [
        "Result",
        "result",
        async (panel) => {
          await expect(
            panel
              .getByRole("table", { name: "Results" })
              .getByRole("columnheader"),
          ).toHaveText([
            "Subject Code",
            "Subject Name",
            "Type",
            "Mark",
            "Grade",
          ]);
        },
      ],
      [
        "Exam",
        "exam",
        async (panel) => {
          await expect(
            panel
              .getByRole("table", { name: "Exams" })
              .getByRole("columnheader"),
          ).toHaveText([
            "Exam Title",
            "Class (Section)",
            "Subjects",
            "Total Mark",
            "Mark Distribution",
          ]);
        },
      ],
      [
        "Attendance",
        "attendance",
        async (panel) => {
          // The student has no attendance yet (the attendance spec checks
          // the figures of a student who has).
          await expect(panel).toContainText(
            "Total0Attended0Absent0Late0Half0Leave0",
          );
          await expect(
            panel
              .getByRole("table", { name: "Attendance" })
              .getByRole("columnheader"),
          ).toHaveText(["Date", "Attendance", "Note"]);
        },
      ],
      [
        "Leave",
        "leave",
        async (panel) => {
          await expect(panel).toContainText(
            "Total Request0Approved0Pending0Rejected0",
          );
          await expect(
            panel
              .getByRole("table", { name: "Leave requests" })
              .getByRole("columnheader"),
          ).toHaveText([
            "Date",
            "Type",
            "Days",
            "Status",
            "Request By",
            "Approved By",
          ]);
        },
      ],
    ];
    for (const [label, key, check] of checks) {
      await tabs(page).getByRole("link", { name: label }).click();
      await expectPath(page, `${details}?tab=${key}`);
      await expect(
        tabs(page).getByRole("link", { name: label }),
      ).toHaveAttribute("aria-current", "page");
      await expect(tabs(page).locator("[aria-current=page]")).toHaveCount(1);
      await check(main);
      if (key !== "guardian") {
        await expect(main.getByText("No Data Available")).toBeVisible();
        await expect(
          main.getByText("Please Add New Entity Regarding This Table"),
        ).toBeVisible();
      }
    }

    // By URL, and an unknown tab opens Profile.
    for (const [, key, check] of checks) {
      await showPage(page, `${details}?tab=${key}`);
      await check(main);
    }
    await showPage(page, `${details}?tab=siblings`);
    await expect(
      tabs(page).getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("aria-current", "page");
    await tabs(page).getByRole("link", { name: "Leave" }).click();
    await tabs(page).getByRole("link", { name: "Profile" }).click();
    await expectPath(page, details);
    await expect(personal).toBeVisible();

    await main.getByRole("link", { name: "Edit" }).click();
    await expectPath(page, `${details}/edit`);
  });

  test("unknown and invalid ids show the 404 page", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    for (const target of [
      `${LIST}/999999999`,
      `${LIST}/abc`,
      `${LIST}/0`,
      `${LIST}/999999999/edit`,
      `${LIST}/1.5/edit`,
    ]) {
      await page.goto(target);
      await expect(
        page.getByText("This page could not be found."),
        target,
      ).toBeVisible();
      await expect(field(page, "admissionNo")).toHaveCount(0);
    }
  });

  test("a guardian, class, section, shift, category, department or Class Setup with students can't be removed", async ({
    page,
  }) => {
    // Guardian, with its students in the Childs column.
    await signIn(
      page,
      "admin",
      `${GUARDIANS}?${new URLSearchParams({ q: GUARDIAN.name })}`,
    );
    const guardianRow = page
      .getByRole("table", { name: "Parent List", exact: true })
      .locator("tbody tr")
      .filter({ hasText: GUARDIAN.phone });
    for (const s of [MINIMAL, FULL, OTHER]) {
      await expect(guardianRow).toContainText(
        `${fullNameOf(s)} - ${s.admissionNo}`,
      );
    }
    await guardianRow
      .getByRole("button", { name: `Delete ${guardianLabel(GUARDIAN)}` })
      .click();
    await confirmDelete(page, "Delete this guardian?");
    await expect(
      toast(page, "This guardian has students and can't be deleted."),
    ).toBeVisible();
    expect(await guardiansNamed(GUARDIAN.name)).toHaveLength(2);

    // Category, department, class, section and shift.
    const named: [string, string, string, string][] = [
      [
        DEPARTMENTS,
        DEPT_A,
        "Delete this department?",
        "This department has staff or students and can't be deleted.",
      ],
      [
        CATEGORIES,
        CATEGORY,
        "Delete this student category?",
        "This student category is used by students and can't be deleted.",
      ],
      [
        CLASSES,
        CLASS_1,
        "Delete this class?",
        "This class has students and can't be deleted.",
      ],
      [
        SECTIONS,
        SEC_1,
        "Delete this section?",
        "This section has students and can't be deleted.",
      ],
      [
        SHIFTS,
        SHIFT,
        "Delete this shift?",
        "This shift has students and can't be deleted.",
      ],
    ];
    for (const [pagePath, recordName, title, message] of named) {
      await showPage(page, `${pagePath}?perPage=100`);
      await page
        .getByRole("button", { name: `Delete ${recordName}`, exact: true })
        .click();
      await confirmDelete(page, title);
      await expect(toast(page, message), recordName).toBeVisible();
      await showPage(page);
      await expect(
        page.getByRole("rowheader", { name: recordName, exact: true }),
      ).toBeVisible();
    }
    expect(
      (await recordsNamed("department", prefix)).map((d) => d.name),
    ).toEqual([DEPT_A, DEPT_B, DEPT_C]);
    // Bulk, with one class in use: nothing is deleted.
    await showPage(page, `${CLASSES}?perPage=100`);
    for (const className of [CLASS_1, CLASS_2]) {
      await page
        .getByRole("checkbox", { name: `Select ${className}`, exact: true })
        .check();
    }
    await page.getByRole("button", { name: "Delete Selected (2)" }).click();
    await confirmDelete(page, "Delete 2 classes?");
    await expect(
      toast(page, "Some selected classes have students. Nothing was deleted."),
    ).toBeVisible();
    expect(
      (await recordsNamed("class", prefix)).map((record) => record.name),
    ).toEqual([CLASS_1, CLASS_2]);

    // Class Setup: unticking a section with students, or deleting it.
    await showPage(page, `${SETUPS}?perPage=100`);
    await page
      .getByRole("link", { name: `Edit ${CLASS_1} class setup` })
      .click();
    await page.getByRole("checkbox", { name: SEC_2, exact: true }).uncheck();
    await submit(page, "Update").click();
    await expect(fieldError(page, "sectionIds")).toHaveText(
      `Section ${SEC_2} has students in this class and can't be removed.`,
    );
    await showPage(page, `${SETUPS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${CLASS_1} class setup` })
      .click();
    await confirmDelete(page, "Delete this class setup?");
    await expect(
      toast(
        page,
        `Sections ${SEC_1} and ${SEC_2} have students in this class and can't be removed.`,
      ),
    ).toBeVisible();
    expect(await classSetupOf(CLASS_1)).toMatchObject({
      sections: [SEC_1, SEC_2],
    });
  });

  test("a teacher: Students in the sidebar, the read-only list, filters and details, photos but not documents", async ({
    page,
  }) => {
    const saved = await studentOf(FULL.admissionNo);
    const documents = await studentDocuments(saved.id);
    await signIn(page, "teacher", TEACHER_LIST);
    await expect(
      nav(page).getByRole("button", { name: "Student Info", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Students", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("heading", { level: 1, name: "Student List" }),
    ).toBeVisible();
    const exportButton = page.getByRole("button", { name: "Export" });
    await expect(exportButton).toBeDisabled();
    await expect(exportButton).toHaveAttribute("title", "Not available yet");
    await expect(page.getByRole("link", { name: "Add Student" })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "Bulk Update" })).toHaveCount(
      0,
    );
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Name",
      "Roll No",
      "Department",
      "Class (Section)",
      "Guardian",
      "Gender",
      "Mobile",
      "Status",
    ]);
    await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);

    // The same filters and keyword.
    await showPage(
      page,
      `${TEACHER_LIST}?${new URLSearchParams({ q: ADMISSION_PREFIX })}`,
    );
    await expect(bodyRows(page)).toHaveCount(10);
    await page
      .getByRole("navigation", { name: "Pagination" })
      .getByRole("link", { name: "Page 2" })
      .click();
    await expect(bodyRows(page)).toHaveCount(2);
    // The department filter: Dept B has FULL only, Dept A the eleven others.
    const departmentFilter = page.getByRole("combobox", {
      name: "Filter by department",
    });
    await departmentFilter.selectOption({ label: inactive(DEPT_B) });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.admissionNo);
    await departmentFilter.selectOption({ label: DEPT_A });
    await expect(bodyRows(page)).toHaveCount(10);
    await expect(rowOf(page, FULL.admissionNo)).toHaveCount(0);
    await showPage(
      page,
      `${TEACHER_LIST}?${new URLSearchParams({ q: FULL.firstName })}`,
    );
    const row = rowOf(page, FULL.admissionNo);
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("button")).toHaveCount(0);
    await expect(row.getByRole("cell").nth(2)).toHaveText(DEPT_B);
    // The photo is decorative (alt=""): the name is next to it.
    await loaded(row.locator("img"));

    await row
      .getByRole("link", { name: fullNameOf(FULL), exact: true })
      .click();
    await expectPath(page, `${TEACHER_LIST}/${saved.id}`);
    const main = page.getByRole("main");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: `${fullNameOf(FULL)} Details View`,
      }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Student List" }),
    ).toHaveAttribute("href", TEACHER_LIST);
    await expect(main.getByRole("link", { name: "Edit" })).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await loaded(main.locator("img").first());
    await expect(
      main.getByRole("region", { name: "Personal Details" }),
    ).toContainText(`GenderFemaleDepartment${DEPT_B}`);
    await tabs(page).getByRole("link", { name: "Guardian" }).click();
    await expectPath(page, `${TEACHER_LIST}/${saved.id}?tab=guardian`);
    await expect(main).toContainText(GUARDIAN.name);

    // Photos yes; documents and the previous school file no.
    const photo = await page.request.get(`/api/files/${saved.imageFileId}`);
    expect(photo.status()).toBe(200);
    for (const id of [
      saved.previousSchoolFileId,
      ...documents.map((d) => d.fileId),
    ]) {
      const response = await page.request.get(`/api/files/${id}`);
      expect(response.status(), `file ${id}`).toBe(403);
    }

    // The admin's pages send a teacher home; an unknown student is 404.
    for (const target of [
      LIST,
      NEW,
      `${LIST}/${saved.id}`,
      `${LIST}/${saved.id}/edit`,
      DEPARTMENTS,
    ]) {
      await page.goto(target);
      await expectPath(page, HOME.teacher.path);
    }
    await expect(nav(page).getByText("Departments")).toHaveCount(0);
    await page.goto(`${TEACHER_LIST}/999999999`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });

  test("the form-made student: own photo only, no documents, no staff pages, the right portal only", async ({
    browser,
  }) => {
    const saved = await studentOf(FULL.admissionNo);
    const minimal = await studentOf(MINIMAL.admissionNo);
    const documents = await studentDocuments(saved.id);
    const { context, page } = await openAs(browser, null, "full-roles");
    try {
      await signInWithForm(page, LOGIN_PAGE.student, FULL.email, FULL_PASSWORD);
      await expectPath(page, HOME.student.path);
      const own = await page.request.get(`/api/files/${saved.imageFileId}`);
      expect(own.status()).toBe(200);
      expect(own.headers()["content-type"]).toBe("image/jpeg");
      for (const id of [
        saved.previousSchoolFileId,
        ...documents.map((d) => d.fileId),
      ]) {
        const response = await page.request.get(`/api/files/${id}`);
        expect(response.status(), `file ${id}`).toBe(403);
      }
      for (const target of [
        LIST,
        `${LIST}/${saved.id}`,
        `${LIST}/${minimal.id}`,
        `${LIST}/${saved.id}/edit`,
        TEACHER_LIST,
        `${TEACHER_LIST}/${minimal.id}`,
        DEPARTMENTS,
      ]) {
        await page.goto(target);
        await expectPath(page, HOME.student.path);
      }
    } finally {
      await context.close();
    }

    // The staff login refuses the student; the student login refuses staff.
    const staffPortal = await openAs(browser, null, "full-staff-portal");
    try {
      await signInWithForm(
        staffPortal.page,
        LOGIN_PAGE.admin,
        FULL.email,
        FULL_PASSWORD,
      );
      await expect(
        staffPortal.page.getByText("Invalid email or password"),
      ).toBeVisible();
      await expectPath(staffPortal.page, LOGIN_PAGE.admin);
      await signInWithForm(
        staffPortal.page,
        LOGIN_PAGE.student,
        ACCOUNTS.teacher.email,
        ACCOUNTS.teacher.password,
      );
      await expect(
        staffPortal.page.getByText("Invalid email or password"),
      ).toBeVisible();
      await expectPath(staffPortal.page, LOGIN_PAGE.student);
    } finally {
      await staffPortal.context.close();
    }
  });

  test("deletes from the details page after asking: the account, documents and files are gone", async ({
    page,
  }) => {
    const saved = await studentOf(FULL.admissionNo);
    const documents = await studentDocuments(saved.id);
    const files = await fileRows([
      saved.imageFileId ?? 0,
      saved.previousSchoolFileId ?? 0,
      ...documents.map((d) => d.fileId),
    ]);
    expect(files).toHaveLength(5);
    const title = `Delete ${fullNameOf(FULL)}?`;

    await signIn(page, "admin", `${LIST}/${saved.id}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Delete" }).click();
    const dialog = await confirmIn(page, title);
    await expect(dialog).toContainText(
      "This also deletes the student's login account and documents.",
    );
    await expect(dialog).toContainText("This cannot be undone.");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await studentsAdmitted(FULL.admissionNo)).toHaveLength(1);

    await main.getByRole("button", { name: "Delete" }).click();
    await confirmDelete(page, title);
    await expectPath(page, LIST);
    await expect(toast(page, "Student deleted successfully")).toBeVisible();
    expect(await studentsAdmitted(FULL.admissionNo)).toEqual([]);
    expect(await loginRowsOf(saved.userId)).toEqual({
      users: 0,
      accounts: 0,
      sessions: 0,
    });
    expect(await fileRows(files.map((f) => f.id))).toEqual([]);
    for (const f of files) expect(onDisk(f.storageKey)).toBe(false);
    await expectNoStrayFiles();
    await page.goto(`${LIST}/${saved.id}`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });
});

test.describe("Student pages for other roles", () => {
  const adminPaths = [LIST, NEW, `${LIST}/1`, `${LIST}/1/edit`, DEPARTMENTS];

  test("a teacher is sent from the admin pages to the teacher dashboard", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    for (const target of adminPaths) {
      const response = await page.request.get(target, { maxRedirects: 0 });
      expect(response.status(), target).toBe(307);
    }
  });

  test("a student is sent from every student page to the student dashboard", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.student);
    for (const target of [...adminPaths, TEACHER_LIST, `${TEACHER_LIST}/1`]) {
      await page.goto(target);
      await expectPath(page, HOME.student.path);
    }
  });

  test("signed out, the pages go to the staff login", async ({ page }) => {
    for (const target of [
      LIST,
      `${LIST}/1`,
      TEACHER_LIST,
      `${TEACHER_LIST}/1`,
    ]) {
      await page.goto(target);
      await expectPath(
        page,
        `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(target)}`,
      );
    }
  });
});

/**
 * Deletes this run's records through the UI: the students (from the list,
 * which also removes their accounts), the guardians, the category, shift
 * and departments, the Class Setup, then the classes and sections. Checks that none is
 * left and that UPLOAD_DIR holds exactly the files the file table lists.
 * Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const { context, page } = await openAs(browser, "admin", "clean-up");
  try {
    await showPage(page, searchList(ADMISSION_PREFIX, { perPage: "100" }));
    const students = bodyRows(page).filter({ hasText: ADMISSION_PREFIX });
    while ((await students.count()) > 0) {
      const before = await students.count();
      const studentName =
        (await students.first().getByRole("link").first().textContent()) ?? "";
      await students
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page, `Delete ${studentName.trim()}?`);
      await expect(students).toHaveCount(before - 1);
    }
    expect(await studentsAdmitted(ADMISSION_PREFIX)).toEqual([]);

    await showPage(
      page,
      `${GUARDIANS}?${new URLSearchParams({ q: prefix, perPage: "100" })}`,
    );
    const guardians = page
      .getByRole("table", { name: "Parent List", exact: true })
      .locator("tbody tr")
      .filter({ hasText: prefix });
    while ((await guardians.count()) > 0) {
      const before = await guardians.count();
      await guardians
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page, "Delete this guardian?");
      await expect(guardians).toHaveCount(before - 1);
    }
    expect(await guardiansNamed(prefix)).toEqual([]);

    for (const [pagePath, recordName, title] of [
      [CATEGORIES, CATEGORY, "Delete this student category?"],
      [SHIFTS, SHIFT, "Delete this shift?"],
      [DEPARTMENTS, DEPT_A, "Delete this department?"],
      [DEPARTMENTS, DEPT_B, "Delete this department?"],
      [DEPARTMENTS, DEPT_C, "Delete this department?"],
    ] as const) {
      await showPage(page, `${pagePath}?perPage=100`);
      const button = page.getByRole("button", {
        name: `Delete ${recordName}`,
        exact: true,
      });
      if ((await button.count()) > 0) {
        await button.click();
        await confirmDelete(page, title);
        await expect(button).toHaveCount(0);
      }
    }

    await showPage(page, `${SETUPS}?perPage=100`);
    const setup = page.getByRole("button", {
      name: `Delete ${CLASS_1} class setup`,
    });
    if ((await setup.count()) > 0) {
      await setup.click();
      await confirmDelete(page, "Delete this class setup?");
      await expect(setup).toHaveCount(0);
    }

    for (const pagePath of [CLASSES, SECTIONS]) {
      await showPage(page, `${pagePath}?perPage=100`);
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

    for (const table of [
      "class",
      "section",
      "shift",
      "student_category",
      "department",
    ] as const) {
      expect(await recordsNamed(table, prefix), table).toEqual([]);
    }
    await expectNoStrayFiles();
  } finally {
    await context.close();
  }
}
