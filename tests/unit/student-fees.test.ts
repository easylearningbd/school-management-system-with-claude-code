import { describe, expect, it } from "vitest";
import {
  collectionLine,
  feeLine,
  feeStatus,
  feeTotals,
  fineOf,
  fineOn,
  isOverdue,
  payableOf,
  PAYMENT_METHOD_LABEL,
  paymentDetails,
  paymentReference,
  STUDENT_FEE_STATUS_LABEL,
  STUDENT_FEE_STATUS_TONE,
  studentFeeLines,
  type FeeAmounts,
  type FeePaymentRecord,
  type FeeTotals,
  type FineTerms,
  type StudentFeeLine,
  type StudentFeeRecord,
} from "@/features/fees/student-fees/rules";

const TODAY = "2026-12-21";
const YESTERDAY = "2026-12-20";
const TOMORROW = "2026-12-22";

/** ZZ Fee 1: 100.00, a fixed 5.00 fine. */
const FIXED: FineTerms = {
  dueDate: TOMORROW,
  fineType: "FIXED",
  finePercent: 0,
  fineAmount: 500,
};
/** ZZ Fee 2: 45.00, a 2.5% fine. */
const PERCENT: FineTerms = {
  dueDate: YESTERDAY,
  fineType: "PERCENTAGE",
  finePercent: 250,
  fineAmount: 113,
};
const NONE: FineTerms = {
  dueDate: YESTERDAY,
  fineType: "NONE",
  finePercent: 0,
  fineAmount: 0,
};

const fee = (amount: number, over: Partial<FeeAmounts> = {}): FeeAmounts => ({
  amount,
  discount: 0,
  tax: 0,
  paid: 0,
  status: "UNPAID",
  ...over,
});

describe("payableOf (BR-F3)", () => {
  it("is Amount − Discount + Tax", () => {
    expect(payableOf({ amount: 12000, discount: 2000, tax: 500 })).toBe(10500);
  });

  it("is never below 0", () => {
    expect(payableOf({ amount: 1000, discount: 1500, tax: 0 })).toBe(0);
  });

  it("refuses what isn't whole cents", () => {
    expect(() => payableOf({ amount: 1.5, discount: 0, tax: 0 })).toThrow();
    expect(() => payableOf({ amount: 100, discount: -1, tax: 0 })).toThrow();
  });
});

describe("isOverdue (BR-F2)", () => {
  it("starts the day after the due date", () => {
    expect(isOverdue(TOMORROW, TODAY)).toBe(false);
    expect(isOverdue(TODAY, TODAY)).toBe(false);
    expect(isOverdue(YESTERDAY, TODAY)).toBe(true);
    expect(isOverdue("2025-12-31", "2026-01-01")).toBe(true);
  });

  it("takes ISO dates only", () => {
    expect(() => isOverdue("20 Dec 2026", TODAY)).toThrow();
  });
});

describe("feeLine", () => {
  it("has no fine before the due date has passed", () => {
    expect(feeLine(fee(10000), FIXED, TODAY)).toEqual({
      payable: 10000,
      fine: 0,
      paid: 0,
      due: 10000,
    });
    expect(feeLine(fee(4500), { ...PERCENT, dueDate: TODAY }, TODAY).fine).toBe(
      0,
    );
  });

  it("adds a fixed fine of 5.00 once overdue", () => {
    expect(
      feeLine(fee(10000), { ...FIXED, dueDate: YESTERDAY }, TODAY),
    ).toEqual({ payable: 10000, fine: 500, paid: 0, due: 10500 });
  });

  it("adds 2.5% of 45.00 = 1.13 once overdue (half up, of the student's amount)", () => {
    expect(feeLine(fee(4500), PERCENT, TODAY)).toEqual({
      payable: 4500,
      fine: 113,
      paid: 0,
      due: 4613,
    });
    // The student's own amount, not the master's saved fine amount.
    expect(feeLine(fee(10000), PERCENT, TODAY).fine).toBe(250);
  });

  it("has no fine when the fine type is None", () => {
    expect(feeLine(fee(4500), NONE, TODAY).fine).toBe(0);
  });

  it("has no fine once PAID", () => {
    expect(
      feeLine(fee(4500, { paid: 4500, status: "PAID" }), PERCENT, TODAY),
    ).toEqual({ payable: 4500, fine: 0, paid: 4500, due: 0 });
  });

  it("still fines a PARTIAL fee that is overdue", () => {
    expect(
      feeLine(fee(4500, { paid: 1000, status: "PARTIAL" }), PERCENT, TODAY),
    ).toEqual({ payable: 4500, fine: 113, paid: 1000, due: 3613 });
  });

  it("never has a Due below 0", () => {
    expect(
      feeLine(fee(4500, { paid: 9000, status: "PAID" }), FIXED, TODAY).due,
    ).toBe(0);
  });

  it("uses discount and tax in the payable amount", () => {
    expect(
      feeLine(fee(12000, { discount: 2000, tax: 100 }), NONE, TODAY),
    ).toEqual({ payable: 10100, fine: 0, paid: 0, due: 10100 });
  });
});

describe("fineOf", () => {
  it("is 0 for a PAID fee even when overdue", () => {
    expect(fineOf({ amount: 4500, status: "PAID" }, PERCENT, TODAY)).toBe(0);
  });

  it("is the fine of paying an unpaid fee today", () => {
    expect(fineOf({ amount: 4500, status: "UNPAID" }, PERCENT, TODAY)).toBe(
      fineOn({ amount: 4500 }, PERCENT, TODAY),
    );
  });
});

describe("fineOn (BR-F2: the fine of a payment on a date)", () => {
  const DUE = "2026-12-20";

  it("is 0 on the due date and before it", () => {
    expect(fineOn({ amount: 10000 }, { ...FIXED, dueDate: DUE }, DUE)).toBe(0);
    expect(
      fineOn({ amount: 10000 }, { ...FIXED, dueDate: DUE }, "2026-12-01"),
    ).toBe(0);
  });

  it("is the fixed 5.00 from the day after the due date", () => {
    expect(
      fineOn({ amount: 10000 }, { ...FIXED, dueDate: DUE }, "2026-12-21"),
    ).toBe(500);
    expect(
      fineOn({ amount: 10000 }, { ...FIXED, dueDate: DUE }, "2027-03-01"),
    ).toBe(500);
  });

  it("is 2.5% of 45.00 = 1.13 (half up, of the student's amount)", () => {
    expect(fineOn({ amount: 4500 }, PERCENT, TODAY)).toBe(113);
    expect(fineOn({ amount: 6000 }, PERCENT, TODAY)).toBe(150);
  });

  it("is 0 with the fine type None", () => {
    expect(fineOn({ amount: 4500 }, NONE, TODAY)).toBe(0);
  });

  it("refuses a date that isn't ISO", () => {
    expect(() => fineOn({ amount: 4500 }, PERCENT, "21/12/2026")).toThrow();
  });
});

describe("collectionLine (Fees Collect: paid in full on a date)", () => {
  it("is Payable + that date's fine", () => {
    expect(collectionLine(fee(4500), PERCENT, TODAY)).toEqual({
      payable: 4500,
      fine: 113,
      total: 4613,
    });
    expect(collectionLine(fee(4500), PERCENT, YESTERDAY)).toEqual({
      payable: 4500,
      fine: 0,
      total: 4500,
    });
    expect(
      collectionLine(fee(12000, { discount: 2000, tax: 100 }), NONE, TODAY),
    ).toEqual({ payable: 10100, fine: 0, total: 10100 });
  });
});

describe("feeStatus (BR-F4)", () => {
  it.each([
    [0, 12000, "UNPAID"],
    [1, 12000, "PARTIAL"],
    [11999, 12000, "PARTIAL"],
    [12000, 12000, "PAID"],
    [13000, 12000, "PAID"],
    [0, 0, "PAID"],
  ] as const)("paid %i of %i is %s", (paid, payable, status) => {
    expect(feeStatus(paid, payable)).toBe(status);
  });

  it("refuses what isn't whole cents", () => {
    expect(() => feeStatus(0.5, 100)).toThrow();
  });
});

describe("feeTotals", () => {
  it("sums each column", () => {
    const lines = [
      { amount: 10000, discount: 0, paid: 0, fine: 0, due: 10000 },
      { amount: 4500, discount: 0, paid: 0, fine: 113, due: 4613 },
      { amount: 12000, discount: 500, paid: 11500, fine: 0, due: 0 },
    ];
    expect(feeTotals(lines)).toEqual({
      fees: 26500,
      paid: 11500,
      due: 14613,
      discount: 500,
      fine: 113,
    });
  });

  it("is all 0 with no fees", () => {
    expect(feeTotals([])).toEqual({
      fees: 0,
      paid: 0,
      due: 0,
      discount: 0,
      fine: 0,
    });
  });
});

describe("payment details (S-04 Details)", () => {
  it("labels the methods Cash, Online Payment and Cheque", () => {
    expect(PAYMENT_METHOD_LABEL).toEqual({
      CASH: "Cash",
      ONLINE: "Online Payment",
      CHEQUE: "Cheque",
    });
  });

  it("is the method, with the reference cut after 8 characters", () => {
    expect(paymentDetails({ method: "CASH", referenceNo: null })).toBe("Cash");
    expect(paymentDetails({ method: "CHEQUE", referenceNo: "004512" })).toBe(
      "Cheque #004512",
    );
    expect(
      paymentDetails({ method: "ONLINE", referenceNo: "XT4OXRD7KQ29" }),
    ).toBe("Online Payment #XT4OXRD7…");
    expect(paymentDetails({ method: "ONLINE", referenceNo: "XT4OXRD7" })).toBe(
      "Online Payment #XT4OXRD7",
    );
  });

  it("keeps the whole reference for the hover", () => {
    expect(
      paymentReference({ method: "ONLINE", referenceNo: "XT4OXRD7KQ29" }),
    ).toBe("Online Payment #XT4OXRD7KQ29");
    expect(paymentReference({ method: "CASH", referenceNo: "ignored" })).toBe(
      "Cash",
    );
  });
});

describe("the status pills", () => {
  it("are Unpaid red, Partial yellow, Paid green", () => {
    expect(STUDENT_FEE_STATUS_LABEL).toEqual({
      UNPAID: "Unpaid",
      PARTIAL: "Partial",
      PAID: "Paid",
    });
    expect(STUDENT_FEE_STATUS_TONE).toEqual({
      UNPAID: "danger",
      PARTIAL: "warning",
      PAID: "success",
    });
  });
});

describe("studentFeeLines (Student Details ▸ Fees, S-04)", () => {
  const record = (
    id: number,
    type: string,
    amount: number,
    terms: FineTerms,
    over: Partial<FeeAmounts> = {},
  ): StudentFeeRecord => ({
    id,
    group: "ZZ Fees Group",
    type,
    ...fee(amount, over),
    ...terms,
    payment: null,
  });

  it("lists by due date, then type, then id, each with today's figures", () => {
    const { lines } = studentFeeLines(
      [
        record(3, "ZZ Fee 1", 10_000, FIXED),
        record(9, "ZZ Fee 3", 2_000, PERCENT),
        record(2, "ZZ Fee 2", 4_500, PERCENT),
        record(1, "ZZ Fee 2", 1_000, PERCENT),
      ],
      TODAY,
    );
    expect(
      lines.map((line) => [line.id, line.payable, line.fine, line.due]),
    ).toEqual([
      [1, 1_000, 25, 1_025],
      [2, 4_500, 113, 4_613],
      [9, 2_000, 50, 2_050],
      [3, 10_000, 0, 10_000],
    ]);
  });

  it("totals ZZ Fee 1 and ZZ Fee 2 as the brief: 145.00 fees, 1.13 fine, 146.13 due", () => {
    const { totals } = studentFeeLines(
      [
        record(1, "ZZ Fee 1", 10_000, FIXED),
        record(2, "ZZ Fee 2", 4_500, PERCENT),
      ],
      TODAY,
    );
    expect(totals).toEqual({
      fees: 14_500,
      paid: 0,
      due: 14_613,
      discount: 0,
      fine: 113,
    });
  });

  it("counts paid_amount without a payment row: a paid fee owes nothing and has no fine; a part-paid one keeps its fine", () => {
    const { lines, totals } = studentFeeLines(
      [
        record(1, "ZZ Fee 1", 10_000, NONE, { paid: 10_000, status: "PAID" }),
        record(2, "ZZ Fee 2", 4_500, PERCENT, {
          paid: 1_000,
          status: "PARTIAL",
        }),
      ],
      TODAY,
    );
    expect(lines.map((line) => [line.fine, line.due])).toEqual([
      [0, 0],
      [113, 3_613],
    ]);
    expect(totals).toMatchObject({ paid: 11_000, due: 3_613, fine: 113 });
  });

  it("has nothing for a student without fees", () => {
    expect(studentFeeLines([], TODAY)).toEqual({
      lines: [],
      totals: { fees: 0, paid: 0, due: 0, discount: 0, fine: 0 },
    });
  });
});

describe("studentFeeLines with payments (Fees Collect, BR-F2)", () => {
  /** ZZ Fee 3: 60.00, due yesterday, a fixed 5.00 fine. */
  const FIXED_LATE: FineTerms = { ...FIXED, dueDate: YESTERDAY };

  const record = (
    id: number,
    type: string,
    amount: number,
    terms: FineTerms,
    payment: FeePaymentRecord | null = null,
  ): StudentFeeRecord => ({
    id,
    group: "ZZ Fees Group",
    type,
    ...fee(amount),
    ...(payment ? { paid: payment.totalPaid, status: "PAID" as const } : {}),
    ...terms,
    payment,
  });

  const payment = (
    amount: number,
    fine: number,
    over: Partial<FeePaymentRecord> = {},
  ): FeePaymentRecord => ({
    id: 1,
    amount,
    discount: 0,
    tax: 0,
    fine,
    totalPaid: amount + fine,
    method: "CASH",
    referenceNo: null,
    paymentDate: TODAY,
    ...over,
  });

  /** Total Fees − Total Discount + Σ Tax + Total Fine = Total Paid + Total Due. */
  function identityHolds(lines: StudentFeeLine[], totals: FeeTotals): void {
    const tax = lines.reduce((sum, line) => sum + line.tax, 0);
    expect(totals.fees - totals.discount + tax + totals.fine).toBe(
      totals.paid + totals.due,
    );
  }

  it("shows a paid fee's saved fine and total, and an unpaid fee's fine today", () => {
    const { lines, totals } = studentFeeLines(
      [
        record(1, "ZZ Fee 1", 10_000, FIXED, payment(10_000, 0)),
        record(2, "ZZ Fee 2", 4_500, PERCENT, payment(4_500, 113)),
        record(3, "ZZ Fee 3", 6_000, FIXED_LATE),
      ],
      TODAY,
    );
    expect(
      lines.map((line) => [
        line.type,
        line.status,
        line.fine,
        line.paid,
        line.due,
      ]),
    ).toEqual([
      ["ZZ Fee 2", "PAID", 113, 4_613, 0],
      ["ZZ Fee 3", "UNPAID", 500, 0, 6_500],
      ["ZZ Fee 1", "PAID", 0, 10_000, 0],
    ]);
    expect(totals).toEqual({
      fees: 20_500,
      paid: 14_613,
      due: 6_500,
      discount: 0,
      fine: 613,
    });
    identityHolds(lines, totals);
  });

  it("keeps the fine a fee was paid with, though the master's fine changed since", () => {
    // Paid before its due date: no fine, even now that it is overdue.
    const { lines } = studentFeeLines(
      [
        record(
          2,
          "ZZ Fee 2",
          4_500,
          { ...PERCENT, finePercent: 1_000 },
          payment(4_500, 0, { paymentDate: "2026-12-01" }),
        ),
      ],
      TODAY,
    );
    expect([lines[0]?.fine, lines[0]?.due, lines[0]?.paid]).toEqual([
      0, 0, 4_500,
    ]);
  });

  it("shows a paid fee's figures from its payment", () => {
    const { lines } = studentFeeLines(
      [
        record(
          1,
          "ZZ Fee 1",
          10_000,
          FIXED,
          payment(10_000, 0, { discount: 1_000, tax: 200, totalPaid: 9_200 }),
        ),
      ],
      TODAY,
    );
    expect(lines[0]).toMatchObject({
      amount: 10_000,
      discount: 1_000,
      tax: 200,
      payable: 9_200,
      paid: 9_200,
      due: 0,
    });
  });

  it("treats a reverted payment's fee as unpaid: today's fine, nothing paid", () => {
    // Revert leaves the fee UNPAID with paid_amount 0 and no active payment.
    const { lines, totals } = studentFeeLines(
      [record(2, "ZZ Fee 2", 4_500, PERCENT)],
      TODAY,
    );
    expect([lines[0]?.status, lines[0]?.fine, lines[0]?.due]).toEqual([
      "UNPAID",
      113,
      4_613,
    ]);
    expect(totals).toMatchObject({ paid: 0, due: 4_613, fine: 113 });
    identityHolds(lines, totals);
  });

  it.each([
    ["all unpaid", [false, false, false]],
    ["all paid", [true, true, true]],
    ["paid and unpaid", [true, false, true]],
    ["unpaid and paid", [false, true, false]],
  ])("keeps the totals identity: %s", (_name, paidFlags) => {
    const terms = [FIXED, PERCENT, FIXED_LATE];
    const amounts = [10_000, 4_500, 6_000];
    const records = amounts.map((amount, index) => {
      const term = terms[index] ?? NONE;
      if (!paidFlags[index])
        return record(index + 1, `Fee ${index}`, amount, term);
      const fine = fineOn({ amount }, term, "2026-12-21");
      return record(
        index + 1,
        `Fee ${index}`,
        amount,
        term,
        payment(amount, fine, { tax: 50, totalPaid: amount + 50 + fine }),
      );
    });
    const { lines, totals } = studentFeeLines(records, TODAY);
    identityHolds(lines, totals);
  });
});
