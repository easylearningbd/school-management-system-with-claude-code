// P-03 Online Admission (the public form) and A-35 (the admin's list, View,
// Change status and Delete; PRD §4.2, §4.3; OQ-8), run against the TEST
// database. Its records are this run's only: the class "ZZ Test OA<run>
// Class 1" with section "… ZZ A" in a Class Setup, and two applications
// from "ZZ Test Student OA<run> 1" and "… 2" (3 sends from the browser at
// most). The seeded admin, teacher and the setup's e2e student only sign
// in. Everything is deleted through the UI at the end; the year's
// online_admission_counter row stays (numbers are never reused, BR-O3).
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  fieldError,
  showPage,
  signInViaApi,
  test,
  type Account,
} from "./support";
import { admissionsOf, type AdmissionDbRecord } from "./test-db";

const FORM = "/online-admission";
const LIST = "/admin/online-admission";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SETUPS = "/admin/academic/class-setup";

const RUN = process.env.E2E_RUN_ID ?? "";
const prefix = `ZZ Test OA${RUN}`;
const CLASS = `${prefix} Class 1`;
const SEC_A = `${prefix} ZZ A`;
const LAST_PREFIX = `Student OA${RUN}`;
const lastName = (n: number) => `${LAST_PREFIX} ${n}`;
const nameOf = (n: number) => `ZZ Test ${lastName(n)}`;

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? "uploads-test");
const FILES = path.join(tmpdir(), `sunrise-e2e-admission-${RUN}`);
const file = (fileName: string) => path.join(FILES, fileName);
const MB = 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PDF_HEADER = Buffer.from("%PDF-1.4\n%ZZ test document\n");

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const fileInput = (page: Page, name: string) =>
  page.locator(`input[type="file"][name="${name}"]`);
const table = (page: Page) =>
  page.getByRole("table", { name: "Online Admission", exact: true });
const bodyRows = (page: Page) => table(page).locator("tbody tr");
const rowOf = (page: Page, applicationNo: string) =>
  bodyRows(page).filter({ hasText: applicationNo });

/** The two applications, as the server numbered them. */
const sent: { first: string; second: string } = { first: "", second: "" };

async function confirmIn(page: Page, title: string | RegExp): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

/** A browser of its own (own IP), signed in as `who` or signed out. */
async function openAs(browser: Browser, who: Account | null, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|admission|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  const page = await context.newPage();
  if (who) await signInViaApi(page, who);
  return { context, page };
}

async function addNameStatus(page: Page, listPath: string, name: string) {
  await showPage(page, `${listPath}?perPage=100`);
  await field(page, "name").fill(name);
  await button(page, "Submit").click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

/** The form's required fields, for application `n`. */
async function fillRequired(page: Page, n: number): Promise<void> {
  await field(page, "firstName").fill("ZZ Test");
  await field(page, "lastName").fill(lastName(n));
  await field(page, "email").fill(`zz.oa.${RUN}.${n}@example.com`);
  await field(page, "dateOfBirth").fill("2019-05-14");
  // Only the current session (and later ones) is offered.
  await field(page, "sessionId").selectOption({ index: 1 });
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC_A });
  await field(page, "gender").selectOption({ label: "Male" });
  await field(page, "religion").selectOption({ label: "Islam" });
  await field(page, "guardianName").fill(`ZZ Guardian ${n}`);
  await field(page, "guardianPhone").fill("+880 1711-204518");
}

/** Sends the form and reads the application number from the success box. */
async function send(page: Page): Promise<string> {
  await button(page, "SUBMIT").click();
  const success = page.getByRole("status").filter({
    hasText:
      "Thank you! Your admission request has been submitted. We will contact you soon.",
  });
  await expect(success).toBeVisible();
  const text = (await success.innerText()).replace(/\s+/g, " ");
  const number = /Your application number is (ADM-\d{4}-\d{4})\./.exec(text);
  expect(number, text).not.toBeNull();
  return number?.[1] ?? "";
}

async function savedApplications(): Promise<AdmissionDbRecord[]> {
  return admissionsOf(LAST_PREFIX);
}

async function applicationOf(applicationNo: string) {
  const found = (await savedApplications()).find(
    (application) => application.applicationNo === applicationNo,
  );
  if (!found) throw new Error(`no application ${applicationNo}`);
  return found;
}

/** The stored files of an application, as the server keeps them. */
const storageKeysOf = (application: AdmissionDbRecord) =>
  application.files.map((entry) => entry.slice(entry.indexOf(":") + 1));
const onDisk = (storageKey: string) =>
  existsSync(path.join(UPLOAD_DIR, storageKey));

/** The file ids the View page links to, by kind of link. */
async function fileLinks(page: Page): Promise<string[]> {
  return page
    .locator('main [src^="/api/admission-files/"]')
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("src") ?? ""),
    );
}

test.describe("Online admission: the form and the applications", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await mkdir(FILES, { recursive: true });
    // Real images, drawn by the browser.
    const page = await browser.newPage();
    for (const [fileName, color] of [
      ["student.png", "#c2410c"],
      ["guardian.png", "#15803d"],
    ] as const) {
      const dataUrl = await page.evaluate((fill) => {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 48;
        const context = canvas.getContext("2d");
        if (context) {
          context.fillStyle = fill;
          context.fillRect(0, 0, 48, 48);
        }
        return canvas.toDataURL("image/png");
      }, color);
      await writeFile(
        file(fileName),
        Buffer.from(dataUrl.split(",")[1] ?? "", "base64"),
      );
    }
    await page.close();
    const big = Buffer.alloc(3 * MB);
    big.set(PNG_SIGNATURE);
    await writeFile(file("big.png"), big);
    const pdf = Buffer.alloc(2048, 0x20);
    pdf.set(PDF_HEADER);
    await writeFile(file("birth.pdf"), pdf);
    await writeFile(file("notes.txt"), "A plain text file.\n");
  });

  test.afterAll(async () => {
    await rm(FILES, { recursive: true, force: true });
  });

  test("makes its class and section in a Class Setup", async ({ page }) => {
    test.setTimeout(120_000);
    await signInViaApi(page, ACCOUNTS.admin);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await button(page, "Submit").click();
    await expectPath(page, SETUPS);
  });

  test("the form: required fields, Section, Previous School Name, file checks", async ({
    page,
  }) => {
    await showPage(page, FORM);
    await expect(
      page.getByText(
        "Please Fill Out The Form For Admission Guidance And Information.",
      ),
    ).toBeVisible();

    await button(page, "SUBMIT").click();
    for (const [id, message] of [
      ["firstName", "First Name is required"],
      ["lastName", "Last Name is required"],
      ["dateOfBirth", "Date Of Birth is required"],
      ["sessionId", "Select an academic year session"],
      ["classId", "Select a class"],
      ["gender", "Select a gender"],
      ["religion", "Select a religion"],
      ["guardianName", "Guardian Name is required"],
    ] as const) {
      await expect(fieldError(page, id), id).toHaveText(message);
    }

    // Section waits for a class, and lists only its Class Setup sections.
    await expect(field(page, "sectionId")).toBeDisabled();
    await field(page, "classId").selectOption({ label: CLASS });
    await expect(field(page, "sectionId")).toBeEnabled();
    await expect(field(page, "sectionId").locator("option")).toHaveText([
      "Select Section",
      SEC_A,
    ]);

    // "Yes" shows Previous School Name, which is then required.
    await expect(field(page, "previousSchoolName")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Yes", exact: true }).check();
    await expect(field(page, "previousSchoolName")).toBeVisible();
    await button(page, "SUBMIT").click();
    await expect(fieldError(page, "previousSchoolName")).toHaveText(
      "Previous School Name is required",
    );
    await page.getByRole("checkbox", { name: "Yes", exact: true }).uncheck();
    await expect(field(page, "previousSchoolName")).toHaveCount(0);

    // Files are checked as soon as they are chosen.
    await fileInput(page, "studentImage").setInputFiles(file("big.png"));
    await expect(fieldError(page, "studentImage")).toHaveText(
      "Image must be 2 MB or smaller",
    );
    await fileInput(page, "document").setInputFiles(file("notes.txt"));
    await expect(fieldError(page, "document")).toHaveText(
      "Document must be a PDF, JPG or PNG file",
    );
    expect(await savedApplications()).toEqual([]);
  });

  test("sends an application with photos and a document; the form clears", async ({
    page,
  }) => {
    await showPage(page, FORM);
    await fillRequired(page, 1);
    await fileInput(page, "studentImage").setInputFiles(file("student.png"));
    await fileInput(page, "guardianImage").setInputFiles(file("guardian.png"));
    await page.getByRole("checkbox", { name: "Yes", exact: true }).check();
    await field(page, "previousSchoolName").fill("Green Field School");
    await field(page, "documentName").fill("Birth certificate");
    await fileInput(page, "document").setInputFiles(file("birth.pdf"));
    sent.first = await send(page);

    await expect(field(page, "firstName")).toHaveValue("");
    await expect(field(page, "classId")).toHaveValue("");
    await expect(field(page, "sectionId")).toBeDisabled();
    await expect(field(page, "previousSchoolName")).toHaveCount(0);

    const saved = await applicationOf(sent.first);
    expect(saved).toMatchObject({
      lastName: lastName(1),
      status: "PENDING",
      reviewedBy: null,
      reviewed: false,
    });
    expect(saved.files.map((entry) => entry.split(":")[0])).toEqual([
      "STUDENT_IMAGE",
      "GUARDIAN_IMAGE",
      "DOCUMENT",
    ]);
    for (const key of storageKeysOf(saved)) expect(onDisk(key), key).toBe(true);
  });

  test("sends a second application without files", async ({ page }) => {
    await showPage(page, FORM);
    await fillRequired(page, 2);
    sent.second = await send(page);
    expect(sent.second).not.toBe(sent.first);
    const saved = await applicationOf(sent.second);
    expect(saved.files).toEqual([]);
  });

  test("the list: the columns, the keyword, Class and Status filters", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${LIST}?q=${encodeURIComponent(`OA${RUN}`)}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Online Admission",
    );
    await expect(
      table(page).locator("thead th").allInnerTexts(),
    ).resolves.toEqual([
      "SL",
      "Student Name",
      "Class (Section)",
      "Guardian Name",
      "Guardian Phone",
      "Submitted Date",
      "Status",
      "Action",
    ]);
    // Newest first.
    await expect(bodyRows(page)).toHaveCount(2);
    await expect(bodyRows(page).first()).toContainText(sent.second);
    const first = rowOf(page, sent.first);
    await expect(first).toContainText(nameOf(1));
    await expect(first).toContainText(`${CLASS} (${SEC_A})`);
    await expect(first).toContainText("ZZ Guardian 1");
    await expect(first).toContainText("Pending");
    // The student's photo, served to the admin.
    const photo = first.locator('img[src^="/api/admission-files/"]');
    await expect(photo).toHaveCount(1);
    await expect
      .poll(() =>
        photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);

    // The keyword box: the second application's email.
    await showPage(page, LIST);
    const email = `zz.oa.${RUN}.2@example.com`;
    await page
      .getByRole("searchbox", { name: "Search applications" })
      .fill(email);
    await expect(page).toHaveURL(/[?&]q=zz\.oa\./);
    await expect(rowOf(page, sent.second)).toHaveCount(1);
    await expect(rowOf(page, sent.first)).toHaveCount(0);

    // Class, then Status, keep each other.
    await showPage(page, LIST);
    await page.getByLabel("Filter by class").selectOption({ label: CLASS });
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await expect(bodyRows(page)).toHaveCount(2);
    await page
      .getByLabel("Filter by status")
      .selectOption({ label: "Approved" });
    await expect(page).toHaveURL(/[?&]status=APPROVED/);
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await expect(page.getByText("No Data Available")).toBeVisible();
    await expect(bodyRows(page)).toHaveCount(0);
    await page
      .getByLabel("Filter by status")
      .selectOption({ label: "Pending" });
    await expect(bodyRows(page)).toHaveCount(2);
  });

  test("View: photos and the document; Change status sets and clears Reviewed By", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${LIST}?q=${encodeURIComponent(sent.first)}`);
    await rowOf(page, sent.first)
      .getByRole("link", { name: `View ${nameOf(1)} (${sent.first})` })
      .click();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText(sent.first);
    const main = page.getByRole("main");
    for (const heading of [
      "Application",
      "Student",
      "Academic",
      "Previous School",
      "Document",
      "Guardian",
      "Father",
      "Mother",
    ]) {
      await expect(
        main.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible();
    }
    await expect(main.getByText("Green Field School")).toBeVisible();
    await expect(main.getByText("Birth certificate")).toBeVisible();

    // Two photos (the student's and the guardian's), both loaded.
    expect(await fileLinks(page)).toHaveLength(2);
    for (const image of await page
      .locator('main img[src^="/api/admission-files/"]')
      .all()) {
      // Photos load lazily: bring each into view first.
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBeGreaterThan(0);
    }

    // The document downloads with its own name.
    const download = page.waitForEvent("download");
    await page
      .getByRole("link", { name: `Download the document of ${nameOf(1)}` })
      .click();
    expect((await download).suggestedFilename()).toBe("birth.pdf");

    // Approved: Reviewed By is the admin, and stays after a refresh.
    await button(page, "Change status").click();
    const dialog = page.getByRole("dialog", { name: "Change status" });
    await expect(dialog).toContainText(
      "Approving doesn't create a student yet.",
    );
    await expect(dialog.getByRole("radio", { name: "Pending" })).toBeChecked();
    await dialog.getByRole("radio", { name: "Approved" }).check();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(toast(page, "Status updated successfully")).toBeVisible();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByText("Admin One,")).toBeVisible();
    expect(await applicationOf(sent.first)).toMatchObject({
      status: "APPROVED",
      reviewedBy: ACCOUNTS.admin.email,
      reviewed: true,
    });

    // Back to Pending: cleared.
    await button(page, "Change status").click();
    await expect(dialog.getByRole("radio", { name: "Approved" })).toBeChecked();
    await dialog.getByRole("radio", { name: "Pending" }).check();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(toast(page, "Status updated successfully")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Admin One,")).toHaveCount(0);
    expect(await applicationOf(sent.first)).toMatchObject({
      status: "PENDING",
      reviewedBy: null,
      reviewed: false,
    });
  });

  test("Change status from the list: Rejected shows under its filter", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, `${LIST}?q=${encodeURIComponent(`OA${RUN}`)}`);
    await rowOf(page, sent.second)
      .getByRole("button", {
        name: `Change status of ${nameOf(2)} (${sent.second})`,
      })
      .click();
    const dialog = page.getByRole("dialog", { name: "Change status" });
    await dialog.getByRole("radio", { name: "Rejected" }).check();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(toast(page, "Status updated successfully")).toBeVisible();
    await expect(rowOf(page, sent.second)).toContainText("Rejected");

    await page
      .getByLabel("Filter by status")
      .selectOption({ label: "Rejected" });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(sent.second);
    expect(await applicationOf(sent.second)).toMatchObject({
      status: "REJECTED",
      reviewedBy: ACCOUNTS.admin.email,
    });
  });

  test("teachers, students and signed-out visitors can't see applications or their files", async ({
    browser,
  }) => {
    const saved = await applicationOf(sent.first);
    const { page: admin, context: adminContext } = await openAs(
      browser,
      ACCOUNTS.admin,
      "admin",
    );
    await showPage(admin, `${LIST}?q=${encodeURIComponent(sent.first)}`);
    await rowOf(admin, sent.first)
      .getByRole("link", { name: `View ${nameOf(1)} (${sent.first})` })
      .click();
    const [photoUrl] = await fileLinks(admin);
    expect(photoUrl).toMatch(/^\/api\/admission-files\/\d+$/);
    const viewUrl = admin.url();
    expect((await admin.request.get(photoUrl ?? "")).status()).toBe(200);
    await adminContext.close();

    const teacher = await openAs(browser, ACCOUNTS.teacher, "teacher");
    await teacher.page.goto(LIST);
    await expectPath(teacher.page, "/teacher/dashboard");
    await teacher.page.goto(viewUrl);
    await expectPath(teacher.page, "/teacher/dashboard");
    expect((await teacher.page.request.get(photoUrl ?? "")).status()).toBe(403);
    await teacher.context.close();

    const student = await openAs(browser, ACCOUNTS.student, "student");
    await student.page.goto(LIST);
    await expectPath(student.page, "/dashboard");
    expect((await student.page.request.get(photoUrl ?? "")).status()).toBe(403);
    await student.context.close();

    const visitor = await openAs(browser, null, "visitor");
    expect((await visitor.page.request.get(photoUrl ?? "")).status()).toBe(401);
    await visitor.page.goto(LIST);
    await expect
      .poll(() => new URL(visitor.page.url()).pathname)
      .toBe("/admin/login");
    await visitor.context.close();
    expect(saved.files).toHaveLength(3);
  });

  test("a class with applications can't be deleted; deleting the applications removes their files", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInViaApi(page, ACCOUNTS.admin);
    // Its Class Setup first, so the class is refused for its applications.
    await showPage(page, `${SETUPS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${CLASS} class setup` })
      .click();
    await confirmIn(page, /^Delete this class setup\?/);
    await expect(toast(page, "Class setup deleted successfully")).toBeVisible();

    await showPage(page, `${CLASSES}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${CLASS}` }).click();
    await confirmIn(page, "Delete this class?");
    await expect(
      toast(page, "This class has online applications and can't be deleted."),
    ).toBeVisible();

    const first = await applicationOf(sent.first);
    const firstFiles = storageKeysOf(first);
    expect(firstFiles).toHaveLength(3);

    // The second from its list row.
    await showPage(page, `${LIST}?q=${encodeURIComponent(`OA${RUN}`)}`);
    await rowOf(page, sent.second)
      .getByRole("button", { name: `Delete ${nameOf(2)} (${sent.second})` })
      .click();
    await confirmIn(
      page,
      `Delete the application of ${nameOf(2)} (${sent.second})?`,
    );
    await expect(toast(page, "Application deleted successfully")).toBeVisible();
    await expect(rowOf(page, sent.second)).toHaveCount(0);

    // The first from its View page, which then goes back to the list.
    await rowOf(page, sent.first)
      .getByRole("link", { name: `View ${nameOf(1)} (${sent.first})` })
      .click();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText(sent.first);
    await button(page, "Delete").click();
    const confirm = page.getByRole("alertdialog", {
      name: `Delete the application of ${nameOf(1)} (${sent.first})?`,
    });
    await expect(confirm).toContainText(
      "The application and any photos or document sent with it will be deleted.",
    );
    await expect(confirm).toContainText("This cannot be undone.");
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expectPath(page, LIST);
    await expect(toast(page, "Application deleted successfully")).toBeVisible();

    expect(await savedApplications()).toEqual([]);
    for (const key of firstFiles) expect(onDisk(key), key).toBe(false);

    // Now the class and section go too.
    await showPage(page, `${CLASSES}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${CLASS}` }).click();
    await confirmIn(page, "Delete this class?");
    await expect(toast(page, "Class deleted successfully")).toBeVisible();
    await showPage(page, `${SECTIONS}?perPage=100`);
    await page.getByRole("button", { name: `Delete ${SEC_A}` }).click();
    await confirmIn(page, "Delete this section?");
    await expect(toast(page, "Section deleted successfully")).toBeVisible();
  });
});
