import { describe, expect, it } from "vitest";
import {
  addPaise,
  calculatePaidAndBalance,
  calculateProgressPercent,
  derivePledgeStatus,
  formatINR,
  paiseToRupeesInput,
  parseRupeesToPaise,
  rupeesToPaise,
} from "../money";

describe("rupeesToPaise", () => {
  it("converts whole rupee amounts to integer paise", () => {
    expect(rupeesToPaise("100")).toBe(10_000);
    expect(rupeesToPaise(101000)).toBe(10_100_000);
    expect(rupeesToPaise("0")).toBe(0);
  });

  it("handles decimal rupees without floating-point drift", () => {
    expect(rupeesToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise("100.5")).toBe(10_050);
    expect(rupeesToPaise("1234.05")).toBe(123_405);
    expect(rupeesToPaise(" 250.75 ")).toBe(25_075);
  });

  it("rejects negative, empty, or over-precise inputs", () => {
    expect(() => rupeesToPaise("")).toThrow();
    expect(() => rupeesToPaise("-50")).toThrow();
    expect(() => rupeesToPaise("10.123")).toThrow();
    expect(() => rupeesToPaise("abc")).toThrow();
    expect(parseRupeesToPaise("-1")).toBeNull();
  });
});

describe("paiseToRupeesInput", () => {
  it("formats integer paise for form inputs", () => {
    expect(paiseToRupeesInput(10_000)).toBe("100");
    expect(paiseToRupeesInput(10_050)).toBe("100.50");
    expect(paiseToRupeesInput(1999)).toBe("19.99");
    expect(paiseToRupeesInput(0)).toBe("0");
  });
});

describe("formatINR", () => {
  it("formats amounts using Indian digit grouping", () => {
    expect(formatINR(123_456_700)).toBe("₹12,34,567");
    expect(formatINR(500_000_000)).toBe("₹50,00,000");
    expect(formatINR(100_000)).toBe("₹1,000");
    expect(formatINR(0)).toBe("₹0");
  });

  it("shows paise when non-zero or explicitly requested", () => {
    expect(formatINR(123_456)).toBe("₹1,234.56");
    expect(formatINR(10_000, { showPaise: true })).toBe("₹100.00");
    expect(formatINR(-25_050)).toBe("-₹250.50");
  });
});

describe("calculatePaidAndBalance", () => {
  it("sums installments and computes remaining balance", () => {
    const res = calculatePaidAndBalance(10_000_000, [2_500_000, 3_500_000]);
    expect(res).toEqual({
      paidPaise: 6_000_000,
      balancePaise: 4_000_000,
      excessPaise: 0,
      progressPercent: 60,
    });
  });

  it("clamps balance to 0 and reports excess when overpaid", () => {
    const res = calculatePaidAndBalance(5_000_000, [3_000_000, 2_500_000]);
    expect(res).toEqual({
      paidPaise: 5_500_000,
      balancePaise: 0,
      excessPaise: 500_000,
      progressPercent: 100,
    });
  });
});

describe("calculateProgressPercent", () => {
  it("handles zero targets and clamps at 100%", () => {
    expect(calculateProgressPercent(100, 0)).toBe(0);
    expect(calculateProgressPercent(0, 100)).toBe(0);
    expect(calculateProgressPercent(50, 200)).toBe(25);
    expect(calculateProgressPercent(250, 200)).toBe(100);
  });
});

describe("derivePledgeStatus", () => {
  const today = "2026-12-17";

  it("returns pending when paid is 0 and not past due", () => {
    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 0,
        dueDate: null,
        today,
      }),
    ).toBe("pending");

    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 0,
        dueDate: "2026-12-17",
        today,
      }),
    ).toBe("pending");
  });

  it("returns partial when 0 < paid < pledged and not past due", () => {
    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 4_000_000,
        dueDate: "2026-12-31",
        today,
      }),
    ).toBe("partial");
  });

  it("returns completed when paid >= pledged even if dueDate has passed", () => {
    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 10_000_000,
        dueDate: "2026-01-01",
        today,
      }),
    ).toBe("completed");

    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 12_000_000,
        dueDate: "2026-01-01",
        today,
      }),
    ).toBe("completed");
  });

  it("returns overdue when dueDate passed and not completed", () => {
    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 0,
        dueDate: "2026-12-16",
        today,
      }),
    ).toBe("overdue");

    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 5_000_000,
        dueDate: "2026-11-01",
        today,
      }),
    ).toBe("overdue");
  });

  it("respects statusOverride when set", () => {
    expect(
      derivePledgeStatus({
        pledgedAmountPaise: 10_000_000,
        paidAmountPaise: 0,
        dueDate: "2026-11-01",
        statusOverride: "partial",
        today,
      }),
    ).toBe("partial");
  });
});

it("refuses unsafe aggregate totals instead of rounding paise", () => {
  expect(() => addPaise(Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
  expect(() =>
    calculatePaidAndBalance(100, [Number.MAX_SAFE_INTEGER, 2]),
  ).toThrow(RangeError);
});
