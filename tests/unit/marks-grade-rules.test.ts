// A-19/A-20 Marks Grade: the form's schema and the scale's pure rules
// (BR-E1 bands and coverage, BR-E4 the grade of a percentage).
import { describe, expect, it } from "vitest";
import {
  coverageGaps,
  coverageMessage,
  gradeForPercent,
  normalizePoint,
  overlapMessage,
  overlappingGrades,
  type GradeBand,
} from "@/features/examination/marks-grades/rules";
import {
  MARKS_GRADE_MESSAGES as M,
  marksGradeSchema,
} from "@/features/examination/marks-grades/schemas";
import { BASE_MARKS_GRADES } from "../../prisma/seed-exam";

/** The seeded scale, A+ (id 1) to F (id 7), all Active. */
const SCALE: GradeBand[] = BASE_MARKS_GRADES.map((grade, index) => ({
  id: index + 1,
  name: grade.name,
  percentFrom: grade.percentFrom,
  percentUpto: grade.percentUpto,
  status: "ACTIVE",
}));
const byName = (name: string) => {
  const grade = SCALE.find((g) => g.name === name);
  if (!grade) throw new Error(`no grade ${name}`);
  return grade;
};

const VALID = {
  name: "ZZ1",
  point: "4.50",
  percentFrom: "75",
  percentUpto: "85",
  remarks: "",
  status: "INACTIVE",
};

/** The message the schema gives `field` for these values, or undefined. */
function errorOf(input: Record<string, unknown>, field: string) {
  const parsed = marksGradeSchema.safeParse({ ...VALID, ...input });
  if (parsed.success) return undefined;
  return parsed.error.issues.find((issue) => issue.path[0] === field)?.message;
}

describe("the Marks Grade form schema", () => {
  it("saves trimmed values: the point as 2 decimals, the percents as numbers, empty remarks as null", () => {
    expect(
      marksGradeSchema.parse({
        ...VALID,
        name: "  A+ ",
        point: " 5 ",
        percentFrom: " 80",
        percentUpto: 100,
        remarks: "   ",
      }),
    ).toEqual({
      name: "A+",
      point: "5.00",
      percentFrom: 80,
      percentUpto: 100,
      remarks: null,
      status: "INACTIVE",
    });
  });

  it("parses its own output again (the form sends the parsed values)", () => {
    const once = marksGradeSchema.parse({ ...VALID, remarks: "Good" });
    expect(marksGradeSchema.parse(once)).toEqual(once);
  });

  it.each(["5.00", "5", "0", "0.00", "2.5", "4.55"])(
    "accepts the point %j",
    (point) => {
      expect(errorOf({ point }, "point")).toBeUndefined();
    },
  );

  it.each(["5.01", "2.555", "-1", "6", "abc", "1e2", "4.", ".5", "1,5"])(
    "refuses the point %j",
    (point) => {
      expect(errorOf({ point }, "point")).toBe(M.pointRange);
    },
  );

  it("asks for a point", () => {
    expect(errorOf({ point: "" }, "point")).toBe(M.pointRequired);
    expect(errorOf({ point: undefined }, "point")).toBe(M.pointRequired);
  });

  it.each([
    ["0", 0],
    ["100", 100],
    [42, 42],
  ])("accepts the percent %j", (percent, saved) => {
    const values = marksGradeSchema.parse({
      ...VALID,
      percentFrom: percent,
      percentUpto: 100,
    });
    expect(values.percentFrom).toBe(saved);
  });

  it.each(["101", "7.5", "-1", "abc", 7.5, 101])(
    "refuses the percent %j, From and Upto alike",
    (percent) => {
      expect(errorOf({ percentFrom: percent }, "percentFrom")).toBe(
        M.fromRange,
      );
      expect(
        errorOf({ percentFrom: "0", percentUpto: percent }, "percentUpto"),
      ).toBe(M.uptoRange);
    },
  );

  it("asks for both percents", () => {
    expect(errorOf({ percentFrom: "" }, "percentFrom")).toBe(M.fromRequired);
    expect(errorOf({ percentUpto: " " }, "percentUpto")).toBe(M.uptoRequired);
  });

  it("puts From after Upto under Percent Upto; equal ends are fine", () => {
    expect(
      errorOf({ percentFrom: "90", percentUpto: "80" }, "percentUpto"),
    ).toBe("Percent Upto must be greater than or equal to Percent From");
    expect(
      errorOf({ percentFrom: "90", percentUpto: "90" }, "percentUpto"),
    ).toBeUndefined();
  });

  it("takes a name of 20 characters, not 21, and not an empty one", () => {
    expect(errorOf({ name: "x".repeat(20) }, "name")).toBeUndefined();
    expect(errorOf({ name: "x".repeat(21) }, "name")).toBe(
      "Name must be 20 characters or less",
    );
    expect(errorOf({ name: "   " }, "name")).toBe("Name is required");
  });

  it("takes remarks up to 255 characters, and a status", () => {
    expect(errorOf({ remarks: "r".repeat(255) }, "remarks")).toBeUndefined();
    expect(errorOf({ remarks: "r".repeat(256) }, "remarks")).toBe(
      "Remarks must be 255 characters or less",
    );
    expect(errorOf({ status: "" }, "status")).toBe("Status is required");
  });
});

describe("normalizePoint", () => {
  it.each([
    ["4.5", "4.50"],
    ["05", "5.00"],
    ["0.05", "0.05"],
    ["3.10", "3.10"],
  ])("saves %j as %j", (text, saved) => {
    expect(normalizePoint(text)).toBe(saved);
  });

  it("refuses a run of digits before it can lose precision", () => {
    expect(normalizePoint("99999999999999999999")).toBeNull();
  });
});

describe("overlappingGrades (BR-E1)", () => {
  it("treats touching ends as an overlap only when they share a percent", () => {
    // A is 70–79: 79 overlaps it, 80 doesn't (that is A+).
    expect(
      overlappingGrades({ percentFrom: 79, percentUpto: 79 }, SCALE),
    ).toEqual([byName("A")]);
    expect(
      overlappingGrades({ percentFrom: 80, percentUpto: 80 }, SCALE),
    ).toEqual([byName("A+")]);
  });

  it("finds a band inside another, and one around others", () => {
    expect(
      overlappingGrades({ percentFrom: 72, percentUpto: 75 }, SCALE),
    ).toEqual([byName("A")]);
    expect(
      overlappingGrades({ percentFrom: 45, percentUpto: 65 }, SCALE).map(
        (g) => g.name,
      ),
    ).toEqual(["C", "B", "A-"]);
  });

  it("ignores inactive grades", () => {
    const withInactiveD = SCALE.map((grade) =>
      grade.name === "D" ? { ...grade, status: "INACTIVE" as const } : grade,
    );
    expect(
      overlappingGrades({ percentFrom: 33, percentUpto: 39 }, withInactiveD),
    ).toEqual([]);
  });

  it("leaves out the grade being edited", () => {
    const a = byName("A");
    expect(
      overlappingGrades({ percentFrom: 70, percentUpto: 79 }, SCALE, a.id),
    ).toEqual([]);
    expect(
      overlappingGrades({ percentFrom: 70, percentUpto: 80 }, SCALE, a.id),
    ).toEqual([byName("A+")]);
  });

  it("names every clash, lowest band first", () => {
    const range = { percentFrom: 75, percentUpto: 85 };
    expect(overlapMessage(range, overlappingGrades(range, SCALE))).toBe(
      "75–85 overlaps A (70–79) and A+ (80–100).",
    );
    const wide = { percentFrom: 30, percentUpto: 55 };
    expect(overlapMessage(wide, overlappingGrades(wide, SCALE))).toBe(
      "30–55 overlaps F (0–32), D (33–39), C (40–49) and B (50–59).",
    );
  });
});

describe("coverageGaps (BR-E1)", () => {
  it("finds none in the seeded scale", () => {
    expect(coverageGaps(SCALE)).toEqual([]);
  });

  it("finds 33–39 without D, and counts an inactive D as missing", () => {
    expect(coverageGaps(SCALE.filter((g) => g.name !== "D"))).toEqual([
      { from: 33, upto: 39 },
    ]);
    const inactiveD = SCALE.map((grade) =>
      grade.name === "D" ? { ...grade, status: "INACTIVE" as const } : grade,
    );
    expect(coverageMessage(coverageGaps(inactiveD))).toBe(
      "Active grades don't cover: 33–39.",
    );
  });

  it("joins runs and single percents in order", () => {
    const grades: GradeBand[] = [
      { id: 1, name: "X", percentFrom: 0, percentUpto: 32, status: "ACTIVE" },
      { id: 2, name: "Y", percentFrom: 35, percentUpto: 89, status: "ACTIVE" },
      { id: 3, name: "Z", percentFrom: 91, percentUpto: 100, status: "ACTIVE" },
    ];
    expect(coverageMessage(coverageGaps(grades))).toBe(
      "Active grades don't cover: 33–34, 90.",
    );
    expect(coverageMessage(coverageGaps([]))).toBe(
      "Active grades don't cover: 0–100.",
    );
  });
});

describe("gradeForPercent (BR-E4)", () => {
  it.each([
    [100, "A+"],
    [80, "A+"],
    [79.5, "A"],
    [79, "A"],
    [33, "D"],
    [32.99, "F"],
    [0, "F"],
  ])("gives %d the grade %s", (percent, name) => {
    expect(gradeForPercent(percent, SCALE)?.name).toBe(name);
  });

  it("gives nothing below the lowest band, or for a percentage that isn't one", () => {
    const withoutF = SCALE.filter((g) => g.name !== "F");
    expect(gradeForPercent(20, withoutF)).toBeNull();
    expect(gradeForPercent(32.99, withoutF)).toBeNull();
    expect(gradeForPercent(Number.NaN, SCALE)).toBeNull();
  });

  it("uses active grades only", () => {
    const inactiveA = SCALE.map((grade) =>
      grade.name === "A" ? { ...grade, status: "INACTIVE" as const } : grade,
    );
    expect(gradeForPercent(75, inactiveA)?.name).toBe("A-");
  });
});
