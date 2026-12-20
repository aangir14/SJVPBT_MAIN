import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money";

const DATE_OR_EMPTY = z
  .string()
  .max(10)
  .refine((val) => val === "" || z.iso.date().safeParse(val).success, {
    message: "Use YYYY-MM-DD format.",
  });

export const siteFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Site name must be at least 2 characters.")
    .max(160, "Site name is too long."),
  shortDescription: z.string().trim().max(400, "Description is too long."),
  address: z.string().trim().max(400, "Address is too long."),
  city: z.string().trim().max(120, "City is too long."),
  status: z.enum(["active", "completed", "on_hold"]),
  startDate: DATE_OR_EMPTY,
  notes: z.string().trim().max(2000, "Notes are too long."),
});

export type SiteFormValues = z.infer<typeof siteFormSchema>;

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters.")
    .max(160, "Category name is too long."),
  description: z.string().trim().max(400, "Description is too long."),
  targetAmountRupees: z
    .string()
    .trim()
    .max(18)
    .refine(
      (val) => {
        const paise = parseRupeesToPaise(val);
        return paise !== null && paise > 0;
      },
      { message: "Enter a valid target amount greater than ₹0." },
    ),
  status: z.enum(["active", "completed", "on_hold"]),
  displayOrder: z
    .string()
    .trim()
    .max(10)
    .refine(
      (val) =>
        val === "" ||
        (Number(val) <= 2147483647 &&
          /^\d+$/.test(val) &&
          Number.parseInt(val, 10) >= 0),
      { message: "Display order must be 0 or a positive whole number." },
    ),
  notes: z.string().trim().max(2000, "Notes are too long."),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;
