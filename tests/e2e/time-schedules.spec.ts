// A-12 Time Schedule (PRD §4.3), run as the admin against the TEST database.
// A slot has no name to mark it as test data, so the tests work in a
// two-hour window of the evening that holds no slot when they start
// (10:00-11:59 PM, or an earlier free one). Every slot in that window is
// theirs; they never edit or delete a slot outside it, and delete their own
// through the UI at the end. The database is only read (test-db.ts).
import { createHash } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectPath,
  fieldError,
  HOME,
  LOGIN_PAGE,
  signInViaApi,
  test,
  type Role,
} from "./support";
import { timeSlots, type TimeSlotRecord } from "./test-db";

const PATH = "/admin/academic/time-schedules";
const ALL = `${PATH}?perPage=100`;

type SlotType = TimeSlotRecord["type"];
const TYPE_LABEL: Record<SlotType, string> = { CLASS: "Class", EXAM: "Exam" };

// The first hour of the window; set before the first test.
let windowStart = -1;
const WINDOW_STARTS = [22, 20, 18, 16, 4, 2];

/** "HH:MM" at `hour` hours and `minute` minutes into the window. */
const at = (hour: number, minute: number) =>
  `${String(windowStart + hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

/** "22:00" → "10:00 PM", written out here rather than taken from the app. */
function clock(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

const minutes = (time: string) => {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
};

type Times = { type: SlotType; start: string; end: string };
const slotName = ({ type, start, end }: Times) =>
  `${TYPE_LABEL[type]} slot ${clock(start)} – ${clock(end)}`;

/** This run's slots: every slot inside the window. */
async function mine(): Promise<TimeSlotRecord[]> {
  const from = windowStart * 60;
  return (await timeSlots()).filter(
    (slot) =>
      minutes(slot.startTime) >= from && minutes(slot.endTime) <= from + 120,
  );
}

const heading = (page: Page) =>
  page.getByRole("heading", {
    level: 2,
    name: /^(Add|Edit) Time Schedule$/,
  });
const typeSelect = (page: Page) => page.locator("#type");
const statusSelect = (page: Page) => page.locator("#status");
const startInput = (page: Page) => page.locator("#startTime");
const endInput = (page: Page) => page.locator("#endTime");
const submit = (page: Page) =>
  page.getByRole("button", { name: "Submit", exact: true });
const update = (page: Page) =>
  page.getByRole("button", { name: "Update", exact: true });
const cancel = (page: Page) =>
  page.getByRole("button", { name: "Cancel", exact: true });
const table = (page: Page) =>
  page.getByRole("table", { name: "Time Schedule", exact: true });
const row = (page: Page, slot: Times) =>
  table(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("button", {
        name: `Edit ${slotName(slot)}`,
        exact: true,
      }),
    });
const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();

async function open(page: Page, path = ALL): Promise<void> {
  await signInViaApi(page, ACCOUNTS.admin);
  await page.goto(path);
  await expect(heading(page)).toBeVisible();
}

async function fill(
  page: Page,
  { type, start, end }: Times,
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  await typeSelect(page).selectOption({ label: TYPE_LABEL[type] });
  await statusSelect(page).selectOption({ label: status });
  await startInput(page).fill(start);
  await endInput(page).fill(end);
}

async function add(
  page: Page,
  slot: Times,
  status: "Active" | "Inactive" = "Active",
): Promise<void> {
  await fill(page, slot, status);
  await submit(page).click();
  await expect(row(page, slot)).toBeVisible();
  await expect(startInput(page)).toHaveValue("");
}

async function confirmDelete(page: Page): Promise<void> {
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this time schedule?",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function deleteRow(page: Page, slot: Times): Promise<void> {
  await row(page, slot)
    .getByRole("button", { name: `Delete ${slotName(slot)}`, exact: true })
    .click();
  await confirmDelete(page);
  await expect(row(page, slot)).toHaveCount(0);
}

/** The visible rows' Type, Start Time and End Time, top to bottom. */
function shownRows(page: Page): Promise<string[]> {
  return table(page)
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((tr) =>
        Array.from(tr.querySelectorAll("th, td"))
          .slice(1, 4)
          .map((cell) => cell.textContent?.trim() ?? "")
          .join(" | "),
      ),
    );
}

test.describe("Time Schedule page", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    const saved = await timeSlots();
    const free = WINDOW_STARTS.find((hour) =>
      saved.every(
        (slot) =>
          minutes(slot.endTime) <= hour * 60 ||
          minutes(slot.startTime) >= (hour + 2) * 60,
      ),
    );
    if (free === undefined) {
      throw new Error("No free two-hour window for test slots in school_test");
    }
    windowStart = free;
  });

  test.afterAll(async ({ browser }) => {
    if (windowStart >= 0) await cleanUp(browser);
  });

  // The slots the tests make, in the window's first hours.
  const classA = (): Times => ({
    type: "CLASS",
    start: at(0, 0),
    end: at(0, 30),
  });
  const classB = (): Times => ({
    type: "CLASS",
    start: at(0, 30),
    end: at(1, 0),
  });
  const examOverlap = (): Times => ({
    type: "EXAM",
    start: at(0, 15),
    end: at(0, 45),
  });
  const examOff = (): Times => ({
    type: "EXAM",
    start: at(1, 0),
    end: at(1, 30),
  });

  test("matches the design: title, breadcrumb, form, table, sidebar", async ({
    page,
  }) => {
    await open(page, PATH);
    await expect(
      page.getByRole("heading", { level: 1, name: "Time Schedule" }),
    ).toBeVisible();
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link")).toHaveText(["Home"]);
    await expect(
      breadcrumb.getByText("Time Schedule", { exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await expect(heading(page)).toHaveText("Add Time Schedule");
    await expect(page.locator("label[for=type]")).toHaveText("Type*");
    await expect(page.locator("label[for=status]")).toHaveText("Status*");
    await expect(page.locator("label[for=startTime]")).toHaveText(
      "Start Time*",
    );
    await expect(page.locator("label[for=endTime]")).toHaveText("End Time*");
    await expect(typeSelect(page).locator("option")).toHaveText([
      "Class",
      "Exam",
    ]);
    await expect(typeSelect(page)).toHaveValue("CLASS");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(startInput(page)).toHaveAttribute("type", "time");
    await expect(endInput(page)).toHaveAttribute("type", "time");
    await expect(startInput(page)).toHaveValue("");
    await expect(submit(page)).toBeVisible();
    await expect(cancel(page)).toHaveCount(0);

    await expect(table(page).getByRole("columnheader")).toHaveText([
      "Sr No",
      "Type",
      "Start Time",
      "End Time",
      "Status",
      "Action",
    ]);
    await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(
      nav.getByRole("link", { name: "Time schedule", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("missing and backwards times show their messages and send nothing", async ({
    page,
  }) => {
    await open(page);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.headers()["next-action"]) {
        posts.push(request.url());
      }
    });

    await submit(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      "Start Time is required",
    );
    await expect(fieldError(page, "endTime")).toHaveText(
      "End Time is required",
    );
    await expect(startInput(page)).toBeFocused();

    for (const [start, end] of [
      [at(0, 0), at(0, 0)], // ends as it starts
      [at(0, 30), at(0, 0)], // ends before it starts
    ] as const) {
      await startInput(page).fill(start);
      await endInput(page).fill(end);
      await submit(page).click();
      await expect(fieldError(page, "startTime")).toHaveCount(0);
      await expect(fieldError(page, "endTime")).toHaveText(
        "End Time must be later than Start Time",
      );
      await expect(endInput(page)).toBeFocused();
    }

    await endInput(page).fill("");
    await submit(page).click();
    await expect(fieldError(page, "endTime")).toHaveText(
      "End Time is required",
    );
    expect(posts).toEqual([]);
    expect(await mine()).toEqual([]);
  });

  test("adds back-to-back Class slots with a toast; times read 12-hour", async ({
    page,
  }) => {
    await open(page);
    await fill(page, classA());
    await submit(page).click();
    await expect(
      toast(page, "Time schedule created successfully"),
    ).toBeVisible();
    const cells = row(page, classA()).locator("th, td");
    await expect(cells).toHaveText([
      /^\d+$/,
      "Class",
      clock(classA().start),
      clock(classA().end),
      "Active",
      "",
    ]);
    // The form starts again: Class, Active, no times, focus on Type.
    await expect(typeSelect(page)).toHaveValue("CLASS");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(startInput(page)).toHaveValue("");
    await expect(endInput(page)).toHaveValue("");
    await expect(typeSelect(page)).toBeFocused();

    // Starts as the first one ends: allowed.
    await add(page, classB());
    await page.reload();
    await expect(row(page, classA())).toBeVisible();
    await expect(row(page, classB())).toBeVisible();
    expect(await mine()).toEqual([
      expect.objectContaining({
        type: "CLASS",
        startTime: classA().start,
        endTime: classA().end,
        status: "ACTIVE",
      }),
      expect.objectContaining({
        type: "CLASS",
        startTime: classB().start,
        endTime: classB().end,
        status: "ACTIVE",
      }),
    ]);
  });

  test("refuses an overlap or a copy within a type; inactive slots count; another type may share times (BR-A5)", async ({
    page,
  }) => {
    await open(page);
    const before = await mine();

    await fill(page, { type: "CLASS", start: at(0, 15), end: at(0, 45) });
    await submit(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      `This overlaps the ${slotName(classA())}`,
    );
    await expect(startInput(page)).toBeFocused();

    await fill(page, classA());
    await submit(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      "This time slot already exists",
    );
    expect(await mine()).toEqual(before);

    // The same times as an Exam slot: allowed.
    await add(page, examOverlap());
    await expect(row(page, examOverlap()).locator("td").nth(1)).toHaveText(
      "Exam",
    );

    // An inactive slot still holds its times.
    await add(page, examOff(), "Inactive");
    await expect(row(page, examOff()).getByText("Inactive")).toBeVisible();
    await fill(page, { type: "EXAM", start: at(1, 15), end: at(1, 45) });
    await submit(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      `This overlaps the ${slotName(examOff())}`,
    );
    await page.reload();
    expect(await mine()).toHaveLength(before.length + 2);
  });

  test("lists Class slots first, then Exam slots, each by start time", async ({
    page,
  }) => {
    await open(page);
    const rank = (type: SlotType) => (type === "CLASS" ? 0 : 1);
    const expected = (await timeSlots())
      .sort(
        (a, b) =>
          rank(a.type) - rank(b.type) ||
          minutes(a.startTime) - minutes(b.startTime) ||
          minutes(a.endTime) - minutes(b.endTime) ||
          a.id - b.id,
      )
      .map(
        (slot) =>
          `${TYPE_LABEL[slot.type]} | ${clock(slot.startTime)} | ${clock(slot.endTime)}`,
      );
    expect(await shownRows(page)).toEqual(expected);
  });

  test("edits a slot in the left form; a clash is refused; Cancel discards", async ({
    page,
  }) => {
    await open(page);
    const [savedA] = (await mine()).filter(
      (slot) => slot.startTime === classA().start && slot.type === "CLASS",
    );
    await row(page, classA())
      .getByRole("button", { name: `Edit ${slotName(classA())}`, exact: true })
      .click();
    await expect(heading(page)).toHaveText("Edit Time Schedule");
    await expect(typeSelect(page)).toHaveValue("CLASS");
    await expect(statusSelect(page)).toHaveValue("ACTIVE");
    await expect(startInput(page)).toHaveValue(classA().start);
    await expect(endInput(page)).toHaveValue(classA().end);
    await expect(typeSelect(page)).toBeFocused();
    await expect(row(page, classA())).toHaveAttribute("aria-current", "true");
    await expect(cancel(page)).toBeVisible();

    // Unchanged: it doesn't clash with itself.
    await update(page).click();
    await expect(
      toast(page, "Time schedule updated successfully"),
    ).toBeVisible();
    await expect(heading(page)).toHaveText("Add Time Schedule");
    await expect(row(page, classA())).not.toHaveAttribute("aria-current");

    // Onto the next slot, or across it: refused.
    await row(page, classA())
      .getByRole("button", { name: `Edit ${slotName(classA())}`, exact: true })
      .click();
    await startInput(page).fill(classB().start);
    await endInput(page).fill(classB().end);
    await update(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      "This time slot already exists",
    );
    await startInput(page).fill(at(0, 20));
    await endInput(page).fill(at(0, 40));
    await update(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      `This overlaps the ${slotName(classB())}`,
    );
    expect((await mine()).find((slot) => slot.id === savedA?.id)).toEqual(
      savedA,
    );

    // Shorter and inactive: saved.
    const shorter: Times = { ...classA(), end: at(0, 25) };
    await startInput(page).fill(shorter.start);
    await endInput(page).fill(shorter.end);
    await statusSelect(page).selectOption({ label: "Inactive" });
    await update(page).click();
    await expect(
      toast(page, "Time schedule updated successfully"),
    ).toBeVisible();
    await expect(row(page, shorter).getByText("Inactive")).toBeVisible();

    // A new type must fit among that type's slots.
    await row(page, examOverlap())
      .getByRole("button", {
        name: `Edit ${slotName(examOverlap())}`,
        exact: true,
      })
      .click();
    await typeSelect(page).selectOption({ label: "Class" });
    await update(page).click();
    await expect(fieldError(page, "startTime")).toHaveText(
      `This overlaps the ${slotName(shorter)}`,
    );

    // Cancel throws the changes away.
    await cancel(page).click();
    await expect(heading(page)).toHaveText("Add Time Schedule");
    await expect(startInput(page)).toHaveValue("");
    await page.reload();
    await expect(row(page, examOverlap())).toBeVisible();
    expect((await mine()).find((slot) => slot.id === savedA?.id)).toEqual({
      ...savedA,
      endTime: shorter.end,
      status: "INACTIVE",
    });
  });

  test("asks before deleting: Cancel and Esc keep the slot, Delete removes it", async ({
    page,
  }) => {
    await open(page);
    const button = row(page, classB()).getByRole("button", {
      name: `Delete ${slotName(classB())}`,
      exact: true,
    });
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this time schedule?",
    });

    await button.click();
    await expect(dialog).toContainText(
      `“${slotName(classB())}” will be deleted.`,
    );
    await expect(dialog).toContainText("This cannot be undone.");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await button.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(row(page, classB())).toBeVisible();

    await deleteRow(page, classB());
    await expect(
      toast(page, "Time schedule deleted successfully"),
    ).toBeVisible();
    await page.reload();
    await expect(row(page, classB())).toHaveCount(0);
    expect(
      (await mine()).filter((slot) => slot.startTime === classB().start),
    ).toEqual([]);
  });

  test("a slot deleted in another tab can't be updated or deleted again", async ({
    page,
    context,
  }) => {
    await open(page);
    const g1: Times = { type: "EXAM", start: at(1, 30), end: at(1, 35) };
    const g2: Times = { type: "EXAM", start: at(1, 35), end: at(1, 40) };
    await add(page, g1);
    await add(page, g2);

    await row(page, g1)
      .getByRole("button", { name: `Edit ${slotName(g1)}`, exact: true })
      .click();
    const other = await context.newPage();
    await other.goto(ALL);
    await deleteRow(other, g1);

    await statusSelect(page).selectOption({ label: "Inactive" });
    await update(page).click();
    await expect(
      toast(page, "This time schedule no longer exists"),
    ).toBeVisible();
    await expect(heading(page)).toHaveText("Add Time Schedule");
    await expect(row(page, g1)).toHaveCount(0);

    await row(page, g2)
      .getByRole("button", { name: `Delete ${slotName(g2)}`, exact: true })
      .click();
    await deleteRow(other, g2);
    await confirmDelete(page);
    await expect(
      toast(page, "This time schedule no longer exists"),
    ).toBeVisible();
    await expect(row(page, g2)).toHaveCount(0);
    await other.close();
  });

  test("pages through the list: Sr No runs on; page size and refresh keep the place", async ({
    page,
  }) => {
    await open(page);
    // Five-minute Class slots in the window's second hour, as many as needed.
    const missing = Math.max(0, 12 - (await timeSlots()).length);
    for (let i = 0; i < missing; i += 1) {
      await add(page, {
        type: "CLASS",
        start: at(1, i * 5),
        end: i === 11 ? at(1, 59) : at(1, i * 5 + 5),
      });
    }
    const total = (await timeSlots()).length;
    expect(total).toBeGreaterThan(10);

    await page.goto(PATH);
    const rows = table(page).getByRole("row");
    const serial = (index: number) => rows.nth(index).locator("td").first();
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

test.describe("Time Schedule page access", () => {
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
    await expect(heading(page)).toHaveText("Add Time Schedule");
  });

  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role} is sent to their own dashboard`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      const response = await page.request.get(PATH, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(await response.text()).not.toContain("Add Time Schedule");
      await page.goto(PATH);
      await expectPath(page, HOME[role].path);
    });
  }
});

/**
 * Deletes this run's slots (those in the window) through the UI, then
 * checks that none is left. Runs even when a test failed.
 */
async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256")
    .update(`${process.env.E2E_RUN_ID}|time-schedules`)
    .digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto(ALL);
    for (const slot of await mine()) {
      await deleteRow(page, {
        type: slot.type,
        start: slot.startTime,
        end: slot.endTime,
      });
    }
    expect(await mine()).toEqual([]);
  } finally {
    await context.close();
  }
}
