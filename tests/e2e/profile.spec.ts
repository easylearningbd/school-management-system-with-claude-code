// My Profile and Update Password for every role (A-51/A-52, T-16, S-11).
// Each role's checklist runs on an account no other spec signs in with
// (admin2, teacher2, a student registered here), in order, because the tests
// change that account's profile and password. Both are put back at the end.
import { createHash } from "node:crypto";
import type {
  APIRequestContext,
  Browser,
  Page,
  PlaywrightWorkerArgs,
} from "@playwright/test";
import {
  ACCOUNTS,
  authPost,
  expect,
  expectPath,
  fieldError,
  fillSignIn,
  HOME,
  LOGIN_PAGE,
  pathOf,
  sessionCookie,
  signInViaApi,
  submitSignIn,
  test,
  type Account,
  type Role,
} from "./support";
import { profileRow, sessionsOfUser, type ProfileRow } from "./test-db";

const ROLES = ["admin", "teacher", "student"] as const;
const RUN_ID = process.env.E2E_RUN_ID ?? "";

const PROFILE: Record<Role, string> = {
  admin: "/admin/profile",
  teacher: "/teacher/profile",
  student: "/dashboard/profile",
};
const PASSWORD: Record<Role, string> = {
  admin: "/admin/profile/password",
  teacher: "/teacher/profile/password",
  student: "/dashboard/profile/password",
};
const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  teacher: "Teacher",
  student: "Student",
};

/** The account whose profile each role's checklist changes. */
const SUBJECT: Record<Role, Account> = {
  admin: { ...ACCOUNTS.admin, name: "Admin Two", email: "admin2@school.test" },
  teacher: {
    ...ACCOUNTS.teacher,
    name: "Teacher Two",
    email: "teacher2@school.test",
  },
  student: {
    role: "student",
    name: "Profile Student",
    email: `profile.student.${RUN_ID}@school.test`,
    password: `${ACCOUNTS.student.password}P`,
  },
};

/**
 * The password each checklist changes to and back from. Fixed, so a run that
 * stopped half-way can be repaired by the next one (see repairPassword).
 */
const temporaryPassword = (account: Account) => `${account.password}x9`;

function baseUrl(): string {
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error("baseURL is not set in playwright.config.ts");
  return url;
}

/** An address of its own for one step, so no step hits another's limit. */
function ipFor(...parts: string[]): string {
  const digest = createHash("sha256")
    .update([RUN_ID, ...parts].join("|"))
    .digest();
  return `10.${digest[0]}.${digest[1]}.${digest[2]}`;
}

const PORTAL: Record<Role, string> = {
  admin: "staff",
  teacher: "staff",
  student: "student",
};

/** The HTTP status of a sign-in from a fresh client at `ip`. */
async function signInStatus(
  playwright: PlaywrightWorkerArgs["playwright"],
  account: Account,
  password: string,
  ip: string,
): Promise<number> {
  const api: APIRequestContext = await playwright.request.newContext({
    baseURL: baseUrl(),
    extraHTTPHeaders: { origin: baseUrl(), "x-forwarded-for": ip },
  });
  try {
    const response = await api.post("/api/auth/sign-in/email", {
      headers: { "x-portal": PORTAL[account.role] },
      data: { email: account.email, password },
    });
    return response.status();
  } finally {
    await api.dispose();
  }
}

/** Server action calls (POSTs with a Next-Action header) made by the page. */
function countServerActions(page: Page): { count: number } {
  const calls = { count: 0 };
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"])
      calls.count += 1;
  });
  return calls;
}

/** Delays server action calls, so the saving state can be seen. */
async function slowServerActions(page: Page): Promise<void> {
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.headers()["next-action"]) {
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    await route.continue();
  });
}

function toast(page: Page, message: string) {
  return page.locator("[data-sonner-toast]", { hasText: message }).last();
}

async function submitAndWaitForAction(page: Page): Promise<void> {
  const response = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      Boolean(r.request().headers()["next-action"]),
  );
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await response;
}

async function expectSaving(page: Page): Promise<void> {
  const button = page.locator("form button[type=submit]");
  await expect(button).toHaveText("Updating…");
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute("aria-busy", "true");
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** "1990-05-17" → "17 May 1990", as the page shows it. */
function shownDate(iso: string | null): string {
  if (!iso) return "—";
  const [year, month, day] = iso.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
}

/** The header card and the My Profile tab show exactly `row`. */
async function expectProfileShown(
  page: Page,
  role: Role,
  row: ProfileRow,
): Promise<void> {
  await expect(page.getByTestId("profile-name")).toHaveText(row.name);
  await expect(page.getByTestId("profile-summary").locator("span")).toHaveText([
    ROLE_LABEL[role],
    row.email,
    row.phone ?? "—",
  ]);
  const details: [string, string][] = [
    ["Name", row.name],
    ["E Mail Address", row.email],
    ["Phone", row.phone ?? "—"],
    ["Date Of Birth", shownDate(row.dateOfBirth)],
  ];
  for (const [label, value] of details) {
    await expect(page.locator(`dt:text-is("${label}") + dd`)).toHaveText(value);
  }
}

async function fillProfile(
  page: Page,
  values: { name: string; phone: string; dateOfBirth: string },
): Promise<void> {
  await page.locator("#name").fill(values.name);
  await page.locator("#phone").fill(values.phone);
  await page.locator("#dateOfBirth").fill(values.dateOfBirth);
}

async function fillPasswords(
  page: Page,
  values: { current: string; next: string; confirm: string },
): Promise<void> {
  await page.locator("#currentPassword").fill(values.current);
  await page.locator("#newPassword").fill(values.next);
  await page.locator("#confirmPassword").fill(values.confirm);
}

async function openAccountMenu(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: `Account menu, ${name}` }).click();
}

/** Registers `account` as a student (again on a retry: then it exists). */
async function registerStudent(
  playwright: PlaywrightWorkerArgs["playwright"],
  account: Account,
): Promise<void> {
  const api = await playwright.request.newContext({
    baseURL: baseUrl(),
    extraHTTPHeaders: {
      origin: baseUrl(),
      "x-forwarded-for": ipFor(account.email, "register"),
    },
  });
  try {
    const response = await api.post("/api/auth/sign-up/email", {
      data: {
        name: account.name,
        email: account.email,
        password: account.password,
        confirmPassword: account.password,
      },
    });
    expect([200, 422], "register the profile student").toContain(
      response.status(),
    );
  } finally {
    await api.dispose();
  }
}

/**
 * A run that stopped between changing a staff password and changing it back
 * leaves the temporary one. Put the original back through the UI.
 */
async function repairPassword(
  browser: Browser,
  playwright: PlaywrightWorkerArgs["playwright"],
  account: Account,
): Promise<void> {
  const status = await signInStatus(
    playwright,
    account,
    account.password,
    ipFor(account.email, "check"),
  );
  if (status === 200) return;

  const context = await browser.newContext({
    baseURL: baseUrl(),
    extraHTTPHeaders: { "x-forwarded-for": ipFor(account.email, "repair") },
  });
  try {
    const page = await context.newPage();
    await signInViaApi(page, {
      ...account,
      password: temporaryPassword(account),
    });
    await page.goto(PASSWORD[account.role]);
    await fillPasswords(page, {
      current: temporaryPassword(account),
      next: account.password,
      confirm: account.password,
    });
    await submitAndWaitForAction(page);
    await expect(toast(page, "Password updated successfully")).toBeVisible();
  } finally {
    await context.close();
  }
}

for (const role of ROLES) {
  const subject = SUBJECT[role];
  const temporary = temporaryPassword(subject);

  test.describe(`${role} profile`, () => {
    test.describe.configure({ mode: "serial" });

    test.beforeAll(async ({ browser, playwright }) => {
      if (role === "student") await registerStudent(playwright, subject);
      else await repairPassword(browser, playwright, subject);
    });

    test("shows the account's own data; tabs and menu links work", async ({
      page,
    }) => {
      await signInViaApi(page, subject);
      const row = await profileRow(subject.email);

      // The account menu opens My Profile.
      await page.goto(HOME[role].path);
      await openAccountMenu(page, row.name);
      await page.getByRole("menuitem", { name: "My Profile" }).click();
      await expectPath(page, PROFILE[role]);

      await expect(
        page.getByRole("heading", { level: 1, name: "My Profile" }),
      ).toBeVisible();
      const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
      await expect(
        breadcrumb.getByRole("link", { name: "Home" }),
      ).toHaveAttribute("href", HOME[role].path);
      await expect(breadcrumb.getByText("My Profile")).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expectProfileShown(page, role, row);
      await expect(page.getByRole("link", { name: "Edit" })).toHaveAttribute(
        "href",
        `${PROFILE[role]}?edit=1`,
      );

      // The tabs are links: a refresh and Back keep the selected tab.
      const tabs = page.getByRole("navigation", { name: "Profile sections" });
      const profileTab = tabs.getByRole("link", { name: "My Profile" });
      const passwordTab = tabs.getByRole("link", { name: "Update Password" });
      await expect(profileTab).toHaveAttribute("aria-current", "page");
      await passwordTab.click();
      await expectPath(page, PASSWORD[role]);
      await page.reload();
      await expect(passwordTab).toHaveAttribute("aria-current", "page");
      await expect(page.locator("#currentPassword")).toBeVisible();
      await expect(page.locator("#currentPassword")).toHaveAttribute(
        "placeholder",
        "Current Password",
      );
      await page.goBack();
      await expectPath(page, PROFILE[role]);
      await expect(profileTab).toHaveAttribute("aria-current", "page");
      await expect(page.locator("#currentPassword")).toHaveCount(0);

      // The menu's Change password opens the password tab.
      await openAccountMenu(page, row.name);
      await page.getByRole("menuitem", { name: "Change password" }).click();
      await expectPath(page, PASSWORD[role]);

      // Home goes back to the dashboard.
      await breadcrumb.getByRole("link", { name: "Home" }).click();
      await expectPath(page, HOME[role].path);
    });

    test("Edit saves name, phone and date of birth; Cancel discards", async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await signInViaApi(page, subject);
      const before = await profileRow(subject.email);
      await page.goto(PROFILE[role]);

      await page.getByRole("link", { name: "Edit" }).click();
      await expectPath(page, `${PROFILE[role]}?edit=1`);
      await expect(page.locator("#name")).toHaveValue(before.name);
      await expect(page.locator("#phone")).toHaveValue(before.phone ?? "");
      await expect(page.locator("#dateOfBirth")).toHaveValue(
        before.dateOfBirth ?? "",
      );
      await expect(page.locator("#email")).toHaveValue(before.email);
      await expect(page.locator("#email")).toBeDisabled();
      await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);

      // Cancel discards the change.
      await page.locator("#name").fill("Not Saved Name");
      await page.getByRole("button", { name: "Cancel" }).click();
      await expectPath(page, PROFILE[role]);
      await expectProfileShown(page, role, before);
      expect(await profileRow(subject.email)).toEqual(before);

      // Update saves, and the page updates without a reload.
      await page.evaluate(() => {
        (window as { e2eSameDocument?: boolean }).e2eSameDocument = true;
      });
      const edited = {
        name: `Edited ${ROLE_LABEL[role]} ${RUN_ID}`,
        phone: "+880 1711-204518",
        dateOfBirth: "1990-05-17",
      };
      await page.getByRole("link", { name: "Edit" }).click();
      await fillProfile(page, edited);
      await slowServerActions(page);
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expectSaving(page);
      await expect(toast(page, "Profile updated successfully")).toBeVisible();
      await expectPath(page, PROFILE[role]);

      const saved = { ...edited, email: before.email };
      await expectProfileShown(page, role, saved);
      const menuButton = page.getByRole("button", {
        name: `Account menu, ${edited.name}`,
      });
      await expect(menuButton).toBeVisible();
      await expect(menuButton.locator("span").first()).toHaveText(
        initialsOf(edited.name),
      );
      expect(
        await page.evaluate(
          () => (window as { e2eSameDocument?: boolean }).e2eSameDocument,
        ),
      ).toBe(true);
      expect(await profileRow(subject.email)).toEqual(saved);

      // Put the profile back through the same form.
      await page.getByRole("link", { name: "Edit" }).click();
      await fillProfile(page, {
        name: before.name,
        phone: before.phone ?? "",
        dateOfBirth: before.dateOfBirth ?? "",
      });
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expectPath(page, PROFILE[role]);
      await expectProfileShown(page, role, before);
      expect(await profileRow(subject.email)).toEqual(before);
    });

    test("Edit shows every validation message and saves nothing", async ({
      page,
    }) => {
      await signInViaApi(page, subject);
      const before = await profileRow(subject.email);
      await page.goto(`${PROFILE[role]}?edit=1`);
      const actions = countServerActions(page);
      const update = page.getByRole("button", { name: "Update", exact: true });

      await page.locator("#name").fill("");
      await update.click();
      await expect(fieldError(page, "name")).toHaveText("Name is required");
      await expect(page.locator("#name")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      // After a failed submit, a field is checked again as it is typed in.
      await page.locator("#name").fill("A");
      await expect(fieldError(page, "name")).toHaveText(
        "Name must be at least 2 characters",
      );
      await page.locator("#name").fill("Al");
      await expect(fieldError(page, "name")).toHaveCount(0);

      await page.locator("#phone").fill("01711-ABCDE");
      await update.click();
      await expect(fieldError(page, "phone")).toHaveText(
        "Enter a valid phone number",
      );
      await page.locator("#phone").fill("");
      await expect(fieldError(page, "phone")).toHaveCount(0);

      await page.locator("#dateOfBirth").fill("2099-01-01");
      await update.click();
      await expect(fieldError(page, "dateOfBirth")).toHaveText(
        "Date of birth must be in the past",
      );
      await page.locator("#dateOfBirth").fill("1899-12-31");
      await expect(fieldError(page, "dateOfBirth")).toHaveText(
        "Date of birth must be after 01 Jan 1900",
      );

      expect(actions.count, "no invalid form reached the server").toBe(0);
      expect(await profileRow(subject.email)).toEqual(before);
    });

    test("Update Password shows every message and changes nothing", async ({
      page,
      playwright,
    }) => {
      await signInViaApi(page, subject);
      await page.goto(PASSWORD[role]);
      const actions = countServerActions(page);
      const update = page.getByRole("button", { name: "Update", exact: true });

      // All empty: three messages.
      await update.click();
      await expect(fieldError(page, "currentPassword")).toHaveText(
        "Current password is required",
      );
      await expect(fieldError(page, "newPassword")).toHaveText(
        "New password is required",
      );
      await expect(fieldError(page, "confirmPassword")).toHaveText(
        "Please confirm your new password",
      );
      // Typing clears that field's message only.
      await page.locator("#currentPassword").fill(subject.password);
      await expect(fieldError(page, "currentPassword")).toHaveCount(0);
      await expect(fieldError(page, "newPassword")).toBeVisible();

      const cases: [string, string, string, string][] = [
        [
          "abc1234",
          "abc1234",
          "newPassword",
          "Password must be at least 8 characters",
        ],
        [
          "abcdefgh",
          "abcdefgh",
          "newPassword",
          "Password must contain at least one letter and one number",
        ],
        [
          subject.password,
          subject.password,
          "newPassword",
          "New password must be different from the current password",
        ],
        [
          temporary,
          `${temporary}?`,
          "confirmPassword",
          "Passwords do not match",
        ],
      ];
      for (const [next, confirm, field, message] of cases) {
        await fillPasswords(page, { current: subject.password, next, confirm });
        await update.click();
        await expect(fieldError(page, field)).toHaveText(message);
      }
      expect(actions.count, "no invalid form reached the server").toBe(0);

      // A wrong current password is caught by the server.
      await fillPasswords(page, {
        current: `${subject.password}-wrong`,
        next: temporary,
        confirm: temporary,
      });
      await submitAndWaitForAction(page);
      await expect(fieldError(page, "currentPassword")).toHaveText(
        "Current password is incorrect",
      );
      await expect(page.locator("#currentPassword")).toBeFocused();
      expect(actions.count).toBe(1);

      // Nothing changed: still signed in, and the password still works.
      await page.reload();
      await expectPath(page, PASSWORD[role]);
      expect(
        await signInStatus(
          playwright,
          subject,
          subject.password,
          ipFor(subject.email, "unchanged"),
        ),
      ).toBe(200);
    });

    test("Update Password succeeds, keeps this browser signed in and signs out other devices", async ({
      page,
      browser,
      playwright,
    }) => {
      test.setTimeout(90_000);
      await signInViaApi(page, subject);

      // A second device, signed in as the same user.
      const other = await browser.newContext({
        baseURL: baseUrl(),
        extraHTTPHeaders: {
          "x-forwarded-for": ipFor(subject.email, "other device"),
        },
      });
      const otherPage = await other.newPage();
      await signInViaApi(otherPage, subject);
      await otherPage.goto(PROFILE[role]);
      await expectPath(otherPage, PROFILE[role]);

      await page.goto(PASSWORD[role]);
      const before = await sessionCookie(page);
      await slowServerActions(page);
      await fillPasswords(page, {
        current: subject.password,
        next: temporary,
        confirm: temporary,
      });
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expectSaving(page);
      await expect(toast(page, "Password updated successfully")).toBeVisible();
      for (const id of ["currentPassword", "newPassword", "confirmPassword"]) {
        await expect(page.locator(`#${id}`)).toHaveValue("");
      }

      // This browser stays signed in, on a new session; it is the only one.
      const after = await sessionCookie(page);
      expect(after?.value).toBeTruthy();
      expect(after?.value).not.toBe(before?.value);
      await page.reload();
      await expectPath(page, PASSWORD[role]);
      expect(await sessionsOfUser(subject.email)).toBe(1);

      // The other device is signed out.
      await otherPage.goto(PROFILE[role]);
      expect(pathOf(otherPage).startsWith(LOGIN_PAGE[role])).toBe(true);
      await other.close();

      // Signed out, the old password fails and the new one works.
      const name = (await profileRow(subject.email)).name;
      await openAccountMenu(page, name);
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await expectPath(page, LOGIN_PAGE[role]);
      await fillSignIn(page, {
        email: subject.email,
        password: subject.password,
      });
      expect(await submitSignIn(page)).toBe(401);
      await expect(page.getByText("Invalid email or password")).toBeVisible();
      await fillSignIn(page, { email: subject.email, password: temporary });
      expect(await submitSignIn(page)).toBe(200);
      await expectPath(page, HOME[role].path);

      // Change it back through the UI.
      await page.goto(PASSWORD[role]);
      await fillPasswords(page, {
        current: temporary,
        next: subject.password,
        confirm: subject.password,
      });
      await page.getByRole("button", { name: "Update", exact: true }).click();
      await expect(toast(page, "Password updated successfully")).toBeVisible();
      expect(
        await signInStatus(
          playwright,
          subject,
          subject.password,
          ipFor(subject.email, "restored"),
        ),
      ).toBe(200);
    });
  });

  test.describe(`${role} profile access`, () => {
    test(`signed out, the ${role} profile pages ask to sign in and come back`, async ({
      page,
    }) => {
      for (const path of [PROFILE[role], PASSWORD[role]]) {
        await page.goto(path);
        await expectPath(
          page,
          `${LOGIN_PAGE[role]}?callbackUrl=${encodeURIComponent(path)}`,
        );
      }
      await fillSignIn(page, ACCOUNTS[role]);
      expect(await submitSignIn(page)).toBe(200);
      await expectPath(page, PASSWORD[role]);
    });

    for (const visitor of ROLES.filter((other) => other !== role)) {
      test(`${visitor === "admin" ? "an" : "a"} ${visitor} opening the ${role} profile pages lands on their own dashboard`, async ({
        page,
      }) => {
        await signInViaApi(page, ACCOUNTS[visitor]);
        for (const path of [PROFILE[role], PASSWORD[role]]) {
          await page.goto(path);
          await expectPath(page, HOME[visitor].path);
        }
      });
    }
  });
}

test("5 wrong current passwords lock Update Password for that account", async ({
  page,
  playwright,
}) => {
  test.setTimeout(60_000);
  const account: Account = {
    role: "student",
    name: "Lockout Student",
    email: `lockout.student.${RUN_ID}@school.test`,
    password: `${ACCOUNTS.student.password}L`,
  };
  await registerStudent(playwright, account);
  await signInViaApi(page, account);
  await page.goto(PASSWORD.student);

  const next = temporaryPassword(account);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await fillPasswords(page, {
      current: `Wrong${attempt}pass`,
      next,
      confirm: next,
    });
    await submitAndWaitForAction(page);
    await expect(fieldError(page, "currentPassword")).toHaveText(
      "Current password is incorrect",
    );
  }

  // Locked: even the right password is not checked now.
  await fillPasswords(page, { current: account.password, next, confirm: next });
  await submitAndWaitForAction(page);
  await expect(
    toast(page, "Too many attempts. Please try again later."),
  ).toBeVisible();
  await expect(fieldError(page, "currentPassword")).toHaveCount(0);
  expect(
    await signInStatus(
      playwright,
      account,
      account.password,
      ipFor(account.email, "still"),
    ),
  ).toBe(200);
});

test("the public auth routes for password and profile changes are off", async ({
  page,
}) => {
  await signInViaApi(page, ACCOUNTS.student);
  // A wrong current password: were the route on, it would still change nothing.
  const change = await authPost(page, "/change-password", {
    currentPassword: "not-the-password-1",
    newPassword: "Another123",
    revokeOtherSessions: true,
  });
  expect(change.status()).toBe(404);
  const update = await authPost(page, "/update-user", { name: "Renamed" });
  expect(update.status()).toBe(404);
});

test("a student sees only their own profile, whatever the URL says", async ({
  page,
}) => {
  const other = SUBJECT.student.email;
  await signInViaApi(page, ACCOUNTS.student);
  const query = new URLSearchParams({ email: other, userId: other, id: other });
  for (const path of [PROFILE.student, `${PROFILE.student}?edit=1`]) {
    await page.goto(`${path}${path.includes("?") ? "&" : "?"}${query}`);
    await expect(page.getByTestId("profile-summary")).toContainText(
      ACCOUNTS.student.email,
    );
    await expect(page.getByText(other)).toHaveCount(0);
  }
  await expect(page.locator("#email")).toHaveValue(ACCOUNTS.student.email);
});
