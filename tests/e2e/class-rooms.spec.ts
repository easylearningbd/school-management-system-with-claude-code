// A-13 Class Room (PRD §4.3), run as the admin against the TEST database.
// Every room it makes has a Room No "ZZ Test <run id> …"; it never edits or
// deletes anything else, and deletes its own rooms through the UI at the end.
// The database is only read (test-db.ts).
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
import { classRoomCount, classRoomsNamed } from "./test-db";

const PATH = "/admin/academic/class-rooms";
const ALL = `${PATH}?perPage=100`;

const prefix = `ZZ Test ${process.env.E2E_RUN_ID}`;
/** A Room No of this run; Room No holds at most 20 characters. */
const room = (suffix: string) => {
  const roomNo = `${prefix} ${suffix}`;
  if (roomNo.length > 20) throw new Error(`"${roomNo}" is too long`);
  return roomNo;
};

const heading = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^(Add|Edit) Class Room$/ });
const roomNoInput = (page: Page) => page.locator("#roomNo");
const capacityInput = (page: Page) => page.locator("#capacity");
const statusSelect = (page: Page) => page.locator("#status");
const submit = (page: Page) =>
  page.getByRole("button", { name: "Submit", exact: true });
const update = (page: Page) =>
  page.getByRole("button", { name: "Update", exact: true });
const table = (page: Page) =>
  page.getByRole("table", { name: "Class Room", exact: true });
const row = (page: Page, roomNo: string) =>
  table(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", { name: roomNo, exact: true }),
    });
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const saved = (suffix = "") => classRoomsNamed(`${prefix}${suffix}`);

async function open(page: Page, path = ALL): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await page.goto(path);
  await expect(heading(page)).toBeVisible();
}

async function add(
  page: Page,
  roomNo: string,
  capacity = "40",
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  await roomNoInput(page).fill(roomNo);
  await capacityInput(page).fill(capacity);
  await statusSelect(page).selectOption({ label: status });
  await submit(page).click();
  await expect(row(page, roomNo)).toBeVisible();
  await expect(roomNoInput(page)).toHaveValue("");
}

async function confirmDelete(page: Page): Promise<void> {
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this class room?",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function deleteRow(page: Page, roomNo: string): Promise<void> {
  await row(page, roomNo)
    .getByRole("button", { name: `Delete Room ${roomNo}` })
    .click();
  await confirmDelete(page);
  await expect(row(page, roomNo)).toHaveCount(0);
}

test.describe("Class Room page", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("matches the design: title, breadcrumb, form, table, sidebar", async ({
    page,
  }) => {
    await open(page, PATH);
    await expect(
      page.getByRole("heading", { level: 1, name: "Class Room" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Class Room", { exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await expect(heading(page)).toHaveText("Add Class Room");
    await expect(page.locator("label[for=roomNo]")).toHaveText("Room No*");
    await expect(page.locator("label[for=capacity]")).toHaveText("Capacity*");
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(roomNoInput(page)).toHaveAttribute(
      "placeholder",
      "Enter Room No",
    );
    await expect(capacityInput(page)).toHaveAttribute(
      "placeholder",
      "Enter Capacity",
    );
    // A number keypad on phones; letters can still be typed and are refused.
    await expect(capacityInput(page)).toHaveAttribute("inputmode", "numeric");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(submit(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);

    await expect(table(page).getByRole("columnheader")).toHaveText([
      "Sr No",
      "Room No",
      "Capacity",
      "Status",
      "Action",
    ]);
    await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("link", { name: "Class rooms", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("adds an Active and an Inactive room, each with a toast", async ({
    page,
  }) => {
    await open(page);
    await roomNoInput(page).fill(room("A"));
    await capacityInput(page).fill("45");
    await submit(page).click();
    await expect(toast(page, "Class room created successfully")).toBeVisible();
    await expect(row(page, room("A")).getByRole("cell").nth(1)).toHaveText(
      "45",
    );
    await expect(row(page, room("A")).getByText("Active")).toBeVisible();
    await expect(roomNoInput(page)).toHaveValue("");
    await expect(capacityInput(page)).toHaveValue("");
    await expect(roomNoInput(page)).toBeFocused();

    await add(page, room("B"), "35", "Inactive");
    await expect(row(page, room("B")).getByText("Inactive")).toBeVisible();

    // Oldest first: the new rooms are at the end.
    await expect(table(page).getByRole("rowheader").last()).toHaveText(
      room("B"),
    );
    await page.reload();
    expect(await saved()).toEqual([
      expect.objectContaining({
        roomNo: room("A"),
        capacity: 45,
        status: "ACTIVE",
      }),
      expect.objectContaining({
        roomNo: room("B"),
        capacity: 35,
        status: "INACTIVE",
      }),
    ]);
  });

  test("checks Room No and Capacity; only whole numbers from 1 to 1000", async ({
    page,
  }) => {
    await open(page);
    const actions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        actions.push(request.url());
      }
    });
    const before = await saved();

    await submit(page).click();
    await expect(fieldError(page, "roomNo")).toHaveText("Room No is required");
    await expect(fieldError(page, "capacity")).toHaveText(
      "Capacity is required",
    );
    await expect(roomNoInput(page)).toBeFocused();

    await roomNoInput(page).fill("x".repeat(21));
    await submit(page).click();
    await expect(fieldError(page, "roomNo")).toHaveText(
      "Room No must be 20 characters or less",
    );
    for (const [value, message] of [
      ["0", "Capacity must be between 1 and 1000"],
      ["-5", "Capacity must be between 1 and 1000"],
      ["1001", "Capacity must be between 1 and 1000"],
      ["1.5", "Capacity must be a whole number"],
      ["abc", "Capacity must be a whole number"],
      ["   ", "Capacity is required"],
    ] as const) {
      await capacityInput(page).fill(value);
      await submit(page).click();
      await expect(fieldError(page, "capacity")).toHaveText(message);
      await expect(capacityInput(page)).toHaveAttribute("aria-invalid", "true");
    }
    expect(actions).toEqual([]);
    expect(await saved()).toEqual(before);

    // The limits themselves are fine.
    await add(page, room("Min"), "1");
    await add(page, room("Max"), "1000");
    expect(await saved(" M")).toMatchObject([
      { roomNo: room("Min"), capacity: 1 },
      { roomNo: room("Max"), capacity: 1000 },
    ]);

    // Duplicates are found by the server: other case, extra spaces.
    for (const value of [
      room("A").toLowerCase(),
      `  ${room("A").replaceAll(" ", "   ")}  `,
    ]) {
      await roomNoInput(page).fill(value);
      await capacityInput(page).fill("30");
      await submit(page).click();
      await expect(fieldError(page, "roomNo")).toHaveText(
        "A class room with this Room No already exists",
      );
      await expect(roomNoInput(page)).toBeFocused();
    }
    expect(actions).toHaveLength(4);
    await page.reload();
    expect(await saved(" A")).toHaveLength(1);
  });

  test("shows a spinner while saving and sends the form only once", async ({
    page,
  }) => {
    await open(page);
    let posts = 0;
    await page.route(
      (url) => url.pathname === PATH,
      async (route) => {
        if (route.request().method() === "POST") {
          posts += 1;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        await route.continue();
      },
    );
    await roomNoInput(page).fill(room("S"));
    await capacityInput(page).fill("20");
    const button = page
      .getByRole("form", { name: "Add Class Room" })
      .locator("button[type=submit]");
    await button.click();
    await expect(button).toHaveText("Submitting…");
    await expect(button).toBeDisabled();
    await capacityInput(page).press("Enter");
    await expect(row(page, room("S"))).toBeVisible();
    await expect(button).toHaveText("Submit");
    expect(posts).toBe(1);
    expect(await saved(" S")).toHaveLength(1);
  });

  test("edits a room in the left form; Cancel discards the changes", async ({
    page,
  }) => {
    await open(page);
    const [roomA] = await saved(" A");
    await row(page, room("A"))
      .getByRole("button", { name: `Edit Room ${room("A")}` })
      .click();
    await expect(heading(page)).toHaveText("Edit Class Room");
    await expect(roomNoInput(page)).toHaveValue(room("A"));
    await expect(roomNoInput(page)).toBeFocused();
    await expect(capacityInput(page)).toHaveValue("45");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(row(page, room("A"))).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();

    // Another room's Room No is refused.
    await roomNoInput(page).fill(room("B").toUpperCase());
    await update(page).click();
    await expect(fieldError(page, "roomNo")).toHaveText(
      "A class room with this Room No already exists",
    );
    expect(await saved(" A")).toEqual([roomA]);

    // Its own Room No, with a new capacity and status, is saved.
    await roomNoInput(page).fill(room("A"));
    await capacityInput(page).fill("50");
    await statusSelect(page).selectOption({ label: "Inactive" });
    await update(page).click();
    await expect(toast(page, "Class room updated successfully")).toBeVisible();
    await expect(heading(page)).toHaveText("Add Class Room");
    await expect(roomNoInput(page)).toHaveValue("");
    await expect(row(page, room("A")).getByRole("cell").nth(1)).toHaveText(
      "50",
    );
    await expect(row(page, room("A")).getByText("Inactive")).toBeVisible();
    await expect(row(page, room("A"))).not.toHaveAttribute("aria-current");

    // Cancel throws the changes away.
    await row(page, room("B"))
      .getByRole("button", { name: `Edit Room ${room("B")}` })
      .click();
    await capacityInput(page).fill("99");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(heading(page)).toHaveText("Add Class Room");
    await expect(capacityInput(page)).toHaveValue("");

    await page.reload();
    await expect(row(page, room("B")).getByRole("cell").nth(1)).toHaveText(
      "35",
    );
    expect(await saved(" A")).toEqual([
      { id: roomA?.id, roomNo: room("A"), capacity: 50, status: "INACTIVE" },
    ]);
  });

  test("asks before deleting: Cancel and Esc keep the room, Delete removes it", async ({
    page,
  }) => {
    await open(page);
    await add(page, room("D"));
    const button = row(page, room("D")).getByRole("button", {
      name: `Delete Room ${room("D")}`,
    });
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this class room?",
    });

    await button.click();
    await expect(dialog).toContainText(`“Room ${room("D")}” will be deleted.`);
    await expect(dialog).toContainText("This cannot be undone.");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await button.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await saved(" D")).toHaveLength(1);

    await deleteRow(page, room("D"));
    await expect(toast(page, "Class room deleted successfully")).toBeVisible();
    await page.reload();
    await expect(row(page, room("D"))).toHaveCount(0);
    expect(await saved(" D")).toEqual([]);
  });

  test("a room deleted in another tab can't be updated or deleted again", async ({
    page,
    context,
  }) => {
    await open(page);
    await add(page, room("G1"));
    await add(page, room("G2"));

    await row(page, room("G1"))
      .getByRole("button", { name: `Edit Room ${room("G1")}` })
      .click();
    const other = await context.newPage();
    await other.goto(ALL);
    await deleteRow(other, room("G1"));

    await capacityInput(page).fill("12");
    await update(page).click();
    await expect(toast(page, "This class room no longer exists")).toBeVisible();
    await expect(heading(page)).toHaveText("Add Class Room");
    await expect(row(page, room("G1"))).toHaveCount(0);

    await row(page, room("G2"))
      .getByRole("button", { name: `Delete Room ${room("G2")}` })
      .click();
    await deleteRow(other, room("G2"));
    await confirmDelete(page);
    await expect(toast(page, "This class room no longer exists")).toBeVisible();
    await expect(row(page, room("G2"))).toHaveCount(0);
    await other.close();
    expect(await saved(" G")).toEqual([]);
  });

  test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await open(page);
    const missing = Math.max(0, 12 - (await classRoomCount()));
    for (let i = 1; i <= missing; i += 1) {
      await add(page, room(`P${String(i).padStart(2, "0")}`));
    }
    const total = await classRoomCount();
    expect(total).toBeGreaterThan(10);

    await page.goto(PATH);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).getByRole("cell").first();
    await expect(rows).toHaveCount(11);
    await expect(serial(1)).toHaveText("1");
    await expect(serial(10)).toHaveText("10");

    await page.getByRole("link", { name: "Next page" }).click();
    await expectPath(page, `${PATH}?page=2`);
    await expect(serial(1)).toHaveText("11");
    await page.reload();
    await expectPath(page, `${PATH}?page=2`);
    await expect(serial(1)).toHaveText("11");

    await page
      .getByRole("combobox", { name: "Rows per page" })
      .selectOption("25");
    await expectPath(page, `${PATH}?perPage=25`);
    await expect(rows).toHaveCount(Math.min(total, 25) + 1);
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveValue("25");
  });
});

test.describe("Class Room page access", () => {
  test("signed out: the staff login, then back to the page", async ({
    page,
  }) => {
    await page.goto(PATH);
    await expectPath(
      page,
      `${LOGIN_PAGE.admin}?callbackUrl=${encodeURIComponent(PATH)}`,
    );
    await page.locator("#email").fill(ACCOUNTS.admin.email);
    await page.locator("#password").fill(ACCOUNTS.admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectPath(page, PATH);
    await expect(heading(page)).toHaveText("Add Class Room");
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      const response = await page.request.get(PATH, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(await response.text()).not.toContain("Add Class Room");
      await page.goto(PATH);
      await expectPath(page, HOME[role].path);
    });
  }
});

/**
 * Deletes this run's rooms through the UI, then checks that none is left.
 * Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${prefix}|class-rooms`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    await showPage(page, ALL);
    const mine = table(page)
      .getByRole("rowheader")
      .filter({ hasText: new RegExp(`^${prefix} `) });
    while ((await mine.count()) > 0) {
      const before = await mine.count();
      const roomNo = (await mine.first().textContent()) ?? "";
      await row(page, roomNo)
        .getByRole("button", { name: `Delete Room ${roomNo}` })
        .click();
      await confirmDelete(page);
      await expect(mine).toHaveCount(before - 1);
    }
    expect(await saved()).toEqual([]);
  } finally {
    await context.close();
  }
}
