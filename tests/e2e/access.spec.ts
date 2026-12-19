// Access matrix (brief Step 6): who may open which dashboard, where everyone
// else is sent, and the fixed redirects.
import type { Page } from "@playwright/test";
import {
  ACCOUNTS,
  expect,
  expectDashboard,
  expectPath,
  HOME,
  LOGIN_PAGE,
  signInViaApi,
  test,
  type Role,
} from "./support";

const ROLES: readonly Role[] = ["student", "teacher", "admin"];

/**
 * The server's own answer for `path`, without following redirects: it must be
 * a redirect to `target`, and carry nothing of the page asked for.
 */
async function expectServerRedirect(
  page: Page,
  path: string,
  target: string,
  forbiddenText?: string,
): Promise<void> {
  const response = await page.request.get(path, { maxRedirects: 0 });
  expect(response.status(), `${path} status`).toBe(307);
  const location = new URL(response.headers().location ?? "", page.url());
  expect(`${location.pathname}${location.search}`).toBe(target);
  if (forbiddenText) expect(await response.text()).not.toContain(forbiddenText);
}

const loginWithReturn = (role: Role) =>
  `${LOGIN_PAGE[role]}?callbackUrl=${encodeURIComponent(HOME[role].path)}`;

test.describe("signed out", () => {
  for (const role of ROLES) {
    test(`${HOME[role].path} → ${LOGIN_PAGE[role]}`, async ({ page }) => {
      await page.goto(HOME[role].path);
      await expectPath(page, loginWithReturn(role));
      await expect(page.getByText(HOME[role].marker)).toHaveCount(0);
      await expectServerRedirect(
        page,
        HOME[role].path,
        loginWithReturn(role),
        HOME[role].marker,
      );
    });
  }

  test("/ is the public home page, not a redirect", async ({ page }) => {
    const response = await page.request.get("/", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    await page.goto("/");
    await expectPath(page, "/");
  });

  test("/admin and /teacher → the staff login", async ({ page }) => {
    await page.goto("/admin");
    await expectPath(page, loginWithReturn("admin"));
    await page.goto("/teacher");
    await expectPath(page, loginWithReturn("teacher"));
  });
});

for (const visitor of ROLES) {
  const account = ACCOUNTS[visitor];
  const home = HOME[visitor].path;

  test.describe(`signed in as ${visitor}`, () => {
    test.beforeEach(async ({ page }) => {
      await signInViaApi(page, account);
    });

    for (const target of ROLES) {
      const path = HOME[target].path;
      if (target === visitor) {
        test(`${path} opens`, async ({ page }) => {
          await page.goto(path);
          await expectDashboard(page, visitor, account);
        });
      } else {
        test(`${path} → ${home}`, async ({ page }) => {
          await page.goto(path);
          await expectDashboard(page, visitor, account);
          await expect(page.getByText(HOME[target].marker)).toHaveCount(0);
          await expectServerRedirect(page, path, home, HOME[target].marker);
        });
      }
    }

    for (const publicPage of ["/login", "/register", "/admin/login"]) {
      test(`${publicPage} → ${home}`, async ({ page }) => {
        await page.goto(publicPage);
        await expectDashboard(page, visitor, account);
      });
    }

    test("/admin and /teacher → own dashboard", async ({ page }) => {
      for (const path of ["/admin", "/teacher"]) {
        await page.goto(path);
        await expectDashboard(page, visitor, account);
      }
    });

    test("/ shows the public home page while signed in", async ({ page }) => {
      await page.goto("/");
      await expectPath(page, "/");
      await expect(
        page.getByRole("link", { name: "Login", exact: true }),
      ).toBeVisible();
    });
  });
}

test.describe("callbackUrl on a login page while signed in", () => {
  test("a path in the user's own area is opened", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.admin);
    await page.goto(
      `/admin/login?callbackUrl=${encodeURIComponent("/admin/dashboard?tab=fees")}`,
    );
    await expectPath(page, "/admin/dashboard?tab=fees");
  });

  test("another area or another site falls back to the dashboard", async ({
    page,
  }) => {
    await signInViaApi(page, ACCOUNTS.teacher);
    for (const callbackUrl of [
      "/admin/dashboard",
      "https://evil.example/teacher/dashboard",
      "//evil.example/teacher/dashboard",
    ]) {
      await page.goto(
        `/admin/login?callbackUrl=${encodeURIComponent(callbackUrl)}`,
      );
      await expectDashboard(page, "teacher", ACCOUNTS.teacher);
    }
  });
});
