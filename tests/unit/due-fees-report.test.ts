// A-60 Due Fees (BR-F2, BR-F5): which fees are due, their order, today's
// fine, the totals, the sheet's rows and the Filtering card's URL.
import { describe, expect, it } from "vitest";
import {
  type DueFeeRecord,
  dueFeeRow,
  dueFeesPdfName,
  dueFeesReport,
  isDueFee,
} from "@/features/reports/due-fees/rules";
import {
  dueFeesQuery,
  NO_DUE_FEES_FILTER,
  parseDueFeesSearch,
} from "@/features/reports/due-fees/schemas";
import { classFilterText } from "@/features/reports/rules";

const TODAY = "2026-12-21";

let nextId = 1;
function fee(overrides: Partial<DueFeeRecord> = {}): DueFeeRecord {
  return {
    id: nextId++,
    studentName: "Rhea Fisher",
    admissionNo: "2023121",
    classId: 1,
    className: "One",
    sectionName: "B",
    feesType: "November tuition",
    amount: 12000,
    discount: 0,
    tax: 0,
    paid: 0,
    status: "UNPAID",
    dueDate: "2026-12-10",
    fineType: "FIXED",
    finePercent: 0,
    fineAmount: 500,
    ...overrides,
  };
}

describe("isDueFee (BR-F5)", () => {
  it("takes an unpaid fee due before today", () => {
    expect(isDueFee(fee({ dueDate: "2026-12-20" }), TODAY)).toBe(true);
    expect(isDueFee(fee({ dueDate: "2025-01-01" }), TODAY)).toBe(true);
  });

  it("leaves out a fee due today or later: it isn't due yet", () => {
    expect(isDueFee(fee({ dueDate: TODAY }), TODAY)).toBe(false);
    expect(isDueFee(fee({ dueDate: "2026-12-22" }), TODAY)).toBe(false);
  });

  it("leaves out a PAID fee; PARTIAL counts as not paid", () => {
    expect(isDueFee(fee({ status: "PAID" }), TODAY)).toBe(false);
    expect(isDueFee(fee({ status: "PARTIAL" }), TODAY)).toBe(true);
  });
});

describe("dueFeesReport", () => {
  it("keeps only the due fees", () => {
    const due = fee({ dueDate: "2026-12-20" });
    const { lines } = dueFeesReport(
      [
        fee({ status: "PAID" }),
        fee({ dueDate: TODAY }),
        due,
        fee({ dueDate: "2027-01-10" }),
      ],
      TODAY,
    );
    expect(lines.map((line) => line.id)).toEqual([due.id]);
  });

  it("orders by class (the dropdown's id order), section, student, then due date", () => {
    const rows = [
      fee({ classId: 2, className: "Two", studentName: "Ann Able" }),
      fee({ classId: 1, sectionName: "B", studentName: "Zed Zee" }),
      fee({ classId: 1, sectionName: "a", studentName: "Mia Moe" }),
      fee({
        classId: 1,
        sectionName: "B",
        studentName: "bette Webb",
        dueDate: "2026-12-15",
      }),
      fee({
        classId: 1,
        sectionName: "B",
        studentName: "Bette Webb",
        dueDate: "2026-11-15",
      }),
    ];
    const { lines } = dueFeesReport(rows, TODAY);
    expect(
      lines.map((line) => [
        line.className,
        line.sectionName,
        line.studentName,
        line.dueDate,
      ]),
    ).toEqual([
      ["One", "a", "Mia Moe", "2026-12-10"],
      ["One", "B", "Bette Webb", "2026-11-15"],
      ["One", "B", "bette Webb", "2026-12-15"],
      ["One", "B", "Zed Zee", "2026-12-10"],
      ["Two", "B", "Ann Able", "2026-12-10"],
    ]);
  });

  it("works out the Payable and today's fine of each fee (fineOf)", () => {
    const { lines } = dueFeesReport(
      [
        fee({ amount: 12000, discount: 1000, tax: 250, fineAmount: 500 }),
        fee({ amount: 4500, fineType: "PERCENTAGE", finePercent: 250 }),
        fee({ amount: 6000, fineType: "NONE", fineAmount: 0 }),
      ],
      TODAY,
    );
    expect(lines.map((line) => [line.payable, line.fine])).toEqual([
      [11250, 500],
      // 2.5 % of 45.00 = 1.125, rounded half up to the cent.
      [4500, 113],
      [6000, 0],
    ]);
  });

  it("adds up the totals: Grand Total Due = Total Amount + Total Fine", () => {
    const { totals } = dueFeesReport(
      [
        fee({ amount: 12000 }),
        fee({ amount: 12000, studentName: "Bette Webb" }),
        fee({ amount: 4500, fineType: "PERCENTAGE", finePercent: 250 }),
      ],
      TODAY,
    );
    expect(totals).toEqual({ amount: 28500, fine: 1113, due: 29613 });
  });

  it("has zero totals without due fees", () => {
    expect(dueFeesReport([fee({ status: "PAID" })], TODAY)).toEqual({
      lines: [],
      totals: { amount: 0, fine: 0, due: 0 },
    });
  });
});

describe("dueFeeRow", () => {
  it("shows the class-section, the Payable and the fine as money", () => {
    const [line] = dueFeesReport([fee({ amount: 123456 })], TODAY).lines;
    if (!line) throw new Error("no line");
    expect(dueFeeRow(line)).toEqual({
      id: line.id,
      name: "Rhea Fisher",
      admissionNo: "2023121",
      classSection: "One (B)",
      feesType: "November tuition",
      amount: "1,234.56",
      fine: "5.00",
    });
  });

  it("has no fine badge without a fine", () => {
    const [line] = dueFeesReport(
      [fee({ fineType: "NONE", fineAmount: 0 })],
      TODAY,
    ).lines;
    if (!line) throw new Error("no line");
    expect(dueFeeRow(line).fine).toBeNull();
  });
});

it("names the PDF after the day it was made", () => {
  expect(dueFeesPdfName("2026-12-21")).toBe("due-fees-2026-12-21.pdf");
});

describe("the Filtering card's URL", () => {
  const choices = {
    classes: [
      {
        id: 1,
        label: "One",
        sections: [
          { id: 10, label: "A" },
          { id: 11, label: "B" },
        ],
      },
      { id: 2, label: "Two", sections: [{ id: 20, label: "A" }] },
    ],
    types: [
      { id: 7, label: "November tuition" },
      { id: 8, label: "Exam fee" },
    ],
  };

  it("filters nothing with no parameters: every due fee", () => {
    expect(parseDueFeesSearch({}, choices)).toEqual({
      values: NO_DUE_FEES_FILTER,
      search: { classId: null, sectionId: null, typeId: null },
      meta: { classSection: "All", feesType: "All" },
    });
  });

  it("takes a class alone (all its sections), with a section, and a fees type", () => {
    expect(parseDueFeesSearch({ class: "1" }, choices)).toMatchObject({
      search: { classId: 1, sectionId: null, typeId: null },
      meta: { classSection: "One", feesType: "All" },
    });
    expect(
      parseDueFeesSearch({ class: "1", section: "11", type: "7" }, choices),
    ).toEqual({
      values: { class: "1", section: "11", type: "7" },
      search: { classId: 1, sectionId: 11, typeId: 7 },
      meta: { classSection: "One (B)", feesType: "November tuition" },
    });
    expect(parseDueFeesSearch({ type: "8" }, choices)).toMatchObject({
      search: { classId: null, sectionId: null, typeId: 8 },
      meta: { classSection: "All", feesType: "Exam fee" },
    });
  });

  it("drops what the card doesn't offer", () => {
    // A section of another class, a section without a class, made-up ids.
    expect(
      parseDueFeesSearch({ class: "1", section: "20" }, choices).search,
    ).toEqual({ classId: 1, sectionId: null, typeId: null });
    expect(parseDueFeesSearch({ section: "10" }, choices).search).toEqual({
      classId: null,
      sectionId: null,
      typeId: null,
    });
    expect(
      parseDueFeesSearch({ class: "99", section: "10", type: "99" }, choices),
    ).toMatchObject({
      values: NO_DUE_FEES_FILTER,
      meta: { classSection: "All", feesType: "All" },
    });
    expect(
      parseDueFeesSearch({ class: "1abc", type: "-7" }, choices).search,
    ).toEqual({ classId: null, sectionId: null, typeId: null });
  });

  it("reads the first of repeated parameters", () => {
    expect(
      parseDueFeesSearch({ class: ["2", "1"], section: ["20"] }, choices)
        .search,
    ).toEqual({ classId: 2, sectionId: 20, typeId: null });
  });

  it("writes only the filters chosen, a section only with its class", () => {
    expect(dueFeesQuery(NO_DUE_FEES_FILTER)).toBe("");
    expect(dueFeesQuery({ class: "1", section: "11", type: "7" })).toBe(
      "class=1&section=11&type=7",
    );
    expect(dueFeesQuery({ class: "", section: "11", type: "" })).toBe("");
    expect(dueFeesQuery({ class: "1", section: "", type: "" })).toBe(
      "class=1",
    );
  });
});

describe("classFilterText", () => {
  it("is All, the class, or the class and section", () => {
    expect(classFilterText(null, null)).toBe("All");
    expect(classFilterText("One", null)).toBe("One");
    expect(classFilterText("One", "B")).toBe("One (B)");
  });
});
