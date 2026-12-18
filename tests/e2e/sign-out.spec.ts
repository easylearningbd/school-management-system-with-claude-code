// Sign out from the account menu, for each role: back at the right login
// page, the session gone on the server, and nothing of the dashboard left.
import {
  ACCOUNTS,
  expect,
  expectDashboard,
  expectPath,
  fillSignIn,
  HOME,
  ipFor,
  LOGIN_PAGE,
  pathOf,
  SESSION_COOKIE,
  sessionCookie,
  submitSignIn,
  test,
} from "./support";
import { sessionsFromIp } from "./test-db";

type NextWindow = { next?: { router?: { push: (href: string) => void } } };

for (const role of ["student", "teacher", "admin"] as const) {
  const account = ACCOUNTS[role];
  const home = HOME[role];

  test(`${role}: sign out ends the session and returns to ${LOGIN_PAGE[role]}`, async ({
    page,
    request,
  }, testInfo) => {
    const ip = ipFor(testInfo);
    // school_test keeps the sessions earlier runs left behind, and one of
    // them may share this address: count this test's session on top of them.
    const before = await sessionsFromIp(ip);
    await page.goto(LOGIN_PAGE[role]);
    await fillSignIn(page, account);
    expect(await submitSignIn(page)).toBe(200);
    await expectDashboard(page, role, account);

    // A client-side history entry inside the dashboard, so that Back after
    // signing out lands on a dashboard entry of the same document.
    await page.evaluate((href) => {
      (window as NextWindow).next?.router?.push(href);
    }, `${home.path}?view=week`);
    await expectPath(page, `${home.path}?view=week`);

    const cookie = await sessionCookie(page);
    expect(cookie).not.toBeNull();
    expect(await sessionsFromIp(ip)).toBe(before + 1);

    await page
      .getByRole("button", { name: `Account menu, ${account.name}` })
      .click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expectPath(page, LOGIN_PAGE[role]);
    expect(await sessionCookie(page)).toBeNull();

    // The old cookie no longer opens a session on the server...
    const old = await request.get("/api/auth/get-session", {
      headers: { cookie: `${SESSION_COOKIE}=${cookie?.value}` },
    });
    expect(await old.text()).toBe("null");

    // ...because its session row is gone.
    expect(await sessionsFromIp(ip)).toBe(before);

    // Back shows nothing of the dashboard.
    await page.goBack();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(home.marker)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: `Account menu, ${account.name}` }),
    ).toHaveCount(0);

    // Opening the dashboard again asks to sign in.
    await page.goto(home.path);
    expect(pathOf(page).startsWith(LOGIN_PAGE[role])).toBe(true);
    await expect(page.getByText(home.marker)).toHaveCount(0);
  });
}
