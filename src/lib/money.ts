import type { PledgeStatus } from "@/config/app";

const RUPEE_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Converts a rupee amount (string or number) into integer paise.
 *
 * Uses string splitting rather than floating-point multiplication so inputs
 * like "19.99" or "101000.5" never suffer from IEEE-754 rounding drift.
 */
export function rupeesToPaise(input: string | number): number {
  const raw = typeof input === "number" ? String(input) : input.trim();
  if (!raw || !RUPEE_PATTERN.test(raw)) {
    throw new Error(
      `Invalid rupee amount "${String(input)}". Expected a non-negative number with up to 2 decimal places.`,
    );
  }

  const [wholePart, fracPart = ""] = raw.split(".");
  const rupees = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, "0"), 10);

  const totalPaise = rupees * 100 + paise;
  if (!Number.isSafeInteger(totalPaise)) {
    throw new Error(`Amount "${raw}" exceeds safe integer range.`);
  }

  return totalPaise;
}

/**
 * Safe variant of `rupeesToPaise` returning null instead of throwing.
 */
export function parseRupeesToPaise(input: string | number): number | null {
  try {
    return rupeesToPaise(input);
  } catch {
    return null;
  }
}

/**
 * Converts integer paise back to a plain decimal string for form inputs
 * (e.g., 10000 -> "100", 10050 -> "100.50").
 */
export function paiseToRupeesInput(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return "0";
  }
  const whole = Math.trunc(paise / 100);
  const remainder = paise % 100;
  if (remainder === 0) {
    return String(whole);
  }
  return `${whole}.${String(remainder).padStart(2, "0")}`;
}

const inrIntegerFormatter = new Intl.NumberFormat("en-IN");

/**
 * Formats integer paise as Indian Rupees with Indian digit grouping
 * (e.g., 123456700 -> "₹12,34,567", 123456 -> "₹1,234.56").
 */
export function formatINR(
  paise: number,
  options: { showPaise?: boolean } = {},
): string {
  const safePaise = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);

  const wholeRupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;

  const formattedWhole = inrIntegerFormatter.format(wholeRupees);
  const shouldShowPaise = options.showPaise || remPaise > 0;
  const formatted = shouldShowPaise
    ? `₹${formattedWhole}.${String(remPaise).padStart(2, "0")}`
    : `₹${formattedWhole}`;

  return isNegative ? `-${formatted}` : formatted;
}

// Never show rounded financial totals when several individually valid rows overflow.
export function addPaise(left: number, right: number) {
  const total = left + right;
  if (
    !Number.isSafeInteger(left) ||
    !Number.isSafeInteger(right) ||
    !Number.isSafeInteger(total)
  ) {
    throw new RangeError("Amount exceeds the exact integer paise range.");
  }
  return total;
}

export interface PaidAndBalanceResult {
  paidPaise: number;
  balancePaise: number;
  excessPaise: number;
  progressPercent: number;
}

/**
 * Computes total paid, remaining balance, excess (overpayment), and percentage
 * from integer paise values.
 */
export function calculatePaidAndBalance(
  pledgedPaise: number,
  paymentAmountsPaise: readonly number[],
): PaidAndBalanceResult {
  const paidPaise = paymentAmountsPaise.reduce(addPaise, 0);
  const safePledged = Math.max(0, Math.trunc(pledgedPaise));
  const balancePaise = Math.max(0, safePledged - paidPaise);
  const excessPaise = Math.max(0, paidPaise - safePledged);
  const progressPercent = calculateProgressPercent(paidPaise, safePledged);

  return {
    paidPaise,
    balancePaise,
    excessPaise,
    progressPercent,
  };
}

/**
 * Calculates a 0–100 integer progress percentage for progress bars.
 */
export function calculateProgressPercent(
  receivedPaise: number,
  targetPaise: number,
): number {
  if (targetPaise <= 0 || receivedPaise <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((receivedPaise / targetPaise) * 100));
}

export interface DerivePledgeStatusInput {
  pledgedAmountPaise: number;
  paidAmountPaise: number;
  dueDate: string | null;
  statusOverride?: PledgeStatus | null;
  /** Calendar date in YYYY-MM-DD (Asia/Kolkata). */
  today: string;
}

/**
 * Derives pledge status:
 * - If `statusOverride` is set, returns it directly.
 * - `completed`: paid >= pledged
 * - `overdue`: dueDate has passed (< today) and not completed
 * - `pending`: paid === 0
 * - `partial`: 0 < paid < pledged
 */
export function derivePledgeStatus({
  pledgedAmountPaise,
  paidAmountPaise,
  dueDate,
  statusOverride,
  today,
}: DerivePledgeStatusInput): PledgeStatus {
  if (statusOverride) {
    return statusOverride;
  }

  if (paidAmountPaise >= pledgedAmountPaise) {
    return "completed";
  }

  if (dueDate && dueDate < today) {
    return "overdue";
  }

  if (paidAmountPaise <= 0) {
    return "pending";
  }

  return "partial";
}
