// A-14/A-15 Class Routine (admin), T-04/T-05 (teacher) and S-03 (student),
// PRD §4, run against the TEST database. Its records are this run's only: a
// class "ZZ Test RT<run> Class" with sections Sec A and Sec B, two shifts,
// subjects coded "ZZ-RT<RUN>-…", rooms "ZZ-R1-<run>" and "ZZ-R2-<run>", a
// department, a designation, two staff teachers, Subject Assign for both
// sections, a guardian and a student in Sec A. The time slots are the test
// database's own Class slots, only read; a period whose Room is left empty
// may get an existing room (auto-assign), which only points at it. Everything
// is deleted through the UI at the end, periods first; the database is only
// read (test-db.ts). It runs after the other specs (playwright.config.ts).
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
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
  allClassRooms,
  classRoomsNamed,
  guardiansNamed,
  recordsNamed,
  roomsBusyAt,
  routinePeriodsOf,
  staffCoded,
  studentsAdmitted,
  subjectAssignsOf,
  subjectsCoded,
  timeSlots,
  type NameStatusTableName,
  type TimeSlotRecord,
} from "./test-db";

const CALENDAR = {
  admin: "/admin/routines/class-routine",
  teacher: "/teacher/routines/class-routine",
};
const STUDENT_PAGE = "/dashboard/class-routine";
const CLASSES = "/admin/academic/classes";
const SECTIONS = "/admin/academic/sections";
const SHIFTS = "/admin/academic/shifts";
const SETUPS = "/admin/academic/class-setup";
const SUBJECTS = "/admin/academic/subjects";
const ROOMS = "/admin/academic/class-rooms";
const ASSIGNS = "/admin/academic/subject-assign";
const DEPARTMENTS = "/admin/staff/departments";
const DESIGNATIONS = "/admin/staff/designations";
const STAFF = "/admin/staff";
const STUDENTS = "/admin/students";
const GUARDIANS = "/admin/guardians";

const RUN = process.env.E2E_RUN_ID ?? "";
const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test RT${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
const CLASS = named("Class");
const SEC_A = named("Sec A");
const SEC_B = named("Sec B");
const SHIFT = named("Shift");
const SHIFT_2 = named("Shift 2");
const DEPT = named("Dept");
const DESIG = named("Desig");
const CODE = `ZZ-RT${RUN_UPPER}`;
const SUB_1 = { code: `${CODE}-1`, name: named("Sub 1") };
const SUB_2 = { code: `${CODE}-2`, name: named("Sub 2") };
const ROOM_1 = `ZZ-R1-${RUN}`;
const ROOM_2 = `ZZ-R2-${RUN}`;

// Six digits of this run, so its phone numbers are its own.
const RUN_DIGITS = String(
  parseInt(createHash("sha256").update(RUN).digest("hex").slice(0, 8), 16) %
    1_000_000,
).padStart(6, "0");
const phone = (area: string, n: number) =>
  `${area} ${RUN_DIGITS} ${String(n).padStart(2, "0")}`;
const password = (n: number) => `Pw${randomBytes(9).toString("hex")}${n}`;

const STAFF_CODE = /^ZZR-\d{3}-/;
const teacher = (n: 1 | 2) => ({
  code: `ZZR-00${n}-${RUN_UPPER}`,
  // First name "ZZ Test" + this last name: the account's name is named("Tn").
  lastName: `RT${RUN} T${n}`,
  name: named(`T${n}`),
  email: `zz.rt.${RUN}.t${n}@school.test`,
  phone: phone("002", n),
  password: password(n),
});
const T1 = teacher(1);
const T2 = teacher(2);
const GUARDIAN = { name: named("Guardian"), phone: phone("003", 1) };
const ADMISSION = `ZZR-${RUN_UPPER}`;
const STUDENT = {
  admissionNo: `${ADMISSION}-001`,
  firstName: "Zzroutine",
  lastName: `R${RUN}`,
  email: `zz.rt.${RUN}.student@school.test`,
  password: password(3),
};
const accountOf = (
  role: "teacher" | "student",
  who: { name?: string; email: string; password: string },
): Account => ({
  role,
  name: who.name ?? `${STUDENT.firstName} ${STUDENT.lastName}`,
  email: who.email,
  password: who.password,
});

const DAY = {
  SAT: "Saturday",
  SUN: "Sunday",
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
} as const;
type Day = keyof typeof DAY;

type Slot = TimeSlotRecord & {
  /** "09:00 - 09:59": the calendar's columns and the forms' Time. */
  label: string;
  /** "09:00 – 09:59": the messages. */
  text: string;
  /** "9:00 AM - 9:59 AM": the printable routine's columns. */
  label12: string;
};

const clock12 = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const suffix = hours < 12 ? "AM" : "PM";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${suffix}`;
};

/** The test database's active Class slots, by start time; two at least. */
async function classSlots(): Promise<[Slot, Slot]> {
  const active = (await timeSlots())
    .filter((slot) => slot.type === "CLASS" && slot.status === "ACTIVE")
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((slot) => ({
      ...slot,
      label: `${slot.startTime} - ${slot.endTime}`,
      text: `${slot.startTime} – ${slot.endTime}`,
      label12: `${clock12(slot.startTime)} - ${clock12(slot.endTime)}`,
    }));
  const [first, second] = active;
  if (!first || !second) {
    throw new Error(
      "school_test needs two active Class time slots (Academic ▸ Time Schedule)",
    );
  }
  return [first, second];
}

/** The room an empty Room gets: the first free active room by Room No. */
async function autoRoom(day: Day, slot: Slot): Promise<string> {
  const busy = new Set(await roomsBusyAt(day, slot.id));
  const order = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  const free = (await allClassRooms())
    .filter((room) => room.status === "ACTIVE" && !busy.has(room.roomNo))
    .sort((a, b) => order.compare(a.roomNo, b.roomNo) || a.id - b.id);
  const first = free[0];
  if (!first) throw new Error(`no free room on ${day} at ${slot.label}`);
  return first.roomNo;
}

async function idOf(table: NameStatusTableName, name: string): Promise<number> {
  const found = (await recordsNamed(table, name)).find((r) => r.name === name);
  if (!found) throw new Error(`no ${table} ${name} in school_test`);
  return found.id;
}

/** The calendar of the class and `section` (and `shift`), as a URL. */
async function calendarUrl(
  path: string,
  section: string,
  shift?: string,
): Promise<string> {
  const query = new URLSearchParams({
    class: String(await idOf("class", CLASS)),
    section: String(await idOf("section", section)),
  });
  if (shift) query.set("shift", String(await idOf("shift", shift)));
  return `${path}?${query}`;
}

const toast = (page: Page, message: string) =>
  page.locator("[data-sonner-toast]", { hasText: message }).last();
const field = (page: Page, id: string) => page.locator(`#${id}`);
const submit = (page: Page, text: "Submit" | "Update" = "Submit") =>
  page.getByRole("button", { name: text, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const grid = (page: Page) =>
  page.getByRole("table", { name: /^Class routine of / });
const cards = (page: Page) =>
  grid(page).getByRole("button", { name: /^Edit / });
const dialog = (page: Page, title: "Add" | "Edit") =>
  page.getByRole("dialog", { name: title });

/** A cell of the calendar (or of the student's sheet): day row, slot column. */
async function cellOf(
  page: Page,
  table: Locator,
  day: Day,
  slot: Slot,
  header: "label" | "label12" = "label",
): Promise<Locator> {
  const headers = await table.getByRole("columnheader").allTextContents();
  const column = headers.findIndex((text) =>
    text.trim().startsWith(slot[header]),
  );
  if (column < 1) throw new Error(`no column ${slot[header]}`);
  return table
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", { name: new RegExp(`^${DAY[day]}`) }),
    })
    .getByRole("cell")
    .nth(column - 1);
}

async function confirmIn(page: Page, title: string): Promise<void> {
  const confirm = page.getByRole("alertdialog", { name: title });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(confirm).toBeHidden();
}

/** Adds a period through the calendar's "+" and the Add modal. */
async function addPeriod(
  page: Page,
  day: Day,
  slot: Slot,
  subject: string,
  room?: string,
): Promise<void> {
  await page
    .getByRole("button", { name: `Add a period, ${DAY[day]} ${slot.label}` })
    .click();
  const modal = dialog(page, "Add");
  await expect(modal).toBeVisible();
  await modal.getByLabel("Subject").selectOption({ label: subject });
  if (room) await modal.getByLabel("Room No").selectOption({ label: room });
  await modal.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(toast(page, "Period added successfully")).toBeVisible();
}

/** Drags with the mouse: past dnd-kit's 5 px start, then onto `target`. */
async function drag(page: Page, handle: Locator, target: Locator) {
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("drag: not on screen");
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 12, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 16,
  });
  await page.mouse.up();
}

/** This run's periods, as [section, day, slot id, subject code]. */
async function periods() {
  return (await routinePeriodsOf(prefix)).map((p) => ({
    section: p.sectionName,
    day: p.day,
    slot: p.timeScheduleId,
    subject: p.subjectCode,
    teacher: p.teacherEmail,
    room: p.roomNo,
    shift: p.shiftName,
  }));
}

async function signIn(page: Page, account: Account, to: string) {
  await signInViaApi(page, account);
  await showPage(page, to);
}

/** A browser of its own (own IP for the sign-in limit), signed in as `account`. */
async function openAs(browser: Browser, account: Account, tag: string) {
  const ip = createHash("sha256").update(`${RUN}|routine|${tag}`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1400 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await signInViaApi(page, account);
  return { context, page };
}

// ------------------------------------------------------------------ Set-up

/** Adds a record on a two-panel name + status page (Class, Shift…). */
async function addNameStatus(page: Page, path: string, name: string) {
  await showPage(page, `${path}?perPage=100`);
  await field(page, "name").fill(name);
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name, exact: true }),
  ).toBeVisible();
  await expect(field(page, "name")).toHaveValue("");
}

async function addSubject(page: Page, s: { code: string; name: string }) {
  await showPage(page, `${SUBJECTS}/new`);
  await field(page, "name").fill(s.name);
  await field(page, "code").fill(s.code);
  await field(page, "category").selectOption({ label: "Mandatory" });
  await field(page, "type").selectOption({ label: "Theory" });
  await submit(page).click();
  await expectPath(page, SUBJECTS);
  await expect(toast(page, "Subject created successfully")).toBeVisible();
}

async function addRoom(page: Page, roomNo: string) {
  await showPage(page, `${ROOMS}?perPage=100`);
  await field(page, "roomNo").fill(roomNo);
  await field(page, "capacity").fill("40");
  await submit(page).click();
  await expect(
    page.getByRole("rowheader", { name: roomNo, exact: true }),
  ).toBeVisible();
}

async function addTeacher(page: Page, t: typeof T1) {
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

async function addAssign(page: Page, section: string) {
  await showPage(page, `${ASSIGNS}/new`);
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: section });
  const rows: [typeof SUB_1, typeof T1][] = [
    [SUB_1, T1],
    [SUB_2, T2],
  ];
  for (const [index, [s, t]] of rows.entries()) {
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

async function addStudent(page: Page) {
  await showPage(page, `${GUARDIANS}/new`);
  await field(page, "name").fill(GUARDIAN.name);
  await field(page, "phone").fill(GUARDIAN.phone);
  await submit(page).click();
  await expectPath(page, GUARDIANS);

  await showPage(page, `${STUDENTS}/new`);
  await field(page, "admissionNo").fill(STUDENT.admissionNo);
  await field(page, "rollNo").fill("1");
  await field(page, "firstName").fill(STUDENT.firstName);
  await field(page, "lastName").fill(STUDENT.lastName);
  await field(page, "dateOfBirth").fill("2016-02-03");
  await field(page, "departmentId").selectOption({ label: DEPT });
  await field(page, "classId").selectOption({ label: CLASS });
  await field(page, "sectionId").selectOption({ label: SEC_A });
  await field(page, "shiftId").selectOption({ label: SHIFT });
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
  await field(page, "email").fill(STUDENT.email);
  await page.getByRole("radio", { name: "Custom Password" }).check();
  await field(page, "password").fill(STUDENT.password);
  await field(page, "confirmPassword").fill(STUDENT.password);
  await submit(page).click();
  await expectPath(page, STUDENTS);
  await expect(toast(page, "Student created successfully")).toBeVisible();
}

// ------------------------------------------------------------------ Tests

test.describe("Class Routine", () => {
  test.describe.configure({ mode: "serial" });
  // Tall enough for the whole week: a drag needs both cells on screen.
  test.use({ viewport: { width: 1600, height: 1400 } });

  let S1: Slot;
  let S2: Slot;
  test.beforeAll(async () => {
    [S1, S2] = await classSlots();
  });

  test.afterAll(async ({ browser }) => {
    await cleanUp(browser);
  });

  test("makes its class, sections, shifts, subjects, rooms, teachers, Subject Assign and student", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signIn(page, ACCOUNTS.admin, CLASSES);
    await addNameStatus(page, CLASSES, CLASS);
    await addNameStatus(page, SECTIONS, SEC_A);
    await addNameStatus(page, SECTIONS, SEC_B);
    await addNameStatus(page, SHIFTS, SHIFT);
    await addNameStatus(page, SHIFTS, SHIFT_2);
    await addNameStatus(page, DEPARTMENTS, DEPT);
    await addNameStatus(page, DESIGNATIONS, DESIG);

    await showPage(page, `${SETUPS}/new`);
    await field(page, "classId").selectOption({ label: CLASS });
    await page.getByRole("checkbox", { name: SEC_A, exact: true }).check();
    await page.getByRole("checkbox", { name: SEC_B, exact: true }).check();
    await submit(page).click();
    await expectPath(page, SETUPS);

    await addSubject(page, SUB_1);
    await addSubject(page, SUB_2);
    await addRoom(page, ROOM_1);
    await addRoom(page, ROOM_2);
    await addTeacher(page, T1);
    await addTeacher(page, T2);
    await addAssign(page, SEC_A);
    await addAssign(page, SEC_B);
    await addStudent(page);

    expect(await subjectAssignsOf(prefix)).toHaveLength(2);
    expect(await staffCoded("ZZR-")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ staffCode: T1.code }),
        expect.objectContaining({ staffCode: T2.code }),
      ]),
    );
    expect(await studentsAdmitted(ADMISSION)).toHaveLength(1);
    expect(await periods()).toEqual([]);
  });

  test("the calendar: filters, design, and the modal adds and edits a period (auto room)", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.admin, CALENDAR.admin);
    await expect(
      page.getByRole("heading", { level: 1, name: "Class Routine" }),
    ).toBeVisible();
    await expect(
      page.getByText("Select Class And Section To View The Routine"),
    ).toBeVisible();
    await expect(
      nav(page).getByRole("link", { name: "Class routine", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    // Not built yet: shown, but disabled.
    await expect(
      nav(page).getByRole("link", { name: "Exam routine" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(
      page.getByRole("link", { name: "Add", exact: true }),
    ).toBeVisible();
    for (const name of ["Bulk Update", "Export"]) {
      await expect(page.getByRole("button", { name })).toBeDisabled();
    }

    // The filters pick the class-section.
    const main = page.getByRole("main");
    await main
      .getByLabel("Class", { exact: true })
      .selectOption({ label: CLASS });
    await expect(page).toHaveURL(/[?&]class=\d+/);
    await main
      .getByLabel("Section", { exact: true })
      .selectOption({ label: SEC_A });
    await expect(grid(page)).toBeVisible();
    await expect(grid(page)).toHaveAccessibleName(
      new RegExp(`^Class routine of ${CLASS} \\(${SEC_A}\\), week of `),
    );
    const headers = await grid(page)
      .getByRole("columnheader")
      .allTextContents();
    expect(headers[0]).toBe("Day");
    expect(headers.map((h) => h.trim())).toEqual(
      expect.arrayContaining([S1.label, S2.label]),
    );
    await expect(cards(page)).toHaveCount(0);

    // Add: Day and Time are given, the teacher follows the subject (OQ-18).
    const room = await autoRoom("SUN", S1);
    await page
      .getByRole("button", { name: `Add a period, Sunday ${S1.label}` })
      .click();
    const modal = dialog(page, "Add");
    await expect(modal).toBeVisible();
    await expect(modal.getByLabel("Day")).toHaveValue("Sunday");
    await expect(modal.getByLabel("Time")).toHaveValue(S1.label);
    await modal.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(modal.getByText("Subject is required")).toBeVisible();
    await modal.getByLabel("Subject").selectOption({ label: SUB_1.name });
    await expect(modal.getByLabel("Teacher")).toHaveValue(T1.name);
    await expect(modal.getByLabel("Room No")).toHaveValue("");
    await modal.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(toast(page, "Period added successfully")).toBeVisible();

    const sunday = await cellOf(page, grid(page), "SUN", S1);
    await expect(sunday).toContainText(SUB_1.name);
    await expect(sunday).toContainText(T1.name);
    await expect(sunday).toContainText(`Room No: ${room}`);
    expect(await periods()).toEqual([
      {
        section: SEC_A,
        day: "SUN",
        slot: S1.id,
        subject: SUB_1.code,
        teacher: T1.email,
        room,
        shift: null,
      },
    ]);

    // Edit: another room.
    await sunday.getByRole("button", { name: /^Edit / }).click();
    const edit = dialog(page, "Edit");
    await expect(edit.getByLabel("Subject")).toHaveValue(/\d+/);
    await edit.getByLabel("Room No").selectOption({ label: ROOM_1 });
    await edit.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(edit).toBeHidden();
    await expect(toast(page, "Period updated successfully")).toBeVisible();
    await expect(sunday).toContainText(`Room No: ${ROOM_1}`);
  });

  test("the other section: a busy teacher is refused, a used room is offered as in use", async ({
    page,
  }) => {
    await signIn(
      page,
      ACCOUNTS.admin,
      await calendarUrl(CALENDAR.admin, SEC_B),
    );
    await page
      .getByRole("button", { name: `Add a period, Sunday ${S1.label}` })
      .click();
    const modal = dialog(page, "Add");
    const roomOption = modal
      .getByLabel("Room No")
      .locator("option", { hasText: ROOM_1 });
    await expect(roomOption).toHaveText(`${ROOM_1} (in use)`);
    await expect(roomOption).toBeDisabled();

    await modal.getByLabel("Subject").selectOption({ label: SUB_1.name });
    await modal.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(
      modal.getByText(
        `${T1.name} already has a class on Sunday at ${S1.text} (${CLASS} (${SEC_A})).`,
      ),
    ).toBeVisible();
    await expect(modal).toBeVisible();

    const room = await autoRoom("SUN", S1);
    await modal.getByLabel("Subject").selectOption({ label: SUB_2.name });
    await modal.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(await cellOf(page, grid(page), "SUN", S1)).toContainText(
      `Room No: ${room}`,
    );
  });

  test("moves a period by drag, by keyboard and by Move here; a clash is refused", async ({
    page,
  }) => {
    const sectionA = await calendarUrl(CALENDAR.admin, SEC_A);
    await signIn(page, ACCOUNTS.admin, sectionA);
    const at = (day: Day, slot: Slot) => cellOf(page, grid(page), day, slot);

    // Pointer drag: Sunday → Monday, same slot.
    await drag(
      page,
      (await at("SUN", S1)).getByRole("button", { name: /^Move / }),
      await at("MON", S1),
    );
    await expect(
      (await at("MON", S1)).getByRole("button", { name: /^Edit / }),
    ).toBeVisible();
    await expect(toast(page, "Period moved successfully")).toBeVisible();

    // Keyboard: Space lifts, an arrow picks the next slot, Space drops.
    const handle = (await at("MON", S1)).getByRole("button", {
      name: `Move ${SUB_1.name}, Monday ${S1.label}`,
    });
    // Each step waits for its announcement, as a screen reader user would.
    // The live region keeps only the latest one ("Picked up…" turns at once
    // into "…is over" the card's own slot).
    const region = page.locator('[id^="DndLiveRegion"]');
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(region).toHaveText(
      new RegExp(
        `^(Picked up ${SUB_1.name} on|${SUB_1.name} is over) Monday ${S1.label}\\.$`,
      ),
    );
    // dnd-kit's KeyboardSensor announces the lift first and adds its keydown
    // listener in a setTimeout(0) after it, and React can show the
    // announcement before that timer runs: a key pressed then is lost. A
    // zero-delay timer set now runs after dnd-kit's (timers of equal delay
    // run in the order they were set), so the listener is there.
    await page.evaluate(
      () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    );
    await page.keyboard.press("ArrowRight");
    await expect(region).toHaveText(
      `${SUB_1.name} is over Monday ${S2.label}.`,
    );
    await page.keyboard.press("Space");
    await expect(
      (await at("MON", S2)).getByRole("button", { name: /^Edit / }),
    ).toBeVisible();
    await expect
      .poll(async () => (await periods()).find((p) => p.section === SEC_A))
      .toMatchObject({ day: "MON", slot: S2.id, room: ROOM_1 });

    // A move keeps the room: Sec B's period, now in ROOM_1, can't join it.
    await showPage(page, await calendarUrl(CALENDAR.admin, SEC_B));
    await (await at("SUN", S1)).getByRole("button", { name: /^Edit / }).click();
    const edit = dialog(page, "Edit");
    await edit.getByLabel("Room No").selectOption({ label: ROOM_1 });
    await edit.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(edit).toBeHidden();
    await drag(
      page,
      (await at("SUN", S1)).getByRole("button", { name: /^Move / }),
      await at("MON", S2),
    );
    await expect(
      toast(
        page,
        `Room ${ROOM_1} is already used on Monday at ${S2.text} by ${CLASS} (${SEC_A}).`,
      ),
    ).toBeVisible();
    await expect(
      (await at("SUN", S1)).getByRole("button", { name: /^Edit / }),
    ).toBeVisible();

    // Move here: a click chooses the card; Esc lets go; an empty slot takes it.
    await showPage(page, sectionA);
    const chosen = (await at("MON", S2)).getByRole("button", {
      name: /^Move /,
    });
    await chosen.click();
    const status = page.getByRole("status").filter({ hasText: "Moving" });
    await expect(status).toContainText(`Moving ${SUB_1.name}`);
    await expect(chosen).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(status).toBeHidden();
    await chosen.click();
    await page
      .getByRole("button", {
        name: `Move ${SUB_1.name} to Tuesday ${S1.label}`,
      })
      .click();
    await expect(
      (await at("TUE", S1)).getByRole("button", { name: /^Edit / }),
    ).toBeVisible();

    // A slot the class-section already has refuses the drop (BR-R2).
    await addPeriod(page, "TUE", S2, SUB_2.name);
    await drag(
      page,
      (await at("TUE", S1)).getByRole("button", { name: /^Move / }),
      await at("TUE", S2),
    );
    await expect(
      toast(
        page,
        `${CLASS} (${SEC_A}) already has ${SUB_2.name} on Tuesday at ${S2.text}.`,
      ),
    ).toBeVisible();

    expect(
      (await periods()).map((p) => [p.section, p.day, p.slot, p.subject]),
    ).toEqual(
      expect.arrayContaining([
        [SEC_A, "TUE", S1.id, SUB_1.code],
        [SEC_A, "TUE", S2.id, SUB_2.code],
        [SEC_B, "SUN", S1.id, SUB_2.code],
      ]),
    );
    expect(await periods()).toHaveLength(3);
  });

  test("the Add page: a time the class has is refused; days of periods are added; shifts filter the calendar", async ({
    page,
  }) => {
    const sectionA = await calendarUrl(CALENDAR.admin, SEC_A);
    await signIn(page, ACCOUNTS.admin, sectionA);
    await page.getByRole("link", { name: "Add", exact: true }).click();
    await expectPath(
      page,
      `${CALENDAR.admin}/new?${new URL(sectionA, "http://x").searchParams}`,
    );
    await expect(
      nav(page).getByRole("link", { name: "Class routine", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(field(page, "classId")).toHaveValue(
      String(await idOf("class", CLASS)),
    );
    await expect(field(page, "sectionId")).toHaveValue(
      String(await idOf("section", SEC_A)),
    );

    await field(page, "shiftId").selectOption({ label: SHIFT_2 });
    await field(page, "day").selectOption({ label: "Tuesday" });
    const addRow = page.getByRole("button", {
      name: "Add a period",
      exact: true,
    });
    await addRow.click();
    await field(page, "rows-0-subjectId").selectOption({ label: SUB_1.name });
    await field(page, "rows-0-timeScheduleId").selectOption({
      label: S1.label,
    });
    await submit(page).click();
    await expect(field(page, "rows-0-timeScheduleId-error")).toHaveText(
      `${CLASS} (${SEC_A}) already has ${SUB_1.name} on Tuesday at ${S1.text}.`,
    );

    await field(page, "day").selectOption({ label: "Wednesday" });
    await addRow.click();
    await field(page, "rows-1-subjectId").selectOption({ label: SUB_2.name });
    await field(page, "rows-1-timeScheduleId").selectOption({
      label: S2.label,
    });
    await submit(page).click();
    await expect(
      toast(page, "Class routine saved: 2 periods added"),
    ).toBeVisible();
    await expectPath(page, await calendarUrl(CALENDAR.admin, SEC_A, SHIFT_2));
    // Shift 2's periods and those with no shift.
    await expect(cards(page)).toHaveCount(4);

    await showPage(
      page,
      `${CALENDAR.admin}/new?${new URL(sectionA, "http://x").searchParams}`,
    );
    await field(page, "shiftId").selectOption({ label: SHIFT });
    await field(page, "day").selectOption({ label: "Thursday" });
    await addRow.click();
    await field(page, "rows-0-subjectId").selectOption({ label: SUB_2.name });
    await field(page, "rows-0-timeScheduleId").selectOption({
      label: S1.label,
    });
    await submit(page).click();
    await expect(
      toast(page, "Class routine saved: 1 period added"),
    ).toBeVisible();
    await expectPath(page, await calendarUrl(CALENDAR.admin, SEC_A, SHIFT));
    await expect(cards(page)).toHaveCount(3);
    await expect(await cellOf(page, grid(page), "WED", S1)).not.toContainText(
      SUB_1.name,
    );

    // No shift chosen: every period of the class-section.
    await showPage(page, sectionA);
    await expect(cards(page)).toHaveCount(5);
    expect(
      (await periods())
        .filter((p) => p.section === SEC_A)
        .map((p) => [p.day, p.slot, p.shift]),
    ).toEqual([
      ["TUE", S1.id, null],
      ["TUE", S2.id, null],
      ["WED", S1.id, SHIFT_2],
      ["WED", S2.id, SHIFT_2],
      ["THU", S1.id, SHIFT],
    ]);
  });

  test("a ZZ teacher edits the routine (OQ-3), from Routines ▸ Class routine", async ({
    browser,
  }) => {
    const { context, page } = await openAs(
      browser,
      accountOf("teacher", T1),
      "teacher",
    );
    try {
      await showPage(page, await calendarUrl(CALENDAR.teacher, SEC_A));
      await expect(
        nav(page).getByRole("link", { name: "Class routine", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(nav(page).getByText("My routine")).toHaveCount(0);
      await expect(cards(page)).toHaveCount(5);

      const thursday = await cellOf(page, grid(page), "THU", S1);
      await thursday.getByRole("button", { name: /^Edit / }).click();
      const edit = dialog(page, "Edit");
      await expect(edit.getByLabel("Teacher")).toHaveValue(T2.name);
      await edit.getByLabel("Room No").selectOption({ label: ROOM_2 });
      await edit.getByRole("button", { name: "Submit", exact: true }).click();
      await expect(edit).toBeHidden();
      await expect(thursday).toContainText(`Room No: ${ROOM_2}`);

      // The admin pages stay the admin's.
      await page.goto(CALENDAR.admin);
      await expectPath(page, HOME.teacher.path);
    } finally {
      await context.close();
    }
  });

  test("the student sees their own routine, prints it and downloads it as a PDF", async ({
    browser,
  }, testInfo) => {
    const { context, page } = await openAs(
      browser,
      accountOf("student", STUDENT),
      "student",
    );
    try {
      await showPage(page, STUDENT_PAGE);
      await expect(
        nav(page).getByRole("link", { name: "Class routine", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      const sheet = page.getByRole("region", {
        name: "Class routine, printable",
      });
      await expect(
        sheet.getByRole("heading", { name: "CLASS ROUTINE" }),
      ).toBeVisible();
      await expect(sheet).toContainText(`Class: ${CLASS}`);
      await expect(sheet).toContainText(`Section: ${SEC_A}`);
      await expect(sheet).toContainText(
        /Printed At: \d{2} \w{3} \d{4}, \d{2}:\d{2} [AP]M/,
      );

      const table = sheet.getByRole("table");
      const headers = await table.getByRole("columnheader").allTextContents();
      expect(headers[0]).toBe("Day");
      expect(headers).toEqual(expect.arrayContaining([S1.label12, S2.label12]));
      expect(await table.getByRole("rowheader").allTextContents()).toEqual(
        Object.values(DAY),
      );

      const at = (day: Day, slot: Slot) =>
        cellOf(page, table, day, slot, "label12");
      for (const [day, slot, parts] of [
        ["TUE", S1, [SUB_1.name, T1.name, `Room No: ${ROOM_1}`]],
        ["TUE", S2, [SUB_2.name, T2.name]],
        ["THU", S1, [SUB_2.name, T2.name, `Room No: ${ROOM_2}`]],
      ] as const) {
        const cell = await at(day, slot);
        for (const part of parts) await expect(cell).toContainText(part);
      }
      // Shift 2's periods are not the student's (their shift: Shift); Sec B's
      // period is another section's.
      for (const [day, slot] of [
        ["WED", S1],
        ["WED", S2],
        ["SUN", S1],
      ] as const) {
        await expect(await at(day, slot)).toHaveText("-");
      }

      // Print: only the sheet.
      await page.emulateMedia({ media: "print" });
      await expect(sheet).toBeVisible();
      await expect(nav(page)).toBeHidden();
      await expect(page.getByRole("banner")).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Print Now" }),
      ).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Pdf Download" }),
      ).toBeHidden();
      await page.emulateMedia({ media: "screen" });

      // The PDF: A4 landscape, the sheet drawn at twice its size.
      const box = await sheet.boundingBox();
      await sheet.screenshot({ path: testInfo.outputPath("sheet.png") });
      const downloading = page.waitForEvent("download");
      await page.getByRole("button", { name: "Pdf Download" }).click();
      const download = await downloading;
      const slug = (text: string) =>
        text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
      expect(download.suggestedFilename()).toBe(
        `class-routine-${slug(CLASS)}-${slug(SEC_A)}.pdf`,
      );
      const pdfPath = testInfo.outputPath("class-routine.pdf");
      await download.saveAs(pdfPath);
      const bytes = await readFile(pdfPath);
      // The image is stored compressed: one page stays small.
      expect(bytes.length).toBeLessThan(1_000_000);
      const pdf = bytes.toString("latin1");
      expect(pdf.startsWith("%PDF-")).toBe(true);
      const mediaBox = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf);
      expect(Number(mediaBox?.[1])).toBeCloseTo(841.89, 1);
      expect(Number(mediaBox?.[2])).toBeCloseTo(595.28, 1);
      const image = /\/Width (\d+)\s*\/Height (\d+)/.exec(pdf);
      if (!box || !image)
        throw new Error("no sheet box or no image in the PDF");
      expect(Number(image[1])).toBeCloseTo(box.width * 2, -1);
      expect(Number(image[2])).toBeCloseTo(box.height * 2, -1);
      await expect(
        toast(page, "We couldn't make the PDF. Please try again."),
      ).toHaveCount(0);

      // A student's pages are their own.
      for (const path of [CALENDAR.admin, CALENDAR.teacher]) {
        await page.goto(path);
        await expectPath(page, HOME.student.path);
      }
    } finally {
      await context.close();
    }
  });

  test("a student with no class this session is told so; the admin is sent home", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.student, STUDENT_PAGE);
    await expect(
      page.getByText("You are not enrolled in a class this session."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pdf Download" }),
    ).toHaveCount(0);

    await page.context().clearCookies();
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto(STUDENT_PAGE);
    await expectPath(page, HOME.admin.path);
  });

  test("earlier modules keep what the routine uses (BR-G3), and a teacher change moves the periods (OQ-18)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, ACCOUNTS.admin, `${ROOMS}?perPage=100`);
    await page.getByRole("button", { name: `Delete Room ${ROOM_1}` }).click();
    await confirmIn(page, "Delete this class room?");
    await expect(
      toast(
        page,
        "This room is used in the class routine and can't be deleted.",
      ),
    ).toBeVisible();

    await showPage(page, `${SHIFTS}?perPage=100`);
    await page
      .getByRole("button", { name: `Delete ${SHIFT_2}`, exact: true })
      .click();
    await confirmIn(page, "Delete this shift?");
    await expect(
      toast(
        page,
        "This shift is used in the class routine and can't be deleted.",
      ),
    ).toBeVisible();

    const leftBehind = `${SUB_1.name} is in the class routine of ${CLASS} (${SEC_A}). Remove those periods first.`;
    const assignA = `${CLASS} (${SEC_A}) subject assign`;
    await showPage(page, ASSIGNS);
    await page.getByRole("link", { name: `Edit ${assignA}` }).click();
    await page.getByRole("button", { name: "Remove row 1" }).click();
    await submit(page, "Update").click();
    await expect(toast(page, leftBehind)).toBeVisible();

    await showPage(page, ASSIGNS);
    await page.getByRole("button", { name: `Delete ${assignA}` }).click();
    await confirmIn(page, "Delete this subject assign?");
    await expect(toast(page, leftBehind)).toBeVisible();

    // A new teacher must be free at every period of the subject.
    await showPage(page, await calendarUrl(CALENDAR.admin, SEC_B));
    await addPeriod(page, "THU", S1, SUB_1.name);
    await showPage(page, ASSIGNS);
    await page.getByRole("link", { name: `Edit ${assignA}` }).click();
    await field(page, "rows-1-teacherId").selectOption({ label: T1.name });
    await submit(page, "Update").click();
    await expect(field(page, "rows-1-teacherId-error")).toHaveText(
      `${T1.name} already has a class on Thursday at ${S1.text} (${CLASS} (${SEC_B})).`,
    );

    await showPage(page, await calendarUrl(CALENDAR.admin, SEC_B));
    await (
      await cellOf(page, grid(page), "THU", S1)
    )
      .getByRole("button", { name: /^Edit / })
      .click();
    await dialog(page, "Edit").getByRole("button", { name: "Delete" }).click();
    await confirmIn(page, `Delete ${SUB_1.name} on Thursday at ${S1.text}?`);
    await expect(toast(page, "Period deleted successfully")).toBeVisible();

    await showPage(page, ASSIGNS);
    await page.getByRole("link", { name: `Edit ${assignA}` }).click();
    await field(page, "rows-1-teacherId").selectOption({ label: T1.name });
    await submit(page, "Update").click();
    await expect(
      toast(page, "Subject assign updated successfully"),
    ).toBeVisible();
    expect(
      (await periods())
        .filter((p) => p.section === SEC_A && p.subject === SUB_2.code)
        .map((p) => p.teacher),
    ).toEqual([T1.email, T1.email, T1.email]);

    await showPage(page, `${STAFF}?${new URLSearchParams({ q: T1.email })}`);
    await page.getByRole("button", { name: `Delete ${T1.name}` }).click();
    await confirmIn(page, `Delete ${T1.name}?`);
    await expect(
      toast(
        page,
        `${T1.name} can't be deleted because they are assigned in Subject Assign. Set them Inactive instead.`,
      ),
    ).toBeVisible();
  });
});

// ------------------------------------------------------------------ Clean-up

/** Deletes every card of the calendar at `url` through the Edit modal. */
async function deletePeriods(page: Page, url: string): Promise<void> {
  await showPage(page, url);
  while ((await cards(page).count()) > 0) {
    const before = await cards(page).count();
    await cards(page).first().click();
    const edit = dialog(page, "Edit");
    await edit.getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog", { name: /^Delete / });
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(cards(page)).toHaveCount(before - 1);
  }
}

/** Deletes the rows of a list that match, one by one. */
async function deleteRows(
  page: Page,
  rows: Locator,
  title: (row: Locator) => Promise<string>,
): Promise<void> {
  while ((await rows.count()) > 0) {
    const before = await rows.count();
    const row = rows.first();
    const confirmTitle = await title(row);
    await row.getByRole("button", { name: /^Delete / }).click();
    await confirmIn(page, confirmTitle);
    await expect(rows).toHaveCount(before - 1);
  }
}

async function cleanUp(browser: Browser): Promise<void> {
  const ip = createHash("sha256").update(`${RUN}|routine|clean-up`).digest();
  const context = await browser.newContext({
    baseURL: process.env.BETTER_AUTH_URL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${ip[0]}.${ip[1]}.${ip[2]}` },
    viewport: { width: 1600, height: 1400 },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, ACCOUNTS.admin);
    const fixed = (text: string) => async () => text;

    // Periods first: everything else is in use while they are there.
    if ((await recordsNamed("class", CLASS)).length > 0) {
      for (const section of [SEC_A, SEC_B]) {
        if ((await recordsNamed("section", section)).length === 0) continue;
        await deletePeriods(page, await calendarUrl(CALENDAR.admin, section));
      }
    }
    expect(await routinePeriodsOf(prefix)).toEqual([]);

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

    await showPage(
      page,
      `${STUDENTS}?${new URLSearchParams({ q: ADMISSION, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page.locator("tbody tr").filter({ hasText: ADMISSION }),
      async (row) =>
        `Delete ${((await row.getByRole("link").first().textContent()) ?? "").trim()}?`,
    );

    await showPage(
      page,
      `${STAFF}?${new URLSearchParams({ q: RUN, perPage: "100" })}`,
    );
    await deleteRows(
      page,
      page
        .locator("tbody tr")
        .filter({ hasText: new RegExp(`ZZR-\\d{3}-${RUN_UPPER}`) }),
      async (row) =>
        `Delete ${((await row.getByRole("rowheader").textContent()) ?? "").trim()}?`,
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

    await showPage(page, `${ROOMS}?perPage=100`);
    for (const roomNo of [ROOM_1, ROOM_2]) {
      const button = page.getByRole("button", {
        name: `Delete Room ${roomNo}`,
      });
      if ((await button.count()) === 0) continue;
      await button.click();
      await confirmIn(page, "Delete this class room?");
      await expect(button).toHaveCount(0);
    }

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
      [SHIFTS, SHIFT, "Delete this shift?"],
      [SHIFTS, SHIFT_2, "Delete this shift?"],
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
      (await staffCoded("ZZR-")).filter(
        (s) => STAFF_CODE.test(s.staffCode) && s.staffCode.endsWith(RUN_UPPER),
      ),
    ).toEqual([]);
    expect(await subjectsCoded(CODE)).toEqual([]);
    expect(await classRoomsNamed(`ZZ-R1-${RUN}`)).toEqual([]);
    expect(await classRoomsNamed(`ZZ-R2-${RUN}`)).toEqual([]);
    for (const table of [
      "class",
      "section",
      "shift",
      "department",
      "designation",
    ] as const) {
      expect(await recordsNamed(table, prefix), table).toEqual([]);
    }
    expect(await guardiansNamed(prefix)).toEqual([]);
  } finally {
    await context.close();
  }
}
