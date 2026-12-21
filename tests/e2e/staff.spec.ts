// A-47 Staff list and A-48 Create / Edit Staff (Staff 2.png, Staff Add
// 2.png; PRD §4 Staff, OQ-23: every staff member is a teacher), run against
// the TEST database. Everything it makes is this run's own: departments and
// designations named "ZZ Test SF<run> …", and "ZZ Test" staff whose Staff
// Id is "ZZS-<nnn>-<RUN>" and whose email is zz.sf.<run>.…@school.test
// (phones start 001). It never edits, deactivates or deletes anything else
// (the seeded teacher's edit page is only opened), and deletes its own
// records through the UI at the end: the staff (with their logins and
// files), then the departments and designations. Test files are made in a
// temp folder outside the project; the database is only read (test-db.ts).
// It runs after every other spec (playwright.config.ts): it adds teachers,
// departments and designations, which other specs list or count.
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
  departmentsNamed,
  fileRows,
  loginRowsOf,
  recordsNamed,
  sessionsOfUser,
  staffCoded,
  staffDocuments,
  teachersWithoutStaff,
  userByEmail,
  type StaffDbRecord,
} from "./test-db";

const LIST = "/admin/staff";
const NEW = `${LIST}/new`;
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const TEACHER_PASSWORD_PAGE = "/teacher/profile/password";
const TEACHER_PROFILE = "/teacher/profile";
const editPath = (userId: string) =>
  `${LIST}/${encodeURIComponent(userId)}/edit`;

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test SF${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const DEPT_A = named("Dept A");
const DEPT_B = named("Dept B");
const DEPT_OFF = named("Dept Off");
const DESIG_A = named("Desig A");
const DESIG_B = named("Desig B");
const DESIG_OFF = named("Desig Off");
const inactive = (label: string) => `${label} (Inactive)`;

const CODE_PREFIX = "ZZS-";
const code = (n: number) =>
  `${CODE_PREFIX}${String(n).padStart(3, "0")}-${RUN_UPPER}`;
const email = (who: string) => `zz.sf.${RUN}.${who}@school.test`;
// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(createHash("sha256").update(RUN).digest("hex").slice(0, 8), 16) %
    1_000_000,
).padStart(6, "0");
const phone = (n: number) => `001 ${RUN_DIGITS} ${String(n).padStart(2, "0")}`;
const digitsOf = (value: string) => value.replace(/\D/g, "");

// Only the required fields, the Default Password; no Last Name.
const MINIMAL = {
  staffCode: code(1),
  firstName: `ZZ Test M${RUN}`,
  gender: "Male",
  dateOfBirth: "1991-03-04",
  // Typed in mixed case: the login email is saved in lower case.
  typedEmail: `ZZ.SF.${RUN}.Minimal@School.test`,
  email: email("minimal"),
  phone: phone(1),
  basicSalary: "15000",
};
const MINIMAL_NAME = MINIMAL.firstName;
// Every field, a photo, two documents and a Custom Password.
const FULL = {
  staffCode: code(2),
  firstName: "ZZ Test",
  lastName: `Full ${RUN}`,
  fatherName: "ZZ Test Father",
  motherName: "ZZ Test Mother",
  gender: "Female",
  dateOfBirth: "1988-07-15",
  joiningDate: "2015-08-01",
  maritalStatus: "Married",
  email: email("full"),
  phone: phone(2),
  emergencyContact: "(617) 555-0199",
  basicSalary: "12500.5",
  currentAddress: "House 2, Road 3, Banani, Dhaka",
  permanentAddress: "Village Road 9, Cumilla",
};
const FULL_NAME = `${FULL.firstName} ${FULL.lastName}`;
// FULL after the edit.
const FULL_EDITED = { email: email("full2"), phone: phone(3) };
// Ten more in Dept B: with FULL it has eleven, so its filter has a page 2.
const EXTRA_COUNT = 10;
const extra = (n: number) => ({
  staffCode: code(10 + n),
  firstName: "ZZ Test",
  lastName: `Extra${n} ${RUN}`,
  email: email(`extra${n}`),
  phone: phone(10 + n),
});

// Passwords are made per run and never printed.
const DEFAULT_PASSWORD = "123456";
const FULL_PASSWORD = `Pw${randomBytes(9).toString("hex")}7`;
const MINIMAL_NEW_PASSWORD = `Pw${randomBytes(9).toString("hex")}8`;

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? "uploads-test");
const FILES = path.join(tmpdir(), `sunrise-e2e-staff-${RUN}`);
const file = (fileName: string) => path.join(FILES, fileName);
const PDF_HEADER = Buffer.from("%PDF-1.4\n%ZZ test document\n");
const ZIP_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const fileInput = (page: Page, inputName: string) =>
  page.locator(`input[type="file"][name="${inputName}"]`);
const table = (page: Page) =>
  page.getByRole("table", { name: "Staff", exact: true });
const bodyRows = (page: Page) => table(page).locator("tbody tr");
const rowOf = (page: Page, text: string) =>
  bodyRows(page).filter({ hasText: text });
const cell = (row: Locator, index: number) => row.getByRole("cell").nth(index);
// Cells by column, the Name (a row header) left out: 0 is the checkbox.
const COL = {
  serial: 1,
  staffId: 2,
  roles: 3,
  department: 4,
  designation: 5,
  email: 6,
  phone: 7,
  status: 8,
};
const submit = (page: Page, label: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: label, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const listUrl = (query: Record<string, string>) =>
  `${LIST}?${new URLSearchParams(query)}`;
const optionsOf = (page: Page, id: string) =>
  field(page, id).locator("option").allTextContents();
const rowName = (name: string, mail: string) => `${name} (${mail})`;

async function signIn(page: Page, role: Role, to: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS[role]);
  await showPage(page, to);
  // Let the page hydrate before a field is set: a choice made before React
  // takes over the form is lost.
  await page.waitForLoadState("networkidle");
}

/** A browser of its own (own IP for the sign-in limit), signed in or not. */
async function openAs(browser: Browser, role: Role | null, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|staff|${tag}`).digest();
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
  identifier: string,
  password: string,
  loginPage = LOGIN_PAGE.teacher,
): Promise<number> {
  await page.goto(loginPage);
  await field(page, "email").fill(identifier);
  await field(page, "password").fill(password);
  const answer = page.waitForResponse((r) =>
    /\/api\/auth\/sign-in\/(email|username)$/.test(r.url()),
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  return (await answer).status();
}

/** Signs in a staff member in a browser of its own, then closes it. */
async function expectSignIn(
  browser: Browser,
  tag: string,
  identifier: string,
  password: string,
  works: boolean,
): Promise<void> {
  const { context, page } = await openAs(browser, null, tag);
  try {
    const status = await signInWithForm(page, identifier, password);
    if (works) {
      expect(status, `${tag}: sign-in`).toBe(200);
      await expectPath(page, HOME.teacher.path);
      await expect(page.getByText(HOME.teacher.marker).first()).toBeVisible();
    } else {
      expect(status, `${tag}: sign-in`).not.toBe(200);
      await expectPath(page, LOGIN_PAGE.teacher);
    }
  } finally {
    await context.close();
  }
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

/** Adds a record on a name + status page (Department, Designation). */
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

/** Picks a department's manager on the Department page ("" for none). */
async function setManager(
  page: Page,
  departmentName: string,
  managerLabel: string,
): Promise<void> {
  await showPage(page, `${DEPARTMENTS}?perPage=100`);
  await page
    .getByRole("button", { name: `Edit ${departmentName}`, exact: true })
    .click();
  await field(page, "managerUserId").selectOption(
    managerLabel === "" ? { value: "" } : { label: managerLabel },
  );
  await submit(page, "Update").click();
  await expect(toast(page, "Department updated successfully")).toBeVisible();
}

/** Sets a designation Active or Inactive on the Designation page. */
async function setDesignationStatus(
  page: Page,
  designationName: string,
  status: "Active" | "Inactive",
): Promise<void> {
  await showPage(page, `${DESIGNATIONS}?perPage=100`);
  await page
    .getByRole("button", { name: `Edit ${designationName}`, exact: true })
    .click();
  await field(page, "status").selectOption({ label: status });
  await submit(page, "Update").click();
  await expect(toast(page, "Designation updated successfully")).toBeVisible();
}

type Required = {
  staffCode: string;
  firstName: string;
  lastName?: string;
  gender: string;
  dateOfBirth: string;
  email: string;
  phone: string;
  basicSalary: string;
  designation?: string;
  department?: string;
};

/** Fills the required fields of Create Staff (Roles is preselected). */
async function fillRequired(page: Page, s: Required): Promise<void> {
  await field(page, "staffCode").fill(s.staffCode);
  await field(page, "designationId").selectOption({
    label: s.designation ?? DESIG_A,
  });
  await field(page, "departmentId").selectOption({
    label: s.department ?? DEPT_A,
  });
  await field(page, "firstName").fill(s.firstName);
  if (s.lastName !== undefined) await field(page, "lastName").fill(s.lastName);
  await field(page, "gender").selectOption({ label: s.gender });
  await field(page, "dateOfBirth").fill(s.dateOfBirth);
  await field(page, "email").fill(s.email);
  await field(page, "phone").fill(s.phone);
  await field(page, "basicSalary").fill(s.basicSalary);
}

async function saveNew(page: Page): Promise<void> {
  await submit(page).click();
  await expectPath(page, LIST);
  await expect(toast(page, "Staff created successfully")).toBeVisible();
}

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

/** This run's staff rows, oldest first. */
async function ours(): Promise<StaffDbRecord[]> {
  return (await staffCoded(CODE_PREFIX)).filter((s) =>
    s.staffCode.endsWith(`-${RUN_UPPER}`),
  );
}

async function staffOf(staffCode: string): Promise<StaffDbRecord> {
  const found = (await ours()).find((s) => s.staffCode === staffCode);
  if (!found) throw new Error(`no staff ${staffCode} in school_test`);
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

test.describe("Staff pages", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await mkdir(FILES, { recursive: true });
    // Real images, drawn by the browser.
    const page = await browser.newPage();
    const drawn: [string, string, string][] = [
      ["photo.png", "image/png", "#c2410c"],
      ["new-photo.jpg", "image/jpeg", "#15803d"],
    ];
    for (const [fileName, type, color] of drawn) {
      const dataUrl = await page.evaluate(
        ([mime, fill]) => {
          const canvas = document.createElement("canvas");
          canvas.width = 95;
          canvas.height = 95;
          const context = canvas.getContext("2d");
          if (context) {
            context.fillStyle = fill;
            context.fillRect(0, 0, 95, 95);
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
    const cv = Buffer.alloc(2048, 0x20);
    cv.set(PDF_HEADER);
    await writeFile(file("cv.pdf"), cv);
    const docx = Buffer.alloc(2048);
    docx.set(ZIP_HEADER);
    await writeFile(file("certificate.docx"), docx);
  });

  test.afterAll(async ({ browser }) => {
    try {
      await cleanUp(browser);
    } finally {
      await rm(FILES, { recursive: true, force: true });
    }
  });

  test("makes its departments and designations", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, DEPARTMENTS, DEPT_A);
    await addNameStatus(page, DEPARTMENTS, DEPT_B);
    await addNameStatus(page, DEPARTMENTS, DEPT_OFF, "Inactive");
    await addNameStatus(page, DESIGNATIONS, DESIG_A);
    await addNameStatus(page, DESIGNATIONS, DESIG_B);
    await addNameStatus(page, DESIGNATIONS, DESIG_OFF, "Inactive");
    expect((await departmentsNamed(prefix)).map((d) => d.name)).toEqual([
      DEPT_A,
      DEPT_B,
      DEPT_OFF,
    ]);
    expect(
      (await recordsNamed("designation", prefix)).map((d) => d.name),
    ).toEqual([DESIG_A, DESIG_B, DESIG_OFF]);
    expect(await ours()).toEqual([]);
  });

  test("Create Staff matches Staff Add 2.png; inactive choices are not offered", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Create Staff" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home", "Staff"]);
    await expect(
      breadcrumb.getByRole("link", { name: "Staff", exact: true }),
    ).toHaveAttribute("href", LIST);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const importButton = page.getByRole("button", { name: "Import" });
    await expect(importButton).toBeDisabled();
    await expect(importButton).toHaveAttribute("title", "Not available yet");
    // The sidebar keeps Staff current on its form.
    await expect(
      nav(page).getByRole("link", { name: "Staff", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Basic Information",
      "Contact Information",
      "Account Information",
      "Upload Documents",
    ]);
    const labels: [string, string][] = [
      ["staffCode", "Staff Id*"],
      ["role", "Roles*"],
      ["designationId", "Designations*"],
      ["departmentId", "Departments*"],
      ["firstName", "First Name*"],
      ["lastName", "Last Name"],
      ["fatherName", "Father Name"],
      ["motherName", "Mother Name"],
      ["gender", "Gender*"],
      ["dateOfBirth", "Date Of Birth*"],
      ["joiningDate", "Joining Date"],
      ["maritalStatus", "Marital Status"],
      ["status", "Status*"],
      ["image", "Image (95 × 95 px)"],
      ["email", "Email*"],
      ["phone", "Phone*"],
      ["emergencyContact", "Emergency Contact"],
      ["basicSalary", "Basic Salary*"],
      ["currentAddress", "Current Address"],
      ["permanentAddress", "Permanent Address"],
      ["loginEmail", "Login Email"],
    ];
    for (const [id, label] of labels) {
      await expect(page.locator(`label[for=${id}]`), id).toHaveText(label);
    }
    await expect(field(page, "staffCode")).toHaveAttribute(
      "placeholder",
      "Enter Staff Id",
    );
    await expect(field(page, "email")).toHaveAttribute(
      "placeholder",
      "Enter Your Email",
    );

    // Teacher only, preselected; Unmarried and Active to start with.
    expect(await optionsOf(page, "role")).toEqual(["Select Role", "Teacher"]);
    await expect(field(page, "role")).toHaveValue("TEACHER");
    expect(await optionsOf(page, "gender")).toEqual([
      "Select Gender",
      "Male",
      "Female",
    ]);
    await expect(field(page, "gender")).toHaveValue("");
    expect(await optionsOf(page, "maritalStatus")).toEqual([
      "Married",
      "Unmarried",
    ]);
    await expect(field(page, "maritalStatus")).toHaveValue("UNMARRIED");
    await expect(field(page, "status")).toHaveValue("ACTIVE");

    // Active designations and departments only.
    const designations = await optionsOf(page, "designationId");
    expect(designations[0]).toBe("Select Designation");
    expect(designations).toEqual(expect.arrayContaining([DESIG_A, DESIG_B]));
    expect(designations.filter((o) => o.startsWith(prefix))).toEqual([
      DESIG_A,
      DESIG_B,
    ]);
    const departments = await optionsOf(page, "departmentId");
    expect(departments[0]).toBe("Select Department");
    expect(departments.filter((o) => o.startsWith(prefix))).toEqual([
      DEPT_A,
      DEPT_B,
    ]);

    // Account Information: Login Email follows Email and can't be typed in.
    await expect(field(page, "loginEmail")).toBeDisabled();
    await field(page, "email").fill("someone@school.test");
    await expect(field(page, "loginEmail")).toHaveValue("someone@school.test");
    const defaultMode = page.getByRole("radio", {
      name: "Default Password (123456)",
    });
    await expect(defaultMode).toBeChecked();
    await expect(field(page, "password")).toHaveCount(0);
    await page.getByRole("radio", { name: "Custom Password" }).check();
    await expect(page.locator("label[for=password]")).toHaveText("Password*");
    await expect(page.locator("label[for=confirmPassword]")).toHaveText(
      "Confirm Password*",
    );

    // Upload Documents starts with no rows: "+ Add" adds one.
    await expect(field(page, "documents-0-name")).toHaveCount(0);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(field(page, "documents-0-name")).toBeVisible();
    await page.getByRole("button", { name: "Remove document row 1" }).click();
    await expect(field(page, "documents-0-name")).toHaveCount(0);

    await expect(submit(page)).toBeVisible();
    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
  });

  test("each validation message shows, and nothing is saved", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await field(page, "role").selectOption({ value: "" });
    await submit(page).click();
    const required: [string, string][] = [
      ["staffCode", "Staff Id is required"],
      ["role", "Role is required"],
      ["designationId", "Designation is required"],
      ["departmentId", "Department is required"],
      ["firstName", "First Name is required"],
      ["gender", "Gender is required"],
      ["dateOfBirth", "Date Of Birth is required"],
      ["email", "Email is required"],
      ["phone", "Phone is required"],
      ["basicSalary", "Basic Salary is required"],
    ];
    for (const [id, message] of required) {
      await expect(fieldError(page, id), id).toHaveText(message);
    }
    await expect(field(page, "staffCode")).toBeFocused();

    // Wrong values, each with its own message.
    await fillRequired(page, {
      ...MINIMAL,
      staffCode: "ZZ S",
      lastName: "x".repeat(51),
      email: "not-an-email",
      phone: "abc",
      basicSalary: "-1",
    });
    await field(page, "role").selectOption({ label: "Teacher" });
    await field(page, "joiningDate").fill("1990-01-01");
    await field(page, "emergencyContact").fill("12");
    await page.getByRole("radio", { name: "Custom Password" }).check();
    await field(page, "password").fill(FULL_PASSWORD);
    await field(page, "confirmPassword").fill(`${FULL_PASSWORD}x`);
    await submit(page).click();
    const wrong: [string, string][] = [
      ["staffCode", "Staff Id may only have letters, digits and hyphens"],
      ["lastName", "Last Name must be 50 characters or less"],
      ["joiningDate", "Joining Date must be after the Date Of Birth"],
      ["email", "Enter a valid email address"],
      ["phone", "Enter a valid phone number"],
      ["emergencyContact", "Enter a valid phone number"],
      ["basicSalary", "Basic Salary must be 0 or more"],
      ["confirmPassword", "Passwords do not match"],
    ];
    for (const [id, message] of wrong) {
      await expect(fieldError(page, id), id).toHaveText(message);
    }
    await expect(fieldError(page, "role")).toHaveCount(0);
    await field(page, "basicSalary").fill("12.345");
    await expect(fieldError(page, "basicSalary")).toHaveText(
      "Basic Salary can have at most 2 decimals",
    );
    await field(page, "basicSalary").fill("abc");
    await expect(fieldError(page, "basicSalary")).toHaveText(
      "Basic Salary must be a number",
    );
    await field(page, "dateOfBirth").fill("2099-01-01");
    await expect(fieldError(page, "dateOfBirth")).toHaveText(
      "Date Of Birth must be in the past",
    );
    await field(page, "password").fill("short");
    await expect(fieldError(page, "password")).toHaveText(
      "Password must be at least 8 characters",
    );
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await submit(page).click();
    // An empty row is left out; a named row without its file is not.
    await expect(fieldError(page, "documents-0-name")).toHaveCount(0);
    await field(page, "documents-0-name").fill("CV");
    await submit(page).click();
    await expect(fieldError(page, "documents-0-file")).toHaveText(
      "Choose a file",
    );

    await expectPath(page, NEW);
    await showPage(page);
    expect(await ours()).toEqual([]);
  });

  test("creates a staff member with the required fields only; the Default Password is changed at the first sign-in", async ({
    page,
    browser,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, { ...MINIMAL, email: MINIMAL.typedEmail });
    await expect(field(page, "loginEmail")).toHaveValue(MINIMAL.typedEmail);
    await saveNew(page);
    await showPage(page, listUrl({ q: RUN }));
    const row = rowOf(page, MINIMAL.staffCode);
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("rowheader")).toHaveText(MINIMAL_NAME);
    await expect(cell(row, COL.roles)).toHaveText("Teacher");
    await expect(cell(row, COL.department)).toHaveText(DEPT_A);
    await expect(cell(row, COL.designation)).toHaveText(DESIG_A);
    await expect(cell(row, COL.email)).toHaveText(MINIMAL.email);
    await expect(cell(row, COL.phone)).toHaveText(MINIMAL.phone);
    await expect(cell(row, COL.status)).toHaveText("Active");

    const saved = await staffOf(MINIMAL.staffCode);
    expect(saved).toMatchObject({
      firstName: MINIMAL.firstName,
      lastName: null,
      fatherName: null,
      motherName: null,
      gender: "MALE",
      dateOfBirth: MINIMAL.dateOfBirth,
      joiningDate: null,
      maritalStatus: "UNMARRIED",
      phone: MINIMAL.phone,
      phoneDigits: digitsOf(MINIMAL.phone),
      emergencyContact: null,
      basicSalary: "15000.00",
      currentAddress: null,
      permanentAddress: null,
      imageFileId: null,
      mustChangePassword: 1,
      status: "ACTIVE",
      departmentName: DEPT_A,
      designationName: DESIG_A,
      // The login: a teacher, named, with the staff member's phone and DOB.
      email: MINIMAL.email,
      role: "teacher",
      userName: MINIMAL_NAME,
      userPhone: MINIMAL.phone,
      userDateOfBirth: MINIMAL.dateOfBirth,
    });
    expect(await staffDocuments(saved.id)).toEqual([]);
    expect(await loginRowsOf(saved.userId)).toEqual({
      users: 1,
      accounts: 1,
      sessions: 0,
    });

    // First sign-in with 123456: Update Password first.
    const teacher = await openAs(browser, null, "minimal-first");
    try {
      await signInWithForm(teacher.page, MINIMAL.email, DEFAULT_PASSWORD);
      await expectPath(teacher.page, TEACHER_PASSWORD_PAGE);
      await expect(
        teacher.page.getByText("Please set a new password to continue."),
      ).toBeVisible();
      await teacher.page.goto(HOME.teacher.path);
      await expectPath(teacher.page, TEACHER_PASSWORD_PAGE);
      await field(teacher.page, "currentPassword").fill(DEFAULT_PASSWORD);
      await field(teacher.page, "newPassword").fill(MINIMAL_NEW_PASSWORD);
      await field(teacher.page, "confirmPassword").fill(MINIMAL_NEW_PASSWORD);
      await teacher.page.getByRole("button", { name: "Update" }).click();
      await expectPath(teacher.page, HOME.teacher.path);
      await expect(
        teacher.page.getByText(HOME.teacher.marker).first(),
      ).toBeVisible();
    } finally {
      await teacher.context.close();
    }
    expect((await staffOf(MINIMAL.staffCode)).mustChangePassword).toBe(0);

    // The new password works, and the old one doesn't.
    await expectSignIn(
      browser,
      "minimal-again",
      MINIMAL.email,
      MINIMAL_NEW_PASSWORD,
      true,
    );
    await expectSignIn(
      browser,
      "minimal-old",
      MINIMAL.email,
      DEFAULT_PASSWORD,
      false,
    );
  });

  test("creates a staff member with every field, a photo, a PDF, a DOCX and a Custom Password", async ({
    page,
    browser,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, FULL);
    await field(page, "fatherName").fill(FULL.fatherName);
    await field(page, "motherName").fill(FULL.motherName);
    await field(page, "joiningDate").fill(FULL.joiningDate);
    await field(page, "maritalStatus").selectOption({
      label: FULL.maritalStatus,
    });
    await fileInput(page, "image").setInputFiles(file("photo.png"));
    await field(page, "emergencyContact").fill(FULL.emergencyContact);
    await field(page, "currentAddress").fill(FULL.currentAddress);
    await field(page, "permanentAddress").fill(FULL.permanentAddress);
    await page.getByRole("radio", { name: "Custom Password" }).check();
    await field(page, "password").fill(FULL_PASSWORD);
    await field(page, "confirmPassword").fill(FULL_PASSWORD);
    await addDocument(page, 0, "CV", "cv.pdf");
    await addDocument(page, 1, "Certificate", "certificate.docx");
    await saveNew(page);

    await showPage(page, listUrl({ q: RUN }));
    const row = rowOf(page, FULL.staffCode);
    await expect(row.getByRole("rowheader")).toHaveText(FULL_NAME);
    await loaded(row.getByRole("rowheader").locator("img"));
    await expect(cell(row, COL.email)).toHaveText(FULL.email);

    const saved = await staffOf(FULL.staffCode);
    expect(saved).toMatchObject({
      firstName: FULL.firstName,
      lastName: FULL.lastName,
      fatherName: FULL.fatherName,
      motherName: FULL.motherName,
      gender: "FEMALE",
      dateOfBirth: FULL.dateOfBirth,
      joiningDate: FULL.joiningDate,
      maritalStatus: "MARRIED",
      phone: FULL.phone,
      emergencyContact: FULL.emergencyContact,
      basicSalary: "12500.50",
      currentAddress: FULL.currentAddress,
      permanentAddress: FULL.permanentAddress,
      mustChangePassword: 0,
      status: "ACTIVE",
      email: FULL.email,
      role: "teacher",
      userName: FULL_NAME,
    });
    expect(saved.imageFileId).not.toBeNull();
    const documents = await staffDocuments(saved.id);
    expect(documents.map((d) => d.name)).toEqual(["CV", "Certificate"]);
    const files = await fileRows([
      saved.imageFileId ?? 0,
      ...documents.map((d) => d.fileId),
    ]);
    expect(files.map((f) => [f.originalName, f.mimeType])).toEqual([
      ["photo.png", "image/png"],
      ["cv.pdf", "application/pdf"],
      [
        "certificate.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
    ]);
    for (const stored of files) expect(onDisk(stored.storageKey)).toBe(true);

    // Staff images and documents are the admin's: a teacher gets none.
    const teacher = await openAs(browser, "teacher", "files");
    try {
      for (const stored of files) {
        const answer = await teacher.page.request.get(
          `/api/files/${stored.id}`,
        );
        expect(answer.status(), stored.originalName).toBe(403);
      }
    } finally {
      await teacher.context.close();
    }
    const document = await page.request.get(
      `/api/files/${documents[0]?.fileId ?? 0}`,
    );
    expect(document.status()).toBe(200);
    expect(document.headers()["content-disposition"]).toMatch(/^attachment/);

    // A Custom Password needs no change: straight to the dashboard.
    await expectSignIn(browser, "full-first", FULL.email, FULL_PASSWORD, true);
  });

  test("the server refuses a taken Staff Id, email or phone", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await fillRequired(page, {
      ...MINIMAL,
      // FULL's Staff Id in another case; an admin's email; FULL's phone,
      // written differently.
      staffCode: FULL.staffCode.toLowerCase(),
      email: ACCOUNTS.admin.email.toUpperCase(),
      phone: `+${digitsOf(FULL.phone)}`,
    });
    await submit(page).click();
    await expect(fieldError(page, "staffCode")).toHaveText(
      "A staff member with this Staff Id already exists",
    );
    await expect(fieldError(page, "email")).toHaveText(
      "This email is already used by another account",
    );
    await expect(fieldError(page, "phone")).toHaveText(
      "Another staff member already uses this phone number",
    );
    await expectPath(page, NEW);
    // The seeded teacher's email, too.
    await field(page, "staffCode").fill(code(99));
    await field(page, "phone").fill(phone(99));
    await field(page, "email").fill(ACCOUNTS.teacher.email);
    await submit(page).click();
    await expect(fieldError(page, "email")).toHaveText(
      "This email is already used by another account",
    );
    await expect(fieldError(page, "staffCode")).toHaveCount(0);
    expect((await ours()).map((s) => s.staffCode)).toEqual([
      MINIMAL.staffCode,
      FULL.staffCode,
    ]);
  });

  test("edit: prefilled; changes department, designation, phone, photo, a document and the login email", async ({
    page,
    browser,
  }) => {
    const before = await staffOf(FULL.staffCode);
    const beforeDocuments = await staffDocuments(before.id);
    const beforeFiles = await fileRows([
      before.imageFileId ?? 0,
      ...beforeDocuments.map((d) => d.fileId),
    ]);
    await signIn(page, "admin", listUrl({ q: RUN }));
    await page
      .getByRole("link", { name: `Edit ${rowName(FULL_NAME, FULL.email)}` })
      .click();
    await expectPath(page, editPath(before.userId));
    await expect(
      page.getByRole("heading", { level: 1, name: "Edit Staff" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByText("Edit", { exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("button", { name: "Import" })).toHaveCount(0);
    await expect(
      nav(page).getByRole("link", { name: "Staff", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    const prefilled: [string, string][] = [
      ["staffCode", FULL.staffCode],
      ["role", "TEACHER"],
      ["firstName", FULL.firstName],
      ["lastName", FULL.lastName],
      ["fatherName", FULL.fatherName],
      ["motherName", FULL.motherName],
      ["gender", "FEMALE"],
      ["dateOfBirth", FULL.dateOfBirth],
      ["joiningDate", FULL.joiningDate],
      ["maritalStatus", "MARRIED"],
      ["status", "ACTIVE"],
      ["email", FULL.email],
      ["phone", FULL.phone],
      ["emergencyContact", FULL.emergencyContact],
      ["basicSalary", "12500.50"],
      ["currentAddress", FULL.currentAddress],
      ["permanentAddress", FULL.permanentAddress],
      ["loginEmail", FULL.email],
    ];
    for (const [id, value] of prefilled) {
      await expect(field(page, id), id).toHaveValue(value);
    }
    await expect(
      field(page, "designationId").locator("option:checked"),
    ).toHaveText(DESIG_A);
    await expect(
      field(page, "departmentId").locator("option:checked"),
    ).toHaveText(DEPT_A);
    await expect(field(page, "loginEmail")).toBeDisabled();
    await expect(
      page.getByText("The password is not changed here."),
    ).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(field(page, "password")).toHaveCount(0);
    const saved = page.getByRole("list", { name: "Saved documents" });
    await expect(saved.getByRole("listitem")).toHaveCount(2);
    await loaded(page.getByRole("main").locator("img").first());

    await field(page, "departmentId").selectOption({ label: DEPT_B });
    await field(page, "designationId").selectOption({ label: DESIG_B });
    await field(page, "phone").fill(FULL_EDITED.phone);
    await field(page, "email").fill(FULL_EDITED.email);
    await expect(field(page, "loginEmail")).toHaveValue(FULL_EDITED.email);
    await fileInput(page, "image").setInputFiles(file("new-photo.jpg"));
    await page
      .getByRole("button", { name: "Remove document Certificate" })
      .click();
    await expect(saved.getByRole("listitem")).toHaveCount(1);
    await submit(page, "Update").click();
    await expectPath(page, LIST);
    await expect(toast(page, "Staff updated successfully")).toBeVisible();

    await showPage(page, listUrl({ q: RUN }));
    const row = rowOf(page, FULL.staffCode);
    await expect(cell(row, COL.department)).toHaveText(DEPT_B);
    await expect(cell(row, COL.designation)).toHaveText(DESIG_B);
    await expect(cell(row, COL.email)).toHaveText(FULL_EDITED.email);
    await expect(cell(row, COL.phone)).toHaveText(FULL_EDITED.phone);

    const after = await staffOf(FULL.staffCode);
    expect(after).toMatchObject({
      departmentName: DEPT_B,
      designationName: DESIG_B,
      phone: FULL_EDITED.phone,
      phoneDigits: digitsOf(FULL_EDITED.phone),
      email: FULL_EDITED.email,
      userPhone: FULL_EDITED.phone,
      userName: FULL_NAME,
      // Untouched.
      basicSalary: "12500.50",
      fatherName: FULL.fatherName,
    });
    expect(after.userId).toBe(before.userId);
    expect(after.imageFileId).not.toBe(before.imageFileId);
    const afterDocuments = await staffDocuments(after.id);
    expect(afterDocuments.map((d) => d.name)).toEqual(["CV"]);
    // The old photo and the removed document are gone, row and file.
    const [oldImage, cv, certificate] = beforeFiles;
    expect(
      (await fileRows(beforeFiles.map((f) => f.id))).map((f) => f.id),
    ).toEqual([cv?.id]);
    for (const gone of [oldImage, certificate]) {
      expect(onDisk(gone?.storageKey ?? "missing")).toBe(false);
    }
    const [newImage] = await fileRows([after.imageFileId ?? 0]);
    expect(newImage?.originalName).toBe("new-photo.jpg");
    expect(onDisk(newImage?.storageKey ?? "missing")).toBe(true);

    // The login moved to the new email.
    await expectSignIn(
      browser,
      "full-new",
      FULL_EDITED.email,
      FULL_PASSWORD,
      true,
    );
    await expectSignIn(browser, "full-old", FULL.email, FULL_PASSWORD, false);
    expect(await userByEmail(FULL.email)).toBeNull();
  });

  test("the seeded teacher is listed with '—' and N/A; its edit page is filled from the login", async ({
    page,
  }) => {
    const seeded = await userByEmail(ACCOUNTS.teacher.email);
    if (!seeded) throw new Error("the seeded teacher is missing");
    await signIn(page, "admin", listUrl({ q: ACCOUNTS.teacher.email }));
    const row = rowOf(page, ACCOUNTS.teacher.email);
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("rowheader")).toHaveText(ACCOUNTS.teacher.name);
    await expect(cell(row, COL.staffId)).toHaveText("—");
    await expect(cell(row, COL.roles)).toHaveText("Teacher");
    await expect(cell(row, COL.department)).toHaveText("N/A");
    await expect(cell(row, COL.designation)).toHaveText("N/A");
    await expect(cell(row, COL.status)).toHaveText("Active");

    // Opened only: nothing is saved.
    await showPage(page, editPath(seeded.id));
    await expect(field(page, "staffCode")).toHaveValue("");
    await expect(field(page, "firstName")).toHaveValue("Teacher");
    await expect(field(page, "lastName")).toHaveValue("One");
    await expect(field(page, "email")).toHaveValue(ACCOUNTS.teacher.email);
    await expect(field(page, "designationId")).toHaveValue("");
    await expect(field(page, "departmentId")).toHaveValue("");
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
    expect(await teachersWithoutStaff()).toBeGreaterThanOrEqual(1);
  });

  test("Inactive ends the staff member's sessions and refuses sign-in; Active lets them in again", async ({
    page,
    browser,
  }) => {
    const full = await staffOf(FULL.staffCode);
    const managerLabel = rowName(FULL_NAME, FULL_EDITED.email);
    const teacher = await openAs(browser, null, "full-inactive");
    try {
      await signInWithForm(teacher.page, FULL_EDITED.email, FULL_PASSWORD);
      await expectPath(teacher.page, HOME.teacher.path);
      expect(await sessionsOfUser(FULL_EDITED.email)).toBeGreaterThan(0);

      await signIn(page, "admin", editPath(full.userId));
      await field(page, "status").selectOption({ label: "Inactive" });
      await submit(page, "Update").click();
      await expectPath(page, LIST);
      await expect(toast(page, "Staff updated successfully")).toBeVisible();
      expect(await sessionsOfUser(FULL_EDITED.email)).toBe(0);
      expect((await staffOf(FULL.staffCode)).status).toBe("INACTIVE");
      await showPage(page, listUrl({ q: RUN }));
      await expect(cell(rowOf(page, FULL.staffCode), COL.status)).toHaveText(
        "Inactive",
      );

      // Signed out at the next page, and refused at the next sign-in.
      await teacher.page.goto(HOME.teacher.path);
      await expect
        .poll(() => new URL(teacher.page.url()).pathname)
        .toBe(LOGIN_PAGE.teacher);
      await signInWithForm(teacher.page, FULL_EDITED.email, FULL_PASSWORD);
      await expect(
        teacher.page.getByText(
          "Your account is inactive. Please contact the school office.",
        ),
      ).toBeVisible();
      expect(await sessionsOfUser(FULL_EDITED.email)).toBe(0);

      // An inactive teacher is not offered as a department's manager.
      await showPage(page, `${DEPARTMENTS}?perPage=100`);
      expect(await optionsOf(page, "managerUserId")).not.toContain(
        managerLabel,
      );

      await showPage(page, editPath(full.userId));
      await field(page, "status").selectOption({ label: "Active" });
      await submit(page, "Update").click();
      await expect(toast(page, "Staff updated successfully")).toBeVisible();
      expect((await staffOf(FULL.staffCode)).status).toBe("ACTIVE");
      await signInWithForm(teacher.page, FULL_EDITED.email, FULL_PASSWORD);
      await expectPath(teacher.page, HOME.teacher.path);

      await showPage(page, `${DEPARTMENTS}?perPage=100`);
      expect(await optionsOf(page, "managerUserId")).toContain(managerLabel);

      // A saved designation that became inactive stays, marked; a new
      // staff member is not offered it.
      await setDesignationStatus(page, DESIG_B, "Inactive");
      await showPage(page, editPath(full.userId));
      await expect(
        field(page, "designationId").locator("option:checked"),
      ).toHaveText(inactive(DESIG_B));
      await showPage(page, NEW);
      const offered = await optionsOf(page, "designationId");
      expect(offered).not.toContain(DESIG_B);
      expect(offered).not.toContain(inactive(DESIG_B));
      await setDesignationStatus(page, DESIG_B, "Active");
    } finally {
      await teacher.context.close();
    }
  });

  test("a staff member's profile is managed by the school office; the admin's pages send them home", async ({
    browser,
  }) => {
    const teacher = await openAs(browser, null, "minimal-profile");
    try {
      await signInWithForm(teacher.page, MINIMAL.email, MINIMAL_NEW_PASSWORD);
      await expectPath(teacher.page, HOME.teacher.path);
      await showPage(teacher.page, TEACHER_PROFILE);
      await expect(
        teacher.page.getByText("Managed by the school office"),
      ).toHaveCount(3);
      await expect(
        teacher.page.getByRole("link", { name: "Edit" }),
      ).toHaveCount(0);
      // ?edit=1 opens no form either.
      await showPage(teacher.page, `${TEACHER_PROFILE}?edit=1`);
      await expect(
        teacher.page.getByRole("button", { name: /^(Save|Update)$/ }),
      ).toHaveCount(0);
      await expect(teacher.page.getByText(MINIMAL_NAME).first()).toBeVisible();

      for (const to of [LIST, NEW, `${LIST}?q=x`]) {
        await teacher.page.goto(to);
        await expectPath(teacher.page, HOME.teacher.path);
      }
    } finally {
      await teacher.context.close();
    }
  });

  test("the edit page of anyone but a teacher, or of a malformed id, is 404", async ({
    page,
  }) => {
    const student = await userByEmail(ACCOUNTS.student.email);
    const admin = await userByEmail(ACCOUNTS.admin.email);
    if (!student || !admin) throw new Error("seeded accounts are missing");
    await signInViaApi(page, ACCOUNTS.admin);
    for (const id of [student.id, admin.id, "abc", "a.b", "x".repeat(192)]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
        id,
      ).toBeVisible();
    }
  });

  test("the list: columns, newest first, filters alone and with the search, kept by pagination and refresh", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    for (let n = 1; n <= EXTRA_COUNT; n += 1) {
      const e = extra(n);
      await fillRequired(page, {
        ...e,
        gender: "Male",
        dateOfBirth: "1990-01-01",
        basicSalary: "1000",
        department: DEPT_B,
      });
      await saveNew(page);
      if (n < EXTRA_COUNT) await showPage(page, NEW);
    }

    await showPage(page, listUrl({ q: RUN }));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Staff");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "",
      "SL",
      "Staff Id",
      "Name",
      "Roles",
      "Departments",
      "Designation",
      "Email",
      "Phone",
      "Status",
      "Action",
    ]);
    await expect(
      nav(page).getByRole("link", { name: "Staff", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    // 2 + 10 of this run; newest first.
    await expect(bodyRows(page)).toHaveCount(10);
    await expect(bodyRows(page).first()).toContainText(
      extra(EXTRA_COUNT).staffCode,
    );
    const firstRow = bodyRows(page).first();
    const unavailable = firstRow.getByRole("button", { name: "Not available" });
    await expect(unavailable).toHaveCount(2);
    for (const button of await unavailable.all()) {
      await expect(button).toBeDisabled();
    }
    await expect(firstRow.getByRole("link", { name: /^Edit / })).toBeVisible();
    await expect(
      firstRow.getByRole("button", { name: /^Delete / }),
    ).toBeEnabled();

    // Department B and the search: FULL and the ten extras.
    await page
      .getByRole("combobox", { name: "Filter by department" })
      .selectOption({ label: DEPT_B });
    await expect
      .poll(() => new URL(page.url()).searchParams.get("q"))
      .toBe(RUN);
    await expect
      .poll(() => new URL(page.url()).searchParams.has("department"))
      .toBe(true);
    await expect(bodyRows(page)).toHaveCount(10);
    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("link", { name: "Page 2" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("page"))
      .toBe("2");
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.staffCode);
    await expect(cell(bodyRows(page).first(), COL.serial)).toHaveText("11");
    // A refresh keeps the filters and the page.
    await showPage(page);
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(
      page.getByRole("combobox", { name: "Filter by department" }),
    ).toHaveValue(new URL(page.url()).searchParams.get("department") ?? "x");

    // Another filter starts again at page 1: Designation B is FULL alone.
    await page
      .getByRole("combobox", { name: "Filter by designation" })
      .selectOption({ label: DESIG_B });
    await expect
      .poll(() => new URL(page.url()).searchParams.has("page"))
      .toBe(false);
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.staffCode);
    await page
      .getByRole("combobox", { name: "Filter by role" })
      .selectOption({ label: "Teacher" });
    await expect
      .poll(() => new URL(page.url()).searchParams.get("role"))
      .toBe("teacher");
    await expect(bodyRows(page)).toHaveCount(1);

    // Filters alone, without the search.
    const deptB = (await departmentsNamed(DEPT_B))[0]?.id ?? 0;
    const desigA = (await recordsNamed("designation", DESIG_A))[0]?.id ?? 0;
    await showPage(page, listUrl({ department: String(deptB), perPage: "25" }));
    await expect(bodyRows(page)).toHaveCount(11);
    await showPage(
      page,
      listUrl({ designation: String(desigA), perPage: "25" }),
    );
    await expect(bodyRows(page)).toHaveCount(EXTRA_COUNT + 1);
    await expect(rowOf(page, MINIMAL.staffCode)).toHaveCount(1);
    await expect(rowOf(page, FULL.staffCode)).toHaveCount(0);

    // The search: every word must match a name, the email or the phone.
    await showPage(page, listUrl({ q: `full ${RUN}` }));
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(FULL.staffCode);
    await showPage(page, listUrl({ q: digitsOf(FULL_EDITED.phone) }));
    await expect(bodyRows(page)).toHaveCount(1);
    await showPage(page, listUrl({ q: FULL_EDITED.email.toUpperCase() }));
    await expect(bodyRows(page)).toHaveCount(1);
    await showPage(page, listUrl({ q: `${RUN} nobody-zz` }));
    await expect(page.getByText("No Data Available")).toBeVisible();

    // Values that aren't choices are ignored.
    await showPage(
      page,
      listUrl({
        q: RUN,
        department: "abc",
        designation: "99999999",
        role: "admin",
      }),
    );
    await expect(bodyRows(page)).toHaveCount(10);
    await expect(
      page.getByRole("combobox", { name: "Filter by department" }),
    ).toHaveValue("");
    await expect(
      page.getByRole("combobox", { name: "Filter by role" }),
    ).toHaveValue("");
  });

  test("a department's manager can't be deleted; nor can a designation or department in use", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await setManager(page, DEPT_A, rowName(MINIMAL_NAME, MINIMAL.email));
    expect((await departmentsNamed(DEPT_A))[0]?.managerEmail).toBe(
      MINIMAL.email,
    );

    await showPage(page, listUrl({ q: MINIMAL.email }));
    await page
      .getByRole("button", {
        name: `Delete ${rowName(MINIMAL_NAME, MINIMAL.email)}`,
      })
      .click();
    const dialog = await confirmIn(page, `Delete ${MINIMAL_NAME}?`);
    await expect(dialog).toContainText(
      "This also deletes their login account and documents.",
    );
    await expect(dialog).toContainText("This cannot be undone.");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(
      toast(
        page,
        `${MINIMAL_NAME} can't be deleted because they manage a department. Set them Inactive instead.`,
      ),
    ).toBeVisible();
    await showPage(page);
    await expect(rowOf(page, MINIMAL.staffCode)).toHaveCount(1);
    expect(await userByEmail(MINIMAL.email)).not.toBeNull();

    await setManager(page, DEPT_A, "");
    expect((await departmentsNamed(DEPT_A))[0]?.managerEmail).toBeNull();

    // Designation A and Department A have staff.
    await showPage(page, `${DESIGNATIONS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${DESIG_A}`, exact: true })
      .click();
    await confirmDelete(page, "Delete this designation?");
    await expect(
      toast(
        page,
        "This designation is assigned to staff and can't be deleted.",
      ),
    ).toBeVisible();
    await showPage(page, `${DEPARTMENTS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${DEPT_A}`, exact: true })
      .click();
    await confirmDelete(page, "Delete this department?");
    await expect(
      toast(
        page,
        "This department has staff or students and can't be deleted.",
      ),
    ).toBeVisible();
    await showPage(page);
    expect(await departmentsNamed(DEPT_A)).toHaveLength(1);
    expect(await recordsNamed("designation", DESIG_A)).toHaveLength(1);
  });

  test("deletes a staff member: the row, the login and the files go", async ({
    page,
    browser,
  }) => {
    const full = await staffOf(FULL.staffCode);
    const documents = await staffDocuments(full.id);
    const files = await fileRows([
      full.imageFileId ?? 0,
      ...documents.map((d) => d.fileId),
    ]);
    expect(files).toHaveLength(2);

    await signIn(page, "admin", listUrl({ q: FULL_EDITED.email }));
    await page
      .getByRole("button", {
        name: `Delete ${rowName(FULL_NAME, FULL_EDITED.email)}`,
      })
      .click();
    await confirmDelete(page, `Delete ${FULL_NAME}?`);
    await expect(toast(page, "Staff deleted successfully")).toBeVisible();
    await showPage(page);
    await expect(rowOf(page, FULL.staffCode)).toHaveCount(0);

    expect((await ours()).map((s) => s.staffCode)).not.toContain(
      FULL.staffCode,
    );
    expect(await loginRowsOf(full.userId)).toEqual({
      users: 0,
      accounts: 0,
      sessions: 0,
    });
    expect(await fileRows(files.map((f) => f.id))).toEqual([]);
    for (const stored of files) expect(onDisk(stored.storageKey)).toBe(false);
    await expectSignIn(
      browser,
      "full-deleted",
      FULL_EDITED.email,
      FULL_PASSWORD,
      false,
    );
    // Its edit page is gone too.
    await page.goto(editPath(full.userId));
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });
});

test.describe("Staff for other roles", () => {
  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} can't open the Staff pages`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      for (const to of [LIST, NEW]) {
        await page.goto(to);
        await expectPath(page, HOME[role].path);
      }
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      await expect(nav.getByRole("link").first()).toBeVisible();
      await expect(
        nav.getByRole("link", { name: "Staff", exact: true }),
      ).toHaveCount(0);
    });
  }
});

/** Deletes this run's staff, then its departments and designations. */
async function cleanUp(browser: Browser): Promise<void> {
  const { context, page } = await openAs(browser, "admin", "clean-up");
  try {
    // A manager can't be deleted: let go of Dept A's first.
    if ((await departmentsNamed(DEPT_A))[0]?.managerEmail) {
      await setManager(page, DEPT_A, "");
    }
    await showPage(page, listUrl({ q: RUN, perPage: "100" }));
    const staff = bodyRows(page).filter({ hasText: `-${RUN_UPPER}` });
    while ((await staff.count()) > 0) {
      const before = await staff.count();
      const staffName =
        (await staff.first().getByRole("rowheader").textContent()) ?? "";
      await staff
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page, `Delete ${staffName.trim()}?`);
      await expect(staff).toHaveCount(before - 1);
    }
    expect(await ours()).toEqual([]);

    for (const [pagePath, recordName, title] of [
      [DEPARTMENTS, DEPT_A, "Delete this department?"],
      [DEPARTMENTS, DEPT_B, "Delete this department?"],
      [DEPARTMENTS, DEPT_OFF, "Delete this department?"],
      [DESIGNATIONS, DESIG_A, "Delete this designation?"],
      [DESIGNATIONS, DESIG_B, "Delete this designation?"],
      [DESIGNATIONS, DESIG_OFF, "Delete this designation?"],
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
    expect(await departmentsNamed(prefix)).toEqual([]);
    expect(await recordsNamed("designation", prefix)).toEqual([]);
    await expectNoStrayFiles();
  } finally {
    await context.close();
  }
}
