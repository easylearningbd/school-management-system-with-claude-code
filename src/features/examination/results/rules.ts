// BR-E4/BR-E5 (OQ-16 defaults): a student's marksheet for one exam type,
// computed on every load from the marks, the active grade bands and the pass
// mark; nothing is stored. Decimal throughout; text only at the edge (the
// *Label helpers). Pure, so the student's page, the Student Details tabs and
// the tests share it.
//   - subject % = obtained ÷ full × 100;
//   - passed = % ≥ the pass mark (exact Decimal compare);
//   - a failed or Absent subject: grade "F", point 0.00;
//   - otherwise the active band where percentFrom ≤ floor(%) ≤ percentUpto
//     (79.5 → the 70–79 band); no such band: grade "-", point 0.00;
//   - GPA = the average point of every subject, rounded half-up to 2
//     decimals, capped at the highest active point; any failed or Absent
//     subject: Result Fail and GPA 0.00, otherwise Pass;
//   - optional subjects count like the others (no 4th-subject rule yet).
import { Prisma } from "@/generated/prisma/browser";
import { markLabel, type Decimal } from "../exam-assign/rules";
import { fileNamePart } from "@/features/routines/class-routine/rules";

type DecimalLike = Decimal | string | number;

export const FAIL_GRADE = "F";
export const NO_GRADE = "-";
export const ABSENT = "Absent";

export type SubjectType = "THEORY" | "PRACTICAL";

/** One exam assign of the exam type, with the student's entry (or none). */
export type SubjectMarks = {
  code: string;
  name: string;
  type: SubjectType;
  /** The assign's total mark. */
  full: DecimalLike;
  /** null: not entered yet. */
  entry: null | { absent: true } | { absent: false; obtained: DecimalLike };
};

/** An active grade band (inactive ones are not given). */
export type ScaleBand = {
  name: string;
  point: DecimalLike;
  percentFrom: number;
  percentUpto: number;
};

export type MarksheetRow = {
  code: string;
  name: string;
  type: SubjectType;
  full: Decimal;
  /** "Absent", or null when not entered yet. */
  obtained: Decimal | typeof ABSENT | null;
  percent: Decimal | null;
  grade: string | null;
  point: Decimal | null;
  passed: boolean | null;
};

export type MarksheetStatus = "none" | "incomplete" | "complete";

export type MarksheetSummary = {
  /** none: no subject entered; incomplete: some; complete: every one. */
  status: MarksheetStatus;
  /** Over the entered subjects (Absent counts 0). */
  totalObtained: Decimal;
  totalFull: Decimal;
  /** null when nothing is entered. */
  percentage: Decimal | null;
  /** Only when complete. */
  gpa: Decimal | null;
  /** Only when complete. */
  result: "Pass" | "Fail" | null;
};

export type Marksheet = { rows: MarksheetRow[]; summary: MarksheetSummary };

const ZERO = new Prisma.Decimal(0);
const HUNDRED = new Prisma.Decimal(100);

function decimal(value: DecimalLike): Decimal {
  return new Prisma.Decimal(value);
}

/** The active band whose range holds floor(percent), or null. */
export function bandFor(
  percent: Decimal,
  bands: readonly ScaleBand[],
): ScaleBand | null {
  const whole = percent.floor().toNumber();
  return (
    bands.find(
      (band) => band.percentFrom <= whole && whole <= band.percentUpto,
    ) ?? null
  );
}

function rowOf(
  subject: SubjectMarks,
  bands: readonly ScaleBand[],
  passMark: Decimal,
): MarksheetRow {
  const full = decimal(subject.full);
  const base = {
    code: subject.code,
    name: subject.name,
    type: subject.type,
    full,
  };
  const { entry } = subject;
  if (entry === null) {
    return {
      ...base,
      obtained: null,
      percent: null,
      grade: null,
      point: null,
      passed: null,
    };
  }
  if (entry.absent) {
    return {
      ...base,
      obtained: ABSENT,
      percent: ZERO,
      grade: FAIL_GRADE,
      point: ZERO,
      passed: false,
    };
  }
  const obtained = decimal(entry.obtained);
  const percent = full.gt(0) ? obtained.div(full).times(HUNDRED) : ZERO;
  const passed = percent.gte(passMark);
  if (!passed) {
    return {
      ...base,
      obtained,
      percent,
      grade: FAIL_GRADE,
      point: ZERO,
      passed,
    };
  }
  const band = bandFor(percent, bands);
  return {
    ...base,
    obtained,
    percent,
    grade: band ? band.name : NO_GRADE,
    point: band ? decimal(band.point) : ZERO,
    passed,
  };
}

/** The marksheet of one student for one exam type (see the rules above). */
export function buildMarksheet({
  subjects,
  grades,
  passMark,
}: {
  subjects: readonly SubjectMarks[];
  grades: readonly ScaleBand[];
  passMark: DecimalLike;
}): Marksheet {
  const pass = decimal(passMark);
  const rows = subjects.map((subject) => rowOf(subject, grades, pass));
  const entered = rows.filter((row) => row.obtained !== null);
  const status: MarksheetStatus =
    entered.length === 0
      ? "none"
      : entered.length === rows.length
        ? "complete"
        : "incomplete";
  const totalObtained = entered.reduce(
    (sum, row) =>
      row.obtained === null || row.obtained === ABSENT
        ? sum
        : sum.plus(row.obtained),
    ZERO,
  );
  const totalFull = entered.reduce((sum, row) => sum.plus(row.full), ZERO);
  const percentage = totalFull.gt(0)
    ? totalObtained.div(totalFull).times(HUNDRED)
    : entered.length > 0
      ? ZERO
      : null;

  let gpa: Decimal | null = null;
  let result: MarksheetSummary["result"] = null;
  if (status === "complete") {
    const failed = rows.some((row) => row.passed === false);
    result = failed ? "Fail" : "Pass";
    if (failed) {
      gpa = ZERO;
    } else {
      const sum = rows.reduce(
        (total, row) => total.plus(row.point ?? ZERO),
        ZERO,
      );
      const cap = grades.reduce(
        (top, band) => Prisma.Decimal.max(top, decimal(band.point)),
        ZERO,
      );
      gpa = Prisma.Decimal.min(
        sum.div(rows.length).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
        cap,
      );
    }
  }

  return {
    rows,
    summary: { status, totalObtained, totalFull, percentage, gpa, result },
  };
}

// ---------------------------------------------------------------- Labels

/** "77", "33.50", or "Absent" / "-" for a row without a mark. */
export function obtainedLabel(row: MarksheetRow): string {
  if (row.obtained === null) return NO_GRADE;
  if (row.obtained === ABSENT) return ABSENT;
  return markLabel(row.obtained);
}

/** "5.00", or "-" when there is none. */
export function pointLabel(point: Decimal | null): string {
  return point === null
    ? NO_GRADE
    : point.toFixed(2, Prisma.Decimal.ROUND_HALF_UP);
}

/** "82.50%", or "-". */
export function percentageLabel(percentage: Decimal | null): string {
  return percentage === null
    ? NO_GRADE
    : `${percentage.toFixed(2, Prisma.Decimal.ROUND_HALF_UP)}%`;
}

/** "412.50 / 500". */
export function totalLabel(summary: MarksheetSummary): string {
  return `${markLabel(summary.totalObtained)} / ${markLabel(summary.totalFull)}`;
}

// ---------------------------------------------------------------- As text

/** "Theory" / "Practical", as the Result tab's Type column shows it. */
export const SUBJECT_TYPE_LABEL: Record<SubjectType, string> = {
  THEORY: "Theory",
  PRACTICAL: "Practical",
};

/** A marksheet row as the pages show it (a Decimal can't go to the client). */
export type MarksheetLine = {
  code: string;
  name: string;
  type: string;
  /** "100" */
  full: string;
  /** "77", "Absent" or "-". */
  obtained: string;
  /** "77 / 100", "Absent" or "-" (the Result tab's Mark). */
  mark: string;
  absent: boolean;
  /** "A+", "F", "-". */
  grade: string;
  /** "5.00", "-". */
  point: string;
};

export type MarksheetText = {
  status: MarksheetStatus;
  lines: MarksheetLine[];
  /** "412.50 / 500" */
  total: string;
  /** "82.50%" or "-" */
  percentage: string;
  /** "4.60", or "-" until complete. */
  gpa: string;
  /** "Pass", "Fail", or "Incomplete" until complete ("-" with nothing entered). */
  result: string;
};

export function marksheetText({ rows, summary }: Marksheet): MarksheetText {
  return {
    status: summary.status,
    lines: rows.map((row) => {
      const obtained = obtainedLabel(row);
      return {
        code: row.code,
        name: row.name,
        type: SUBJECT_TYPE_LABEL[row.type],
        full: markLabel(row.full),
        obtained,
        mark:
          row.obtained === null || row.obtained === ABSENT
            ? obtained
            : `${obtained} / ${markLabel(row.full)}`,
        absent: row.obtained === ABSENT,
        grade: row.grade ?? NO_GRADE,
        point: pointLabel(row.point),
      };
    }),
    total: totalLabel(summary),
    percentage: percentageLabel(summary.percentage),
    gpa: pointLabel(summary.gpa),
    result:
      summary.result ??
      (summary.status === "incomplete" ? "Incomplete" : NO_GRADE),
  };
}

export const RESULT_MESSAGES = {
  notPublished: "Result not published yet",
  notPublishedDetail:
    "Your marksheet appears here once the marks of every subject are entered.",
  pdfFailed: "We couldn't make the PDF. Please try again.",
  noResults: "No results yet",
} as const;

/** "marksheet-final-exam-2023316.pdf" */
export function marksheetPdfName(
  examTypeName: string,
  admissionNo: string,
): string {
  return `marksheet-${fileNamePart(examTypeName)}-${fileNamePart(admissionNo)}.pdf`;
}
