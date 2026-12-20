import { describe, expect, it } from "vitest";
import {
  collectSearchQuery,
  FEES_COLLECT_MESSAGES as M,
  parseCollectSearch,
  REFERENCE_LABEL,
} from "@/features/fees/collect/rules";
import {
  collectFeesSchema,
  collectPreviewSchema,
  paymentFormSchema,
} from "@/features/fees/collect/schemas";

const TODAY = "2026-12-21";

function messagesOf(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return (result.error?.issues ?? []).map((issue) => [
    issue.path.join("."),
    issue.message,
  ]);
}

describe("the Collect search in the URL", () => {
  it("is no search before Search is pressed", () => {
    expect(parseCollectSearch({})).toBeNull();
    expect(parseCollectSearch({ page: "2", perPage: "25" })).toBeNull();
  });

  it("is a search once any filter is in the URL, the empty ones too", () => {
    expect(
      parseCollectSearch({ class: "", section: "", student: "", name: "" }),
    ).toEqual({ classId: null, sectionId: null, studentId: null, words: [] });
    expect(
      parseCollectSearch({
        class: "3",
        section: "7",
        student: "42",
        name: "  Dave   ZZFA-1  ",
      }),
    ).toEqual({
      classId: 3,
      sectionId: 7,
      studentId: 42,
      words: ["Dave", "ZZFA-1"],
    });
  });

  it("keeps a section only with a class, and ignores odd ids", () => {
    expect(parseCollectSearch({ section: "7", name: "" })).toMatchObject({
      classId: null,
      sectionId: null,
    });
    expect(
      parseCollectSearch({ class: "0", student: "abc", name: "" }),
    ).toMatchObject({ classId: null, studentId: null });
    expect(
      parseCollectSearch({ class: "99999999999", name: "" }),
    ).toMatchObject({ classId: null });
  });

  it("searches at most 5 words of the first 50 characters", () => {
    const search = parseCollectSearch({
      name: "a b c d e f g",
    });
    expect(search?.words).toEqual(["a", "b", "c", "d", "e"]);
    expect(parseCollectSearch({ name: "x".repeat(80) })?.words[0]).toHaveLength(
      50,
    );
  });

  it("writes every filter, as a form sent by GET", () => {
    expect(
      collectSearchQuery({
        classId: "3",
        sectionId: "7",
        studentId: "",
        name: " Dave ",
      }),
    ).toBe("class=3&section=7&student=&name=Dave");
    // No class, no section.
    expect(
      collectSearchQuery({
        classId: "",
        sectionId: "7",
        studentId: "",
        name: "",
      }),
    ).toBe("class=&section=&student=&name=");
  });
});

describe("the payment form (paymentFormSchema)", () => {
  const schema = paymentFormSchema(TODAY);

  it("takes today and earlier dates, and keeps no reference for cash", () => {
    expect(
      schema.parse({
        paymentDate: TODAY,
        method: "CASH",
        referenceNo: "ignored",
      }),
    ).toEqual({ paymentDate: TODAY, method: "CASH", referenceNo: null });
    expect(
      schema.parse({ paymentDate: "2026-01-05", method: "CASH" }).paymentDate,
    ).toBe("2026-01-05");
  });

  it("refuses a missing, invalid or future Payment Date", () => {
    expect(
      messagesOf(
        schema.safeParse({ paymentDate: "", method: "CASH", referenceNo: "" }),
      ),
    ).toEqual([["paymentDate", M.paymentDateRequired]]);
    expect(
      messagesOf(
        schema.safeParse({
          paymentDate: "2026-02-30",
          method: "CASH",
          referenceNo: "",
        }),
      ),
    ).toEqual([["paymentDate", M.paymentDateInvalid]]);
    expect(
      messagesOf(
        schema.safeParse({
          paymentDate: "2026-12-22",
          method: "CASH",
          referenceNo: "",
        }),
      ),
    ).toEqual([["paymentDate", "Payment Date can't be in the future"]]);
  });

  it("refuses a missing payment method", () => {
    expect(
      messagesOf(
        schema.safeParse({ paymentDate: TODAY, method: "", referenceNo: "" }),
      ),
    ).toEqual([["method", "Select a payment method"]]);
  });

  it("needs a Transaction ID for Online and a Cheque No for Cheque", () => {
    expect(
      messagesOf(
        schema.safeParse({
          paymentDate: TODAY,
          method: "ONLINE",
          referenceNo: "   ",
        }),
      ),
    ).toEqual([["referenceNo", "Transaction ID is required"]]);
    expect(
      messagesOf(
        schema.safeParse({
          paymentDate: TODAY,
          method: "CHEQUE",
          referenceNo: "",
        }),
      ),
    ).toEqual([["referenceNo", "Cheque No is required"]]);
    expect(REFERENCE_LABEL).toEqual({
      CASH: null,
      ONLINE: "Transaction ID",
      CHEQUE: "Cheque No",
    });
  });

  it("trims the reference and allows at most 50 characters", () => {
    expect(
      schema.parse({
        paymentDate: TODAY,
        method: "CHEQUE",
        referenceNo: "  004512 ",
      }).referenceNo,
    ).toBe("004512");
    expect(
      schema.parse({
        paymentDate: TODAY,
        method: "ONLINE",
        referenceNo: ` ${"x".repeat(50)} `,
      }).referenceNo,
    ).toHaveLength(50);
    expect(
      messagesOf(
        schema.safeParse({
          paymentDate: TODAY,
          method: "ONLINE",
          referenceNo: "x".repeat(51),
        }),
      ),
    ).toEqual([["referenceNo", "Reference No must be 50 characters or less"]]);
  });
});

describe("collectFees and previewFeesCollection inputs", () => {
  it("need at least one fee, and drop repeated ids", () => {
    expect(
      collectPreviewSchema(TODAY).parse({
        studentId: 4,
        studentFeeIds: [9, 8, 9],
        paymentDate: TODAY,
      }).studentFeeIds,
    ).toEqual([9, 8]);
    expect(
      messagesOf(
        collectPreviewSchema(TODAY).safeParse({
          studentId: 4,
          studentFeeIds: [],
          paymentDate: TODAY,
        }),
      ),
    ).toEqual([["studentFeeIds", M.selectFees]]);
  });

  it("carries the total the admin saw, in whole cents", () => {
    const input = {
      studentId: 4,
      studentFeeIds: [9],
      paymentDate: TODAY,
      method: "CHEQUE",
      referenceNo: "004512",
    };
    expect(
      collectFeesSchema(TODAY).parse({ ...input, expectedTotalCents: 14613 }),
    ).toEqual({ ...input, expectedTotalCents: 14613 });
    expect(
      collectFeesSchema(TODAY).safeParse({ ...input, expectedTotalCents: 1.5 })
        .success,
    ).toBe(false);
    expect(
      collectFeesSchema(TODAY).safeParse({ ...input, expectedTotalCents: -1 })
        .success,
    ).toBe(false);
  });
});

describe("the Collect messages", () => {
  it("say what was collected and what changed", () => {
    expect(M.collected(14613, 2)).toBe("Collected $146.13 for 2 fees");
    expect(M.collected(10000, 1)).toBe("Collected $100.00 for 1 fee");
    expect(M.totalChanged(14613)).toBe(
      "The amounts changed (new total $146.13). Check them and pay again.",
    );
    expect(M.confirmRevert(12500, "January tuition")).toBe(
      "Revert the $125.00 payment for January tuition?",
    );
    expect(M.revertDetail).toBe("The fee will be Unpaid again.");
    expect(M.alreadyPaid).toBe(
      "Some of these fees are already paid. The list has been refreshed.",
    );
  });
});
