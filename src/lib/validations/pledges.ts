import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money";

const DATE_REQUIRED = z.iso.date();

const DATE_OR_EMPTY = z
  .string()
  .max(10)
  .refine((val) => val === "" || z.iso.date().safeParse(val).success, {
    message: "Please choose a valid date.",
  });

const POSITIVE_RUPEES = z
  .string()
  .trim()
  .max(18)
  .refine(
    (val) => {
      const paise = parseRupeesToPaise(val);
      return paise !== null && paise > 0;
    },
    { message: "Enter an amount greater than ₹0." },
  );

export const donorFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Donor name must be at least 2 characters.")
    .max(160, "Donor name is too long."),
  phone: z.string().trim().max(30, "Phone number is too long."),
  altPhone: z.string().trim().max(30, "Alternate phone is too long."),
  email: z
    .string()
    .max(254)
    .trim()
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Enter a valid email address.",
    ),
  address: z.string().trim().max(400, "Address is too long."),
  city: z.string().trim().max(120, "City is too long."),
  notes: z.string().trim().max(2000, "Notes are too long."),
});

export type DonorFormValues = z.infer<typeof donorFormSchema>;

export const createPledgeFormSchema = z
  .object({
    donorMode: z.enum(["existing", "new"]),
    existingDonorId: z.string().trim().max(10),
    newDonor: donorFormSchema.extend({ fullName: z.string().trim().max(160) }),
    pledgedAmountRupees: POSITIVE_RUPEES,
    pledgeDate: DATE_REQUIRED,
    dueDate: DATE_OR_EMPTY,
    notes: z.string().trim().max(2000, "Notes are too long."),
  })
  .superRefine((val, ctx) => {
    if (val.donorMode === "existing") {
      if (!val.existingDonorId || !/^\d+$/.test(val.existingDonorId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["existingDonorId"],
          message: "Please select an existing donor.",
        });
      }
    } else {
      const donorCheck = donorFormSchema.safeParse(val.newDonor);
      if (!donorCheck.success) {
        for (const issue of donorCheck.error.issues) {
          ctx.addIssue({
            ...issue,
            path: ["newDonor", ...issue.path],
          });
        }
      }
    }
  });

export type CreatePledgeFormValues = z.infer<typeof createPledgeFormSchema>;

export const updatePledgeFormSchema = z.object({
  pledgedAmountRupees: POSITIVE_RUPEES,
  pledgeDate: DATE_REQUIRED,
  dueDate: DATE_OR_EMPTY,
  notes: z.string().trim().max(2000, "Notes are too long."),
  changeReason: z.string().trim().max(500, "Reason is too long."),
});

export type UpdatePledgeFormValues = z.infer<typeof updatePledgeFormSchema>;

export const revisePledgeFormSchema = z.object({
  operation: z.enum(["increase", "decrease", "set"]),
  amountRupees: POSITIVE_RUPEES,
  effectiveDate: DATE_REQUIRED,
  reason: z.string().trim().max(500, "Reason is too long."),
});

export type RevisePledgeFormValues = z.infer<typeof revisePledgeFormSchema>;

export const paymentFormSchema = z.object({
  amountRupees: POSITIVE_RUPEES,
  paymentDate: DATE_REQUIRED,
  paymentMode: z.enum(["cash", "cheque", "upi", "bank_transfer", "other"]),
  receiptNumber: z.string().trim().max(80, "Receipt number is too long."),
  referenceNo: z.string().trim().max(120, "Reference number is too long."),
  notes: z.string().trim().max(2000, "Notes are too long."),
});

export type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export const voidPaymentFormSchema = z.object({
  voidReason: z
    .string()
    .trim()
    .min(3, "Please provide a reason for voiding (at least 3 characters).")
    .max(500, "Reason is too long."),
});

export type VoidPaymentFormValues = z.infer<typeof voidPaymentFormSchema>;
