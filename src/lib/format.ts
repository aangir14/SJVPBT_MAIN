import { APP_CONFIG } from "@/config/app";

const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_CONFIG.timeZone,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_CONFIG.timeZone,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const istIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_CONFIG.timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns today's calendar date in Asia/Kolkata as YYYY-MM-DD.
 */
export function todayIST(): string {
  return istIsoDateFormatter.format(new Date());
}

/**
 * Formats a YYYY-MM-DD date string or Date as DD/MM/YYYY in Asia/Kolkata.
 * Calendar date strings (YYYY-MM-DD) are formatted directly without timezone shifts.
 */
export function formatDateIN(
  value: string | Date | null | undefined
): string {
  if (!value) return "—";

  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (match) {
      const [, year, month, day] = match;
      return `${day}/${month}/${year}`;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return istDateFormatter.format(parsed);
  }

  if (Number.isNaN(value.getTime())) return "—";
  return istDateFormatter.format(value);
}

/**
 * Formats a timestamp as DD/MM/YYYY, hh:mm am/pm in Asia/Kolkata.
 */
export function formatDateTimeIN(
  value: string | Date | null | undefined
): string {
  if (!value) return "—";
  const parsed = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(parsed.getTime())) return "—";
  return istDateTimeFormatter.format(parsed);
}
