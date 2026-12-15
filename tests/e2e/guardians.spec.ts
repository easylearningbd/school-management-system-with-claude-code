// A-53 Parent List, A-54 Parent Create / Edit and T-17 (the teacher's
// read-only Parent List), PRD §4.3 Guardian, run against the TEST database.
// Every guardian it makes is named "ZZ Test <run id> …" with a mobile number
// starting 000; it never edits or deletes anything else, and deletes its own
// guardians through the UI at the end. Test images are made in a temp folder
// outside the project. The database is only read (test-db.ts).
import { createHash } from "node:crypto";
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
  fileRows,
  guardianCount,
  guardiansNamed,
  type GuardianDbRecord,
} from "./test-db";

const LIST = "/admin/guardians";
const NEW = `${LIST}/new`;
const TEACHER_LIST = "/teacher/guardians";

const RUN = process.env.E2E_RUN_ID ?? "";
const namePrefix = `ZZ Test ${RUN}`;
const name = (suffix: string) => `${namePrefix} ${suffix}`;
// Six digits of this run, so its mobile numbers are its own: "000 123456 01".
const RUN_DIGITS = String(
  parseInt(createHash("sha256").update(RUN).digest("hex").slice(0, 8), 16) %
    1_000_000,
).padStart(6, "0");
const phone = (n: number) => `000 ${RUN_DIGITS} ${String(n).padStart(2, "0")}`;

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? "uploads-test");
const IMAGES = path.join(tmpdir(), `sunrise-e2e-guardians-${RUN}`);
const image = (file: string) => path.join(IMAGES, file);
// A 1×1 GIF: a real image, but not one BR-G5 accepts.
const GIF_BASE64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const MIN = { name: name("Min"), phone: phone(1) };
const FULL = {
  fatherName: "ZZ Father",
  fatherPhone: "000 555 0101",
  fatherProfession: "Engineer",
  motherName: "ZZ Mother",
  motherPhone: "+000 (555) 0102",
  motherProfession: "Doctor",
  fatherNationality: "Bangladeshi",
  fatherIdNumber: "ZZ-F-1",
  motherIdNumber: "ZZ-M-1",
  name: name("Full"),
  phone: phone(2),
  profession: "Banker",
  email: ` ZZ.Full.${RUN}@School.TEST `,
  address: "House 1, Road 1, Banani, Dhaka",
  relation: "Uncle",
  position: "Branch Manager",
  placeOfWork: "ZZ Test Bank",
};
const rowName = (guardian: { name: string; phone: string }) =>
  `${guardian.name} (${guardian.phone})`;

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const table = (page: Page) =>
  page.getByRole("table", { name: "Parent List", exact: true });
const bodyRows = (page: Page) => table(page).locator("tbody tr");
const row = (page: Page, mobile: string) =>
  bodyRows(page).filter({
    has: page.getByRole("cell", { name: mobile, exact: true }),
  });
const field = (page: Page, id: string) => page.locator(`#${id}`);
const fileInput = (page: Page, id: string) =>
  page.locator(`input[type="file"][name="${id}"]`);
const searchBox = (page: Page) =>
  page.getByRole("searchbox", { name: "Search guardians" });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

async function signIn(page: Page, role: Role, to: string): Promise<void> {
  await signInViaApi(page, ACCOUNTS[role]);
  await showPage(page, to);
}

/** A browser of its own (own IP for the sign-in limit), signed in or not. */
async function openAs(browser: Browser, role: Role | null, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|guardians|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  const page = await context.newPage();
  if (role) await signInViaApi(page, ACCOUNTS[role]);
  return { context, page };
}

async function fill(page: Page, values: Record<string, string>) {
  for (const [id, value] of Object.entries(values)) {
    await field(page, id).fill(value);
  }
}

async function addMinimal(
  page: Page,
  guardian: { name: string; phone: string },
): Promise<void> {
  await showPage(page, NEW);
  await fill(page, guardian);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expectPath(page, LIST);
  await expect(toast(page, "Guardian created successfully")).toBeVisible();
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

async function guardianOf(guardianName: string): Promise<GuardianDbRecord> {
  const found = (await guardiansNamed(guardianName)).find(
    (g) => g.name === guardianName,
  );
  if (!found) throw new Error(`no guardian ${guardianName} in school_test`);
  return found;
}

function photoIds(guardian: GuardianDbRecord): number[] {
  return [
    guardian.imageFileId,
    guardian.fatherImageFileId,
    guardian.motherImageFileId,
  ].filter((id): id is number => id !== null);
}

const onDisk = (storageKey: string) =>
  existsSync(path.join(UPLOAD_DIR, storageKey));

async function confirmDelete(page: Page): Promise<void> {
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this guardian?",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("This cannot be undone.");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Guardian pages", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await mkdir(IMAGES, { recursive: true });
    // Real images, drawn by the browser, so previews and the list show them.
    const page = await browser.newPage();
    const drawn: [string, string, string][] = [
      ["photo.jpg", "image/jpeg", "#c2410c"],
      ["photo.png", "image/png", "#15803d"],
      ["photo.webp", "image/webp", "#1d4ed8"],
      ["new.png", "image/png", "#7e22ce"],
    ];
    for (const [file, type, color] of drawn) {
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
      expect(dataUrl.startsWith(`data:${type};`), file).toBe(true);
      await writeFile(
        image(file),
        Buffer.from(dataUrl.split(",")[1] ?? "", "base64"),
      );
    }
    await page.close();
    await writeFile(image("photo.gif"), Buffer.from(GIF_BASE64, "base64"));
    await writeFile(image("notes.png"), "A text file, renamed to .png.\n");
    const big = Buffer.alloc(2 * 1024 * 1024 + 1);
    big.set(PNG_SIGNATURE);
    await writeFile(image("big.png"), big);
  });

  test.afterAll(async ({ browser }) => {
    try {
      await cleanUp(browser);
    } finally {
      await rm(IMAGES, { recursive: true, force: true });
    }
  });

  test("matches the designs: the list, the form, Export and Import not built yet", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Parent List" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Parent List", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const exportButton = page.getByRole("button", { name: "Export" });
    await expect(exportButton).toBeDisabled();
    await expect(exportButton).toHaveAttribute("title", "Not available yet");
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "",
      "SL",
      "Name",
      "Childs",
      "Phone",
      "Email",
      "Place Of Work",
      "Position",
      "Address",
      "Status",
      "Action",
    ]);
    await expect(
      page.getByRole("checkbox", { name: "Select all guardians on this page" }),
    ).toBeVisible();
    await expect(searchBox(page)).toHaveAttribute(
      "placeholder",
      "Enter Keyword",
    );
    await expect(
      nav(page).getByRole("button", { name: "Student Info", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Guardian", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "Add Guardian" }).click();
    await expectPath(page, NEW);
    await expect(
      page.getByRole("heading", { level: 1, name: "Parent Create" }),
    ).toBeVisible();
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Parent Create",
    ]);
    await expect(
      breadcrumb.getByRole("link", { name: "Parent Create" }),
    ).toHaveAttribute("href", LIST);
    await expect(
      breadcrumb.getByText("Add New", { exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const importButton = page.getByRole("button", { name: "Import" });
    await expect(importButton).toBeDisabled();
    await expect(importButton).toHaveAttribute("title", "Not available yet");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Basic Information",
      "Contact Information",
    ]);
    await expect(main.getByText("Account Information")).toHaveCount(0);
    await expect(main.getByText("Import From Staff")).toHaveCount(0);

    const fields: [string, string, string | null][] = [
      ["fatherName", "Father Name", "Enter Father Name"],
      ["fatherPhone", "Father Mobile", "Enter Father Mobile"],
      ["fatherProfession", "Father Profession", "Enter Father Profession"],
      ["fatherImage", "Father Image", null],
      ["motherName", "Mother Name", "Enter Mother Name"],
      ["motherPhone", "Mother Mobile", "Enter Mother Mobile"],
      ["motherProfession", "Mother Profession", "Enter Mother Profession"],
      ["motherImage", "Mother Image", null],
      ["fatherNationality", "Father Nationality", "Father Nationality"],
      ["fatherIdNumber", "Father ID", "Father ID"],
      ["motherIdNumber", "Mother ID", "Mother ID"],
      ["status", "Status*", null],
      ["name", "Guardian Name*", "Enter Guardian Name"],
      ["phone", "Guardian Mobile*", "Enter Guardian Mobile"],
      ["profession", "Guardian Profession", "Enter Guardian Profession"],
      ["image", "Guardian Image", null],
      ["email", "Guardian Email", "Enter Guardian Email"],
      ["address", "Guardian Address", "Enter Guardian Address"],
      ["relation", "Guardian Relation", "Enter Guardian Relation"],
      ["position", "Position", "Job Title Or Designation"],
      ["placeOfWork", "Place Of Work", "Company/Organization Name"],
    ];
    await expect(main.locator("form label")).toHaveText(
      fields.map(([, label]) => label),
    );
    for (const [id, , placeholder] of fields) {
      if (placeholder) {
        await expect(field(page, id)).toHaveAttribute(
          "placeholder",
          placeholder,
        );
      }
    }
    for (const id of ["fatherImage", "motherImage", "image"]) {
      await expect(field(page, id)).toContainText("Choose image…");
      await expect(field(page, id)).toContainText("Browse");
    }
    await expect(field(page, "status")).toHaveValue("ACTIVE");
    await page.getByRole("link", { name: "Cancel" }).click();
    await expectPath(page, LIST);
  });

  test("adds a guardian with only a name and mobile: grey avatar, N/A cells", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    await addMinimal(page, MIN);
    const saved = row(page, MIN.phone);
    await expect(saved.getByRole("rowheader")).toHaveText(MIN.name);
    await expect(saved.getByRole("img")).toHaveCount(0);
    await expect(saved.getByRole("cell")).toHaveText([
      "",
      "1",
      "N/A",
      MIN.phone,
      "N/A",
      "N/A",
      "N/A",
      "N/A",
      "Active",
      "",
    ]);
    // Newest first.
    await expect(bodyRows(page).first()).toContainText(MIN.name);
    expect(await guardianOf(MIN.name)).toMatchObject({
      phone: MIN.phone,
      phoneDigits: MIN.phone.replace(/\D/g, ""),
      email: null,
      address: null,
      fatherName: null,
      status: "ACTIVE",
      imageFileId: null,
    });
  });

  test("adds a guardian with every field and three photos: previews, then photos", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    await fill(page, FULL);
    await field(page, "status").selectOption({ label: "Inactive" });
    await fileInput(page, "fatherImage").setInputFiles(image("photo.jpg"));
    await fileInput(page, "motherImage").setInputFiles(image("photo.png"));
    await fileInput(page, "image").setInputFiles(image("photo.webp"));
    for (const label of ["Father Image", "Mother Image", "Guardian Image"]) {
      await loaded(
        page.getByRole("img", { name: `${label}: the image chosen` }),
      );
    }
    await expect(field(page, "fatherImage")).toContainText("photo.jpg");
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expectPath(page, LIST);
    await expect(toast(page, "Guardian created successfully")).toBeVisible();

    const saved = await guardianOf(FULL.name);
    expect(saved).toMatchObject({
      phone: FULL.phone,
      email: `zz.full.${RUN}@school.test`,
      profession: "Banker",
      relation: "Uncle",
      fatherNationality: "Bangladeshi",
      fatherIdNumber: "ZZ-F-1",
      motherPhone: "+000 (555) 0102",
      placeOfWork: "ZZ Test Bank",
      status: "INACTIVE",
    });
    const files = await fileRows(photoIds(saved));
    expect(files.map((f) => [f.id, f.mimeType]).sort()).toEqual(
      [
        [saved.fatherImageFileId, "image/jpeg"],
        [saved.motherImageFileId, "image/png"],
        [saved.imageFileId, "image/webp"],
      ].sort(),
    );
    for (const file of files) {
      expect(file.storageKey).toMatch(/^[0-9a-f-]{36}\.(jpg|png|webp)$/);
      expect(onDisk(file.storageKey), file.storageKey).toBe(true);
    }

    const shown = row(page, FULL.phone);
    await expect(shown.getByRole("cell")).toHaveText([
      "",
      "1",
      "N/A",
      FULL.phone,
      `zz.full.${RUN}@school.test`,
      "ZZ Test Bank",
      "Branch Manager",
      FULL.address,
      "Inactive",
      "",
    ]);
    const avatar = shown.locator("img");
    await expect(avatar).toHaveAttribute(
      "src",
      `/api/files/${saved.imageFileId}`,
    );
    await loaded(avatar);
  });

  test("checks each field: messages under the fields, nothing saved", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    const before = await guardianCount();
    const submit = page.getByRole("button", { name: "Submit", exact: true });

    await submit.click();
    await expect(fieldError(page, "name")).toHaveText(
      "Guardian Name is required",
    );
    await expect(fieldError(page, "phone")).toHaveText(
      "Guardian Mobile is required",
    );
    await expect(field(page, "name")).toBeFocused();

    await fill(page, {
      name: "a".repeat(101),
      phone: "abc",
      fatherPhone: "12",
      email: "not-an-email",
      relation: "r".repeat(51),
      placeOfWork: "p".repeat(151),
    });
    await submit.click();
    await expect(fieldError(page, "name")).toHaveText(
      "Guardian Name must be 100 characters or less",
    );
    await expect(fieldError(page, "phone")).toHaveText(
      "Enter a valid mobile number",
    );
    await expect(fieldError(page, "fatherPhone")).toHaveText(
      "Enter a valid mobile number",
    );
    await expect(fieldError(page, "email")).toHaveText(
      "Enter a valid email address",
    );
    await expect(fieldError(page, "relation")).toHaveText(
      "Guardian Relation must be 50 characters or less",
    );
    await expect(fieldError(page, "placeOfWork")).toHaveText(
      "Place Of Work must be 150 characters or less",
    );
    await expectPath(page, NEW);
    expect(await guardianCount()).toBe(before);
  });

  test("refuses a mobile number already used, written another way", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    const before = await guardianCount();
    await fill(page, {
      name: name("Dup"),
      // MIN.phone is "000 <run> 01": the same digits.
      phone: `000-${RUN_DIGITS}-01`,
    });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(fieldError(page, "phone")).toHaveText(
      "A guardian with this mobile number already exists",
    );
    await expect(field(page, "phone")).toBeFocused();
    await expectPath(page, NEW);
    expect(await guardianCount()).toBe(before);
    expect(await guardiansNamed(name("Dup"))).toEqual([]);
  });

  test("refuses a GIF, a renamed text file and a file over 2 MB", async ({
    page,
  }) => {
    await signIn(page, "admin", NEW);
    const before = await guardianCount();
    await fill(page, { name: name("Bad"), phone: phone(90) });
    const cases: [string, string][] = [
      ["photo.gif", "Image must be a JPG, PNG or WEBP file"],
      ["notes.png", "Image must be a JPG, PNG or WEBP file"],
      ["big.png", "Image must be 2 MB or smaller"],
    ];
    for (const [file, message] of cases) {
      await fileInput(page, "fatherImage").setInputFiles(image(file));
      await expect(field(page, "fatherImage")).toContainText(file);
      await expect(fieldError(page, "fatherImage")).toHaveText(message);
      await expect(
        page.getByRole("img", { name: "Father Image: the image chosen" }),
      ).toHaveCount(0);
      await page.getByRole("button", { name: "Submit", exact: true }).click();
      await expect(fieldError(page, "fatherImage")).toHaveText(message);
      await expectPath(page, NEW);
    }
    // A good file clears the message and shows its preview.
    await fileInput(page, "fatherImage").setInputFiles(image("photo.png"));
    await expect(fieldError(page, "fatherImage")).toHaveCount(0);
    await loaded(
      page.getByRole("img", { name: "Father Image: the image chosen" }),
    );
    expect(await guardianCount()).toBe(before);
  });

  test("edit: filled in with the saved photos; no new photo keeps them; a new one replaces its file", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    const before = await guardianOf(FULL.name);
    const [oldFather] = await fileRows([before.fatherImageFileId ?? 0]);
    if (!oldFather) throw new Error("the father's photo row is missing");

    await row(page, FULL.phone)
      .getByRole("link", { name: `Edit ${rowName(FULL)}` })
      .click();
    await expectPath(page, `${LIST}/${before.id}/edit`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Parent Edit" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText([
      "Home",
      "Parent List",
    ]);
    await expect(breadcrumb.getByText("Edit", { exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(field(page, "name")).toHaveValue(FULL.name);
    await expect(field(page, "email")).toHaveValue(
      `zz.full.${RUN}@school.test`,
    );
    await expect(field(page, "motherIdNumber")).toHaveValue("ZZ-M-1");
    await expect(field(page, "status")).toHaveValue("INACTIVE");
    const saved: [string, number | null][] = [
      ["Father Image", before.fatherImageFileId],
      ["Mother Image", before.motherImageFileId],
      ["Guardian Image", before.imageFileId],
    ];
    for (const [label, id] of saved) {
      const img = page.getByRole("img", { name: `${label}: saved image` });
      await expect(img).toHaveAttribute("src", `/api/files/${id}`);
      await loaded(img);
    }

    // Update without new photos: the same files stay.
    await field(page, "position").fill("Regional Manager");
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expectPath(page, LIST);
    await expect(toast(page, "Guardian updated successfully")).toBeVisible();
    await expect(row(page, FULL.phone)).toContainText("Regional Manager");
    const kept = await guardianOf(FULL.name);
    expect(photoIds(kept)).toEqual(photoIds(before));
    expect(onDisk(oldFather.storageKey)).toBe(true);

    // A new father's photo: shown, and the old file and row are gone.
    await showPage(page, `${LIST}/${before.id}/edit`);
    await fileInput(page, "fatherImage").setInputFiles(image("new.png"));
    await loaded(
      page.getByRole("img", { name: "Father Image: the image chosen" }),
    );
    await expect(
      page.getByRole("img", { name: "Father Image: saved image" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expectPath(page, LIST);
    await expect(toast(page, "Guardian updated successfully")).toBeVisible();

    const after = await guardianOf(FULL.name);
    expect(after.fatherImageFileId).not.toBe(before.fatherImageFileId);
    expect(after.motherImageFileId).toBe(before.motherImageFileId);
    expect(after.imageFileId).toBe(before.imageFileId);
    expect(await fileRows([oldFather.id])).toEqual([]);
    expect(onDisk(oldFather.storageKey)).toBe(false);
    const [newFather] = await fileRows([after.fatherImageFileId ?? 0]);
    expect(newFather).toMatchObject({
      originalName: "new.png",
      mimeType: "image/png",
    });
    expect(onDisk(newFather?.storageKey ?? "")).toBe(true);

    await showPage(page, `${LIST}/${before.id}/edit`);
    const shown = page.getByRole("img", { name: "Father Image: saved image" });
    await expect(shown).toHaveAttribute(
      "src",
      `/api/files/${after.fatherImageFileId}`,
    );
    await loaded(shown);
  });

  test("unknown and invalid ids show the 404 page", async ({ page }) => {
    await signIn(page, "admin", LIST);
    for (const id of ["999999", "abc", "0"]) {
      await page.goto(`${LIST}/${id}/edit`);
      await expect(
        page.getByText("This page could not be found."),
      ).toBeVisible();
      await expect(field(page, "phone")).toHaveCount(0);
    }
  });

  test("/api/files: 401 signed out, 403 for a student, the photo for admin and teacher", async ({
    browser,
  }) => {
    const saved = await guardianOf(FULL.name);
    const [file] = await fileRows([saved.imageFileId ?? 0]);
    if (!file) throw new Error("the guardian's photo row is missing");
    const url = `/api/files/${file.id}`;

    const expected: [Role | null, number][] = [
      [null, 401],
      ["student", 403],
      ["admin", 200],
      ["teacher", 200],
    ];
    for (const [role, status] of expected) {
      const { context, page } = await openAs(browser, role, `files-${role}`);
      try {
        const response = await page.request.get(url);
        expect(response.status(), `${role ?? "signed out"}`).toBe(status);
        if (status === 200) {
          expect(response.headers()["content-type"]).toBe(file.mimeType);
          expect(response.headers()["x-content-type-options"]).toBe("nosniff");
          expect(response.headers()["cache-control"]).toBe("private");
          expect((await response.body()).byteLength).toBe(file.sizeBytes);
        } else {
          expect(response.headers()["content-type"]).toContain("text/plain");
        }
        if (role === "admin") {
          for (const missing of ["999999999", "abc"]) {
            const notFound = await page.request.get(`/api/files/${missing}`);
            expect(notFound.status(), missing).toBe(404);
          }
        }
      } finally {
        await context.close();
      }
    }
  });

  test("search: part of a name, phone digits or email, ignoring case; keyword kept on page 2", async ({
    page,
  }) => {
    await signIn(page, "admin", LIST);
    // MIN and FULL, and nine more: eleven of this run, two pages of ten.
    for (let n = 3; n <= 11; n++) {
      await addMinimal(page, {
        name: name(`P${String(n).padStart(2, "0")}`),
        phone: phone(n),
      });
    }
    const search = async (keyword: string, rows: number) => {
      await searchBox(page).fill(keyword);
      await expectPath(
        page,
        keyword ? `${LIST}?${new URLSearchParams({ q: keyword })}` : LIST,
      );
      await expect(bodyRows(page)).toHaveCount(rows);
    };

    await search(`test ${RUN} full`.toLowerCase(), 1);
    await expect(bodyRows(page)).toContainText(FULL.name);
    await search(`${RUN_DIGITS}02`, 1);
    await expect(bodyRows(page)).toContainText(FULL.name);
    await search(`ZZ.FULL.${RUN}`, 1);
    await expect(bodyRows(page)).toContainText(FULL.name);
    await search(`zz-no-such-guardian-${RUN}`, 0);
    await expect(page.getByText("No Data Available")).toBeVisible();

    await search(namePrefix.toLowerCase(), 10);
    await expect(bodyRows(page).first()).toContainText(name("P11"));
    await page.getByRole("link", { name: "Page 2" }).click();
    await expectPath(
      page,
      `${LIST}?${new URLSearchParams({ q: namePrefix.toLowerCase(), page: "2" })}`,
    );
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first().getByRole("cell").nth(1)).toHaveText(
      "11",
    );
    await expect(bodyRows(page).first()).toContainText(MIN.name);
    await expect(searchBox(page)).toHaveValue(namePrefix.toLowerCase());

    // A new keyword starts again at page 1; a refresh keeps it.
    await search(`${namePrefix} P0`, 7);
    await showPage(page);
    await expect(bodyRows(page)).toHaveCount(7);
    // Cleared: every guardian again.
    const total = await guardianCount();
    await search("", Math.min(10, total));
  });

  test("a teacher sees the same list, read-only, with search and pagination", async ({
    page,
  }) => {
    await signIn(page, "teacher", TEACHER_LIST);
    await expect(
      page.getByRole("heading", { level: 1, name: "Parent List" }),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("button", { name: "Student Info", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav(page).getByRole("link", { name: "Guardian", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(nav(page).getByText("Website Setup")).toHaveCount(0);
    await expect(nav(page).getByText("Gallery")).toHaveCount(0);
    await expect(table(page).getByRole("columnheader")).toHaveText([
      "SL",
      "Name",
      "Childs",
      "Phone",
      "Email",
      "Place Of Work",
      "Position",
      "Address",
      "Status",
    ]);
    const main = page.getByRole("main");
    await expect(main.getByRole("checkbox")).toHaveCount(0);
    await expect(
      main.getByRole("link", { name: /Add Guardian|^Edit / }),
    ).toHaveCount(0);
    await expect(main.getByRole("button", { name: /^Delete / })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Export" })).toBeDisabled();

    await searchBox(page).fill(namePrefix);
    await expectPath(
      page,
      `${TEACHER_LIST}?${new URLSearchParams({ q: namePrefix })}`,
    );
    await expect(bodyRows(page)).toHaveCount(10);
    await loaded(row(page, FULL.phone).locator("img"));
    await page.getByRole("link", { name: "Page 2" }).click();
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText(MIN.name);
  });

  test("deletes after asking: the guardian and its photo files are gone", async ({
    page,
  }) => {
    await signIn(
      page,
      "admin",
      `${LIST}?${new URLSearchParams({ q: namePrefix })}`,
    );
    const saved = await guardianOf(FULL.name);
    const files = await fileRows(photoIds(saved));
    expect(files).toHaveLength(3);

    const button = row(page, FULL.phone).getByRole("button", {
      name: `Delete ${rowName(FULL)}`,
    });
    await button.click();
    await page
      .getByRole("alertdialog", { name: "Delete this guardian?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(row(page, FULL.phone)).toHaveCount(1);

    await button.click();
    await confirmDelete(page);
    await expect(toast(page, "Guardian deleted successfully")).toBeVisible();
    await expect(row(page, FULL.phone)).toHaveCount(0);
    await showPage(page);
    await expect(row(page, FULL.phone)).toHaveCount(0);
    expect(await guardiansNamed(FULL.name)).toEqual([]);
    expect(await fileRows(files.map((f) => f.id))).toEqual([]);
    for (const file of files) expect(onDisk(file.storageKey)).toBe(false);
  });
});

test.describe("Guardian pages for other roles", () => {
  const adminPaths = [LIST, NEW, `${LIST}/1/edit`];

  test("a teacher is sent from the admin pages to the teacher dashboard", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    for (const target of adminPaths) {
      const response = await page.request.get(target, { maxRedirects: 0 });
      expect(response.status(), target).toBe(307);
      await page.goto(target);
      await expectPath(page, HOME.teacher.path);
    }
  });

  test("a student is sent from both lists to the student dashboard", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.student);
    for (const target of [...adminPaths, TEACHER_LIST]) {
      await page.goto(target);
      await expectPath(page, HOME.student.path);
    }
  });

  test("signed out, both lists go to the staff login", async ({ page }) => {
    for (const target of [LIST, TEACHER_LIST]) {
      await page.goto(target);
      await expectPath(
        page,
        `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(target)}`,
      );
    }
  });
});

/**
 * Deletes this run's guardians through the UI, then checks that none is
 * left and that UPLOAD_DIR holds exactly the files the file table lists: no
 * file was left behind. Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const { context, page } = await openAs(browser, "admin", "clean-up");
  try {
    const query = new URLSearchParams({ q: namePrefix, perPage: "100" });
    await showPage(page, `${LIST}?${query}`);
    const mine = bodyRows(page).filter({ hasText: namePrefix });
    while ((await mine.count()) > 0) {
      const before = await mine.count();
      await mine
        .first()
        .getByRole("button", { name: /^Delete / })
        .click();
      await confirmDelete(page);
      await expect(mine).toHaveCount(before - 1);
    }
    expect(await guardiansNamed(namePrefix)).toEqual([]);
    const stored = existsSync(UPLOAD_DIR) ? await readdir(UPLOAD_DIR) : [];
    expect(stored.sort()).toEqual((await allStorageKeys()).sort());
  } finally {
    await context.close();
  }
}
