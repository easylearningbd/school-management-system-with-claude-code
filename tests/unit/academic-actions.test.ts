// Every server action of the admin setup pages (Academic, and Student
// Category under Student Info) checks the admin role before it reads or
// writes anything (CLAUDE.md §6, PRD §2.2). The test runs over all exported
// actions of each module, so one added later is covered too.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: async () => ({ id: 1, name: "2026" }),
}));

// Any model the actions use gets this table; every call is recorded. A
// transaction runs its callback against the same recording client.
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
  const prisma: unknown = new Proxy(
    {},
    {
      get: (_target, key) =>
        key === "$transaction"
          ? (run: (tx: unknown) => Promise<unknown>) => {
              tableCalls("$transaction");
              return run(prisma);
            }
          : table,
    },
  );
  return { prisma };
});

const { requireRole } = await import("@/lib/permissions");

// Each module's actions, with good input for them. A new bulk delete must be
// listed in BULK_DELETES, or its "checks the role before the table" test
// fails (ids it can't read).
const MODULES = [
  {
    actions: await import("@/features/academic/actions"),
    values: { name: "ZZ Test", status: "ACTIVE" },
    names: [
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
    ],
  },
  {
    actions: await import("@/features/academic/class-setup/actions"),
    values: { classId: "1", sectionIds: [1], status: "ACTIVE" },
    names: ["createClassSetup", "updateClassSetup", "deleteClassSetup"],
  },
  {
    actions: await import("@/features/academic/subjects/actions"),
    values: {
      name: "ZZ Test",
      code: "ZZ-1",
      category: "MANDATORY",
      type: "THEORY",
      status: "ACTIVE",
    },
    names: ["createSubject", "updateSubject", "deleteSubject"],
  },
  {
    actions: await import("@/features/academic/class-rooms/actions"),
    values: { roomNo: "ZZ 1", capacity: "40", status: "ACTIVE" },
    names: ["createClassRoom", "updateClassRoom", "deleteClassRoom"],
  },
  {
    actions: await import("@/features/academic/time-schedules/actions"),
    values: {
      type: "CLASS",
      status: "ACTIVE",
      startTime: "22:00",
      endTime: "22:30",
    },
    names: ["createTimeSchedule", "updateTimeSchedule", "deleteTimeSchedule"],
  },
  {
    actions: await import("@/features/academic/subject-assign/actions"),
    values: {
      classId: "1",
      sectionId: "1",
      status: "ACTIVE",
      rows: [{ subjectId: "1", teacherId: "teacher1" }],
    },
    names: [
      "createSubjectAssign",
      "updateSubjectAssign",
      "deleteSubjectAssign",
    ],
  },
  {
    actions: await import("@/features/students/categories/actions"),
    values: { name: "ZZ Test", status: "ACTIVE" },
    names: [
      "createStudentCategory",
      "updateStudentCategory",
      "deleteStudentCategory",
    ],
  },
];
const BULK_DELETES = new Set(["deleteClasses", "deleteSections"]);

function argsFor(name: string, values: unknown): [unknown, unknown?] {
  if (BULK_DELETES.has(name)) return [[1, 2]];
  if (name.startsWith("delete")) return [1];
  if (name.startsWith("update")) return [1, values];
  return [values];
}

// Every action takes one or two unknown arguments.
type Action = (first: unknown, second?: unknown) => Promise<unknown>;
const entries: [string, Action, unknown][] = [];
for (const { actions, values } of MODULES) {
  for (const [name, value] of Object.entries(actions)) {
    if (typeof value === "function") entries.push([name, value, values]);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("admin setup server actions", () => {
  it("are all here", () => {
    const names = entries.map(([name]) => name);
    expect(names).toEqual(
      expect.arrayContaining(MODULES.flatMap((module) => module.names)),
    );
    // Shift.png has no row checkboxes, so there is no bulk delete to call.
    expect(names).not.toContain("deleteShifts");
  });

  it.each(entries)(
    "%s refuses anyone but an admin",
    async (name, action, values) => {
      // requireRole redirects (throws) for a non-admin or a signed-out user.
      vi.mocked(requireRole).mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
      await expect(action(...argsFor(name, values))).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(requireRole).toHaveBeenCalledWith("admin");
      expect(tableCalls).not.toHaveBeenCalled();
    },
  );

  it.each(entries)(
    "%s checks the role before the table",
    async (name, action, values) => {
      vi.mocked(requireRole).mockImplementationOnce(async () => {
        expect(tableCalls).not.toHaveBeenCalled();
        return {} as never;
      });
      await action(...argsFor(name, values));
      expect(requireRole).toHaveBeenCalledExactlyOnceWith("admin");
      expect(tableCalls).toHaveBeenCalled();
    },
  );
});
