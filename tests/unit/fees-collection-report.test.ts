// A-61 Fees Collection: the date range rules, the order, the totals and the
// "By payment method" breakdown, the sheet's rows and the Filtering card's
// URL.
import { describe, expect, it } from "vitest";
import {
  type CollectedPaymentRecord,
  collectedPaymentRow,
  dateRangeIssues,
  dateRangeText,
  defaultRange,
  FEES_COLLECTION_MESSAGES as M,
  feesCollectionPdfName,
  feesCollectionReport,
  rangeDays,
  referenceText,
} from "@/features/reports/fees-collection/rules";
import {
  collectionDefaults,
  collectionQuery,
  collectionSearchSchema,
  parseCollectionSearch,
} from "@/features/reports/fees-collection/schemas";

const TODAY = "2026-12-21";

describe("the date range", () => {
  it("defaults to the 1st of this month to today", () => {
    expect(defaultRange(TODAY)).toEqual({ from: "2026-12-01", to: TODAY });
    expect(defaultRange("2026-12-01")).toEqual({
      from: "2026-12-01",
      to: "2026-12-01",
    });
  });

  it("counts both days", () => {
    expect(rangeDays("2026-12-01", "2026-12-21")).toBe(21);
    expect(rangeDays("2026-12-21", "2026-12-21")).toBe(1);
    expect(rangeDays("2025-12-22", "2026-12-21")).toBe(365);
    expect(rangeDays("2024-01-01", "2024-12-31")).toBe(366);
  });

  it("takes a sound range: one day, a month, up to 366 days, To today", () => {
    expect(dateRangeIssues(TODAY, TODAY, TODAY)).toEqual({});
    expect(dateRangeIssues("2026-12-01", "2026-12-20", TODAY)).toEqual({});
    expect(dateRangeIssues("2025-12-21", TODAY, TODAY)).toEqual({});
    expect(dateRangeIssues("2024-01-01", "2024-12-31", TODAY)).toEqual({});
  });

  it("needs both dates, real ones", () => {
    expect(dateRangeIssues("", "", TODAY)).toEqual({
      from: M.fromRequired,
      to: M.toRequired,
    });
    expect(dateRangeIssues("", TODAY, TODAY)).toEqual({
      from: "From date is required",
    });
    expect(dateRangeIssues("2026-12-01", "", TODAY)).toEqual({
      to: "To date is required",
    });
    expect(dateRangeIssues("2026-02-30", "2026-13-01", TODAY)).toEqual({
      from: M.dateInvalid,
      to: M.dateInvalid,
    });
  });

  it("refuses To in the future, To before From, and more than a year", () => {
    expect(dateRangeIssues("2026-12-01", "2026-12-22", TODAY)).toEqual({
      to: "To date can't be in the future",
    });
    expect(dateRangeIssues("2026-12-10", "2026-12-09", TODAY)).toEqual({
      to: "To date can't be before From date",
    });
    // A From in the future is a To before it.
    expect(dateRangeIssues("2026-12-22", TODAY, TODAY)).toEqual({
      to: M.toBeforeFrom,
    });
    expect(dateRangeIssues("2025-12-20", TODAY, TODAY)).toEqual({
      to: "The date range can be at most 1 year",
    });
  });
});

let nextId = 1;
function payment(
  overrides: Partial<CollectedPaymentRecord> = {},
): CollectedPaymentRecord {
  return {
    id: nextId++,
    paymentDate: "2026-12-05",
    studentName: "Rhea Fisher",
    admissionNo: "2023121",
    className: "One",
    sectionName: "B",
    feesType: "November tuition",
    method: "CASH",
    referenceNo: null,
    amount: 12000,
    discount: 0,
    tax: 0,
    fine: 0,
    totalPaid: 12000,
    ...overrides,
  };
}

describe("feesCollectionReport", () => {
  it("orders by payment date (newest first), student, then the order saved", () => {
    const rows = [
      payment({ paymentDate: "2026-12-03", studentName: "Ann Able" }),
      payment({ paymentDate: "2026-12-05", studentName: "Zed Zee" }),
      payment({ paymentDate: "2026-12-05", studentName: "bette Webb" }),
      payment({ paymentDate: "2026-12-05", studentName: "Bette Webb" }),
    ];
    const { lines } = feesCollectionReport(rows);
    expect(lines.map((line) => line.id)).toEqual([
      rows[2]?.id,
      rows[3]?.id,
      rows[1]?.id,
      rows[0]?.id,
    ]);
  });

  it("adds up Amount (− Discount + Tax), the saved fines, the totals paid, and each method", () => {
    const { lines, totals } = feesCollectionReport([
      payment({
        amount: 12000,
        discount: 1000,
        tax: 250,
        fine: 500,
        totalPaid: 11750,
      }),
      payment({ method: "ONLINE", amount: 4500, fine: 113, totalPaid: 4613 }),
      payment({ method: "CASH", amount: 6000, totalPaid: 6000 }),
    ]);
    expect(lines.map((line) => line.payable)).toEqual([11250, 4500, 6000]);
    expect(totals).toEqual({
      amount: 21750,
      fine: 613,
      total: 22363,
      byMethod: [
        { method: "CASH", count: 2, total: 17750 },
        { method: "ONLINE", count: 1, total: 4613 },
        { method: "CHEQUE", count: 0, total: 0 },
      ],
    });
    // The methods add up to the Grand Total Collected.
    expect(totals.byMethod.reduce((sum, line) => sum + line.total, 0)).toBe(
      totals.total,
    );
  });

  it("has every method at 0 without payments", () => {
    expect(feesCollectionReport([])).toEqual({
      lines: [],
      totals: {
        amount: 0,
        fine: 0,
        total: 0,
        byMethod: [
          { method: "CASH", count: 0, total: 0 },
          { method: "ONLINE", count: 0, total: 0 },
          { method: "CHEQUE", count: 0, total: 0 },
        ],
      },
    });
  });
});

describe("the sheet's rows", () => {
  it("shows the date, the class-section, the method, the reference and the money", () => {
    const [line] = feesCollectionReport([
      payment({
        method: "CHEQUE",
        referenceNo: "004512",
        amount: 123456,
        fine: 500,
        totalPaid: 123956,
      }),
    ]).lines;
    if (!line) throw new Error("no line");
    expect(collectedPaymentRow(line)).toEqual({
      id: line.id,
      paymentDate: "05 Dec 2026",
      name: "Rhea Fisher",
      admissionNo: "2023121",
      classSection: "One (B)",
      feesType: "November tuition",
      method: "Cheque",
      reference: "004512",
      amount: "1,234.56",
      fine: "5.00",
      total: "1,239.56",
    });
  });

  it("writes — for cash, and the whole reference otherwise", () => {
    expect(referenceText("CASH", null)).toBe("—");
    expect(referenceText("CASH", "ignored")).toBe("—");
    expect(referenceText("ONLINE", "TX-ZZ-REPORT-0001-LONG")).toBe(
      "TX-ZZ-REPORT-0001-LONG",
    );
    expect(referenceText("CHEQUE", null)).toBe("—");
  });

  it("writes the meta line's Date and the PDF's name", () => {
    expect(dateRangeText("2026-12-01", TODAY)).toBe(
      "01 Dec 2026 – 21 Dec 2026",
    );
    expect(feesCollectionPdfName("2026-12-01", TODAY)).toBe(
      "fees-collection-2026-12-01-to-2026-12-21.pdf",
    );
  });
});

describe("the Filtering card's URL", () => {
  const classes = [
    {
      id: 1,
      label: "One",
      sections: [
        { id: 10, label: "A" },
        { id: 11, label: "B" },
      ],
    },
  ];

  it("runs this month's report with no parameters", () => {
    expect(parseCollectionSearch({}, classes, TODAY)).toEqual({
      values: collectionDefaults(TODAY),
      search: {
        classId: null,
        sectionId: null,
        from: "2026-12-01",
        to: TODAY,
      },
      errors: {},
      meta: { classSection: "All", dates: "01 Dec 2026 – 21 Dec 2026" },
    });
  });

  it("takes the class, section and dates of the URL", () => {
    expect(
      parseCollectionSearch(
        { class: "1", section: "11", from: "2026-11-01", to: "2026-11-30" },
        classes,
        TODAY,
      ),
    ).toEqual({
      values: {
        class: "1",
        section: "11",
        from: "2026-11-01",
        to: "2026-11-30",
      },
      search: {
        classId: 1,
        sectionId: 11,
        from: "2026-11-01",
        to: "2026-11-30",
      },
      errors: {},
      meta: { classSection: "One (B)", dates: "01 Nov 2026 – 30 Nov 2026" },
    });
    expect(
      parseCollectionSearch({ class: "1", section: "99" }, classes, TODAY).meta
        .classSection,
    ).toBe("One");
    expect(
      parseCollectionSearch({ class: "7", section: "10" }, classes, TODAY)
        .search,
    ).toMatchObject({ classId: null, sectionId: null });
  });

  it("shows the date errors and runs no report", () => {
    const parsed = parseCollectionSearch(
      { from: "2026-12-10", to: "2026-12-30" },
      classes,
      TODAY,
    );
    expect(parsed.search).toBeNull();
    expect(parsed.errors).toEqual({ to: M.toFuture });
    expect(parsed.values).toMatchObject({
      from: "2026-12-10",
      to: "2026-12-30",
    });
    expect(
      parseCollectionSearch({ from: "bad", to: "2026-12-01" }, classes, TODAY)
        .errors,
    ).toEqual({ from: M.dateInvalid });
  });

  it("checks the form with the same rules", () => {
    const schema = collectionSearchSchema(TODAY);
    expect(
      schema.safeParse({
        class: "",
        section: "",
        from: " 2026-12-01 ",
        to: TODAY,
      }).data,
    ).toEqual({ class: "", section: "", from: "2026-12-01", to: TODAY });
    const refused = schema.safeParse({
      class: "",
      section: "",
      from: "",
      to: "2026-12-22",
    });
    expect(
      refused.error?.issues.map((issue) => [issue.path[0], issue.message]),
    ).toEqual([["from", M.fromRequired]]);
  });

  it("writes the dates, and the class and section chosen", () => {
    expect(collectionQuery(collectionDefaults(TODAY))).toBe(
      "from=2026-12-01&to=2026-12-21",
    );
    expect(
      collectionQuery({
        class: "1",
        section: "10",
        from: "2026-12-01",
        to: TODAY,
      }),
    ).toBe("class=1&section=10&from=2026-12-01&to=2026-12-21");
    expect(
      collectionQuery({ class: "", section: "10", from: TODAY, to: TODAY }),
    ).toBe("from=2026-12-21&to=2026-12-21");
  });
});
