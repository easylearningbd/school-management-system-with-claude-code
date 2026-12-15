// Shared e2e helpers. Passwords come from .env.test (via playwright.config.ts)
// and are never printed.
import { createHash } from "node:crypto";
import {
  test as base,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";

export { expect };

export type Role = "admin" | "teacher" | "student";

export type Account = {
  role: Role;
  name: string;
  email: string;
  password: string;
};

function fromEnv(key: string): string {
  const value = process.env[key];
  if (!value)
    throw new Error(`${key} is not set; run through playwright.config.ts`);
  return value;
}

export const ACCOUNTS: Record<Role, Account> = {
  admin: {
    role: "admin",
    name: "Admin One",
    email: "admin1@school.test",
    password: fromEnv("SEED_ADMIN_PASSWORD"),
  },
  teacher: {
    role: "teacher",
    name: "Teacher One",
    email: "teacher1@school.test",
    password: fromEnv("SEED_TEACHER_PASSWORD"),
  },
  // Registered through the form by register-student.setup.ts.
  student: {
    role: "student",
    name: "E2E Student",
    email: `e2e.student.${fromEnv("E2E_RUN_ID")}@school.test`,
    password: fromEnv("E2E_STUDENT_PASSWORD"),
  },
};

export const LOGIN_PAGE: Record<Role, string> = {
  admin: "/admin/login",
  teacher: "/admin/login",
  student: "/login",
};

/** Each dashboard, and a heading only that dashboard shows. */
export const HOME: Record<Role, { path: string; marker: string }> = {
  admin: { path: "/admin/dashboard", marker: "Pending online admissions" },
  teacher: { path: "/teacher/dashboard", marker: "Recent submissions" },
  student: { path: "/dashboard", marker: "Pending homework" },
};

export const SESSION_COOKIE = "better-auth.session_token";

const PORTAL: Record<Role, string> = {
  admin: "staff",
  teacher: "staff",
  student: "student",
};

/**
 * The client IP of one test, sent as x-forwarded-for. Better Auth limits
 * sign-in to 3 attempts per 10 seconds per IP and stores the IP on each
 * session, so a test with its own address never hits another test's limit and
 * can count its own session rows (see test-db.ts).
 */
export function ipFor(info: TestInfo): string {
  const digest = createHash("sha256")
    .update(
      [
        process.env.E2E_RUN_ID,
        info.testId,
        info.retry,
        info.repeatEachIndex,
      ].join("|"),
    )
    .digest();
  return `10.${digest[0]}.${digest[1]}.${digest[2]}`;
}

function baseUrl(): string {
  const url = base.info().project.use.baseURL;
  if (!url) throw new Error("baseURL is not set in playwright.config.ts");
  return url;
}

// Fixture callbacks name their second argument `provide`, not `use`, so the
// React hooks lint rule does not mistake it for React's use().
export const test = base.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, provide, testInfo) => {
    await provide({ ...extraHTTPHeaders, "x-forwarded-for": ipFor(testInfo) });
  },
  // Any uncaught page error or console error fails the test. A failed request
  // (a 401 for a wrong password) is logged by the browser and is expected.
  page: async ({ page }, provide) => {
    const problems: string[] = [];
    page.on("pageerror", (error) =>
      problems.push(`pageerror: ${error.message}`),
    );
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !message.text().startsWith("Failed to load resource")
      ) {
        problems.push(`console: ${message.text()}`);
      }
    });
    await provide(page);
    expect(problems, "errors in the browser").toEqual([]);
  },
});

/** The current path and query, e.g. "/login?callbackUrl=%2Fdashboard". */
export function pathOf(page: Page): string {
  const url = new URL(page.url());
  return `${url.pathname}${url.search}`;
}

export async function expectPath(page: Page, path: string): Promise<void> {
  await expect.poll(() => pathOf(page)).toBe(path);
}

/** The dashboard of `role` is showing, for the signed-in `account`. */
export async function expectDashboard(
  page: Page,
  role: Role,
  account: Account,
): Promise<void> {
  await expectPath(page, HOME[role].path);
  await expect(page.getByText(HOME[role].marker).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Account menu, ${account.name}` }),
  ).toBeVisible();
}

/**
 * A POST to a Better Auth endpoint from the page's browser context, so any
 * session cookie it sets or needs is the browser's own.
 */
export function authPost(
  page: Page,
  endpoint: string,
  data: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return page.request.post(`/api/auth${endpoint}`, {
    headers: { origin: baseUrl(), ...headers },
    data,
  });
}

/** The signed-in user as the server sees it, or null. */
export async function currentUser(page: Page): Promise<unknown> {
  const response = await page.request.get("/api/auth/get-session");
  const session: unknown = await response.json();
  return session && typeof session === "object" && "user" in session
    ? session.user
    : null;
}

/** Signs `account` in through the API, into the page's browser context. */
export async function signInViaApi(
  page: Page,
  account: Account,
): Promise<void> {
  const response = await authPost(
    page,
    "/sign-in/email",
    { email: account.email, password: account.password },
    { "x-portal": PORTAL[account.role] },
  );
  expect(response.status(), `sign in as ${account.role}`).toBe(200);
}

export async function fillSignIn(
  page: Page,
  credentials: { email: string; password: string },
): Promise<void> {
  await page.locator("#email").fill(credentials.email);
  await page.locator("#password").fill(credentials.password);
}

/** Submits the sign-in form and returns the HTTP status of the attempt. */
export async function submitSignIn(page: Page): Promise<number> {
  const response = page.waitForResponse((r) =>
    r.url().endsWith("/api/auth/sign-in/email"),
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  return (await response).status();
}

export async function sessionCookie(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === SESSION_COOKIE) ?? null;
}

/** The text of the field's error line, shown under the field. */
/**
 * Opens `path` (or reloads the page) and waits until its content shows.
 * Admin pages stream behind loading.tsx, and React reveals the streamed
 * content on the next frame, or up to 300 ms later, which can be after the
 * load event. A count() or allTextContents() before then reads the skeleton
 * and finds no rows. Only the page content has an h1 (PageHeader).
 */
export async function showPage(page: Page, path?: string): Promise<void> {
  if (path === undefined) await page.reload();
  else await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export function fieldError(page: Page, id: string) {
  return page.locator(`#${id}-error`);
}
