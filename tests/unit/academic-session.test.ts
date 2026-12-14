// Academic sessions (BR-G4): which session a request works in, the top bar's
// tags, and the admin-only switch action against a mocked table.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  pickWorkingSession,
  SESSION_MESSAGES,
  sessionTag,
  WORKING_SESSION_COOKIE,
  type SessionOption,
} from "@/features/academic-session/rules";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const cookieJar = { set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));

const academicSession = { findFirst: vi.fn() };
vi.mock("@/lib/db", () => ({ prisma: { academicSession } }));

const { selectWorkingSession } =
  await import("@/features/academic-session/actions");
const { requireRole } = await import("@/lib/permissions");

// Newest first, as the top bar lists them.
const OPTIONS: SessionOption[] = [
  { id: 4, name: "2027", isCurrent: false },
  { id: 3, name: "2026", isCurrent: true },
  { id: 2, name: "2025", isCurrent: false },
];

describe("pickWorkingSession", () => {
  it("gives an admin the session chosen in the top bar", () => {
    expect(pickWorkingSession(OPTIONS, "admin", "2")).toEqual({
      id: 2,
      name: "2025",
    });
  });

  it("gives an admin who chose none the current session", () => {
    expect(pickWorkingSession(OPTIONS, "admin", undefined)).toEqual({
      id: 3,
      name: "2026",
    });
  });

  it.each(["99", "abc", "", "0", "-2", "2.5", "2 "])(
    "ignores a choice that is not an active session (%j)",
    (chosen) => {
      expect(pickWorkingSession(OPTIONS, "admin", chosen)?.id).toBe(3);
    },
  );

  it.each(["teacher", "student"] as const)(
    "always gives a %s the current session, whatever the cookie says",
    (role) => {
      expect(pickWorkingSession(OPTIONS, role, "2")?.id).toBe(3);
    },
  );

  it("falls back to the newest session when none is current", () => {
    const noCurrent = OPTIONS.map((o) => ({ ...o, isCurrent: false }));
    expect(pickWorkingSession(noCurrent, "teacher", undefined)?.id).toBe(4);
  });

  it("is null when there is no session at all", () => {
    expect(pickWorkingSession([], "admin", "2")).toBeNull();
  });
});

describe("sessionTag", () => {
  it("tags the current session and the newer ones above it", () => {
    expect(OPTIONS.map((o) => sessionTag(OPTIONS, o))).toEqual([
      "Upcoming",
      "Current",
      null,
    ]);
  });

  it("tags nothing as upcoming when no session is current", () => {
    const noCurrent = OPTIONS.map((o) => ({ ...o, isCurrent: false }));
    expect(noCurrent.map((o) => sessionTag(noCurrent, o))).toEqual([
      null,
      null,
      null,
    ]);
  });
});

describe("selectWorkingSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks the admin role before anything else", async () => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("redirect"));
    await expect(selectWorkingSession(2)).rejects.toThrow("redirect");
    expect(requireRole).toHaveBeenCalledWith("admin");
    expect(academicSession.findFirst).not.toHaveBeenCalled();
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it("keeps an active session in an HTTP-only cookie for the admin area", async () => {
    academicSession.findFirst.mockResolvedValueOnce({ id: 2 });
    await expect(selectWorkingSession(2)).resolves.toEqual({ ok: true });
    expect(academicSession.findFirst).toHaveBeenCalledWith({
      where: { id: 2, status: "ACTIVE" },
      select: { id: true },
    });
    expect(cookieJar.set).toHaveBeenCalledWith(
      WORKING_SESSION_COOKIE,
      "2",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/admin",
      }),
    );
  });

  it("refuses a session that is missing or inactive", async () => {
    academicSession.findFirst.mockResolvedValueOnce(null);
    await expect(selectWorkingSession(9)).resolves.toEqual({
      ok: false,
      error: SESSION_MESSAGES.unavailable,
    });
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, "2", null, undefined])(
    "refuses an id that isn't one (%j) without a lookup",
    async (id) => {
      const result = await selectWorkingSession(id);
      expect(result.ok).toBe(false);
      expect(academicSession.findFirst).not.toHaveBeenCalled();
      expect(cookieJar.set).not.toHaveBeenCalled();
    },
  );

  it("hides a database error behind a plain message", async () => {
    academicSession.findFirst.mockRejectedValueOnce(new Error("SQL boom"));
    await expect(selectWorkingSession(2)).resolves.toEqual({
      ok: false,
      error: SESSION_MESSAGES.switchFailed,
    });
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});
