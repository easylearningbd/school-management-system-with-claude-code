// Every server action of the academic setup pages checks the admin role
// before it reads or writes anything (CLAUDE.md §6, PRD §2.2). The test runs
// over all exported actions, so one added later is covered too.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

// Any model the actions use gets this table; every call is recorded.
const tableCalls = vi.fn();
vi.mock("@/lib/db", () => {
  const table = new Proxy(
    {},
    {
      get:
        (_target, method) =>
        (...args: unknown[]) => {
          tableCalls(method, ...args);
          return Promise.resolve(
            method === "findMany" ? [] : { id: 1, count: 1 },
          );
        },
    },
  );
  return { prisma: new Proxy({}, { get: () => table }) };
});

const { requireRole } = await import("@/lib/permissions");
const actions = await import("@/features/academic/actions");

// Good input for each action. A new bulk delete must be listed here, or its
// "checks the role before the table" test fails (ids it can't read).
const BULK_DELETES = new Set(["deleteClasses", "deleteSections"]);
const VALUES = { name: "ZZ Test", status: "ACTIVE" };
function argsFor(name: string): [unknown, unknown?] {
  if (BULK_DELETES.has(name)) return [[1, 2]];
  if (name.startsWith("delete")) return [1];
  if (name.startsWith("update")) return [1, VALUES];
  return [VALUES];
}

// Every action takes one or two unknown arguments.
type Action = (first: unknown, second?: unknown) => Promise<unknown>;
const entries: [string, Action][] = [];
for (const [name, value] of Object.entries(actions)) {
  if (typeof value === "function") entries.push([name, value]);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("academic server actions", () => {
  it("are all here", () => {
    expect(entries.map(([name]) => name)).toEqual(
      expect.arrayContaining([
        "createClass",
        "updateClass",
        "deleteClass",
        "deleteClasses",
        "createSection",
        "updateSection",
        "deleteSection",
        "deleteSections",
        "createShift",
        "updateShift",
        "deleteShift",
      ]),
    );
    // Shift.png has no row checkboxes, so there is no bulk delete to call.
    expect(entries.map(([name]) => name)).not.toContain("deleteShifts");
  });

  it.each(entries)("%s refuses anyone but an admin", async (name, action) => {
    // requireRole redirects (throws) for a non-admin or a signed-out user.
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(action(...argsFor(name))).rejects.toThrow("NEXT_REDIRECT");
    expect(requireRole).toHaveBeenCalledWith("admin");
    expect(tableCalls).not.toHaveBeenCalled();
  });

  it.each(entries)(
    "%s checks the role before the table",
    async (name, action) => {
      vi.mocked(requireRole).mockImplementationOnce(async () => {
        expect(tableCalls).not.toHaveBeenCalled();
        return {} as never;
      });
      await action(...argsFor(name));
      expect(requireRole).toHaveBeenCalledExactlyOnceWith("admin");
      expect(tableCalls).toHaveBeenCalled();
    },
  );
});
