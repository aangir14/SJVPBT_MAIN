import "server-only";
import { and, isNull } from "drizzle-orm";
import { donors, payments, pledges } from "./schema";

// Reports build a map of payments, then roll up only active pledges in active categories/sites.
export const activePledge = and(
  isNull(pledges.deletedAt),
  isNull(donors.deletedAt),
);
export const receivedPayment = and(
  isNull(payments.deletedAt),
  isNull(payments.voidedAt),
);
