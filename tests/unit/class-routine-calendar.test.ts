// The Class Routine calendar's pure pieces (T-04): the URL filters, the
// cells, the legend's order and the subject colours.
import { describe, expect, it } from "vitest";
import {
  cellKey,
  legendSubjects,
  parseCellKey,
  parseRoutineFilters,
  periodsByCell,
  routineHref,
  SUBJECT_COLORS,
  subjectColor,
} from "@/features/routines/class-routine/calendar";

const CLASSES = [
  {
    id: 3,
    label: "Three",
    sections: [
      { id: 1, label: "A" },
      { id: 2, label: "B" },
    ],
  },
  { id: 4, label: "Four", sections: [{ id: 1, label: "A" }] },
];
const TODAY = "2026-12-17";

describe("parseRoutineFilters", () => {
  it("reads real choices and the week's Saturday", () => {
    expect(
      parseRoutineFilters(
        { class: "3", section: "2", shift: "5", week: "2026-12-25" },
        CLASSES,
        [5, 6],
        TODAY,
      ),
    ).toEqual({ classId: 3, sectionId: 2, shiftId: 5, week: "2026-12-19" });
  });

  it("ignores what isn't a choice; no week is this week", () => {
    expect(
      parseRoutineFilters(
        { class: "9", section: "2", shift: "7", week: "soon" },
        CLASSES,
        [5],
        TODAY,
      ),
    ).toEqual({
      classId: null,
      sectionId: null,
      shiftId: null,
      week: "2026-12-12",
    });
    // Section 2 isn't linked to Four in Class Setup.
    expect(
      parseRoutineFilters({ class: "4", section: "2" }, CLASSES, [], TODAY),
    ).toMatchObject({
      classId: 4,
      sectionId: null,
    });
    // Repeated or malformed parameters.
    expect(
      parseRoutineFilters(
        { class: ["3", "4"], section: "01", shift: "5x" },
        CLASSES,
        [5],
        TODAY,
      ),
    ).toMatchObject({ classId: null, sectionId: null, shiftId: null });
  });
});

describe("routineHref", () => {
  it("keeps only the filters that are set", () => {
    expect(
      routineHref("/admin/routines/class-routine", {
        classId: 3,
        sectionId: 2,
        shiftId: null,
        week: "2026-12-12",
      }),
    ).toBe("/admin/routines/class-routine?class=3&section=2&week=2026-12-12");
    expect(
      routineHref("/teacher/routines/class-routine/new", { classId: null }),
    ).toBe("/teacher/routines/class-routine/new");
  });
});

describe("cells", () => {
  it("round-trips a cell key and refuses anything else", () => {
    expect(parseCellKey(cellKey("SUN", 12))).toEqual({
      day: "SUN",
      timeScheduleId: 12,
    });
    for (const bad of ["", "SUN", "SUNDAY:12", "SUN:0", "SUN:x", "period:4"]) {
      expect(parseCellKey(bad)).toBeNull();
    }
  });

  it("finds each period by its cell", () => {
    const cells = periodsByCell([
      { id: 1, day: "SAT" as const, timeScheduleId: 10 },
      { id: 2, day: "MON" as const, timeScheduleId: 20 },
    ]);
    expect(cells.get(cellKey("MON", 20))?.id).toBe(2);
    expect(cells.get(cellKey("MON", 10))).toBeUndefined();
  });
});

describe("legendSubjects", () => {
  it("lists each subject once, as the grid shows them: Saturday first, then by slot", () => {
    const period = (
      day: "SAT" | "SUN" | "FRI",
      slot: number,
      id: number,
      name: string,
    ) => ({
      day,
      timeScheduleId: slot,
      subjectId: id,
      subjectName: name,
    });
    expect(
      legendSubjects(
        [
          period("FRI", 10, 4, "Art"),
          period("SUN", 30, 2, "Physics"),
          period("SUN", 10, 3, "Chemistry"),
          period("SAT", 30, 2, "Physics"),
          // A slot the grid doesn't show isn't listed.
          period("SAT", 99, 5, "Hidden"),
        ],
        [10, 30],
      ),
    ).toEqual([
      { id: 2, name: "Physics" },
      { id: 3, name: "Chemistry" },
      { id: 4, name: "Art" },
    ]);
  });
});

describe("subjectColor", () => {
  it("is the same for a subject every time, and differs for neighbours", () => {
    expect(subjectColor(7)).toBe(subjectColor(7));
    expect(subjectColor(7)).not.toBe(subjectColor(8));
    expect(subjectColor(SUBJECT_COLORS.length + 1)).toBe(subjectColor(1));
    expect(SUBJECT_COLORS.length).toBeGreaterThanOrEqual(6);
  });
});
