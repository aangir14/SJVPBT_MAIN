/**
 * Central application configuration.
 *
 * All placeholder names, titles, UI labels, status metadata, and field/column
 * definitions live here so they can be updated in one place after client review.
 */

export const APP_CONFIG = {
  name: "Derasar Donation Tracker",
  shortName: "Donation Tracker",
  tagline: "Calm, clear pledge and installment tracking for trust staff",
  description:
    "An internal register to track temple project sites, donation categories, donor pledges, and installment receipts in one reliable place.",
  organizationPlaceholder: "Shri Jain Temple Trust (Placeholder)",
  currency: {
    code: "INR",
    symbol: "₹",
    locale: "en-IN",
  },
  dateLocale: "en-IN",
  timeZone: "Asia/Kolkata",
  sessionCookieName: "dt_session",
  sessionDurationDays: 7,
  pagination: {
    defaultPageSize: 15,
  },
} as const;

export type SiteStatus = "active" | "completed" | "on_hold";
export type CategoryStatus = "active" | "completed" | "on_hold";
export type PledgeStatus = "pending" | "partial" | "completed" | "overdue";
export type PaymentMode = "cash" | "cheque" | "upi" | "bank_transfer" | "other";
export type UserRole = "admin" | "staff";

export const SITE_STATUS_LABELS: Record<SiteStatus, string> = {
  active: "Active",
  completed: "Completed",
  on_hold: "On Hold",
};

export const CATEGORY_STATUS_LABELS: Record<CategoryStatus, string> = {
  active: "Active",
  completed: "Completed",
  on_hold: "On Hold",
};

export const PLEDGE_STATUS_LABELS: Record<PledgeStatus, string> = {
  pending: "Pending",
  partial: "Partial",
  completed: "Completed",
  overdue: "Overdue",
};

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  cash: "Cash",
  cheque: "Cheque",
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

export type PledgeChangeType = "initial" | "increase" | "decrease" | "adjustment";

export const PLEDGE_CHANGE_TYPE_LABELS: Record<PledgeChangeType, string> = {
  initial: "Initial Pledge",
  increase: "Increased",
  decrease: "Decreased",
  adjustment: "Adjusted",
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  staff: "Staff",
};

/**
 * Centralized UI labels for navigation, sections, and buttons.
 */
export const UI_LABELS = {
  nav: {
    sites: "Sites",
    logout: "Log out",
    login: "Staff Login",
  },
  sites: {
    pageTitle: "Project Sites",
    pageSubtitle: "Select a site to manage its donation categories and pledges.",
    addButton: "Add site",
    editButton: "Edit site",
    searchPlaceholder: "Search sites by name or city...",
    emptyTitle: "No sites yet",
    emptyDescription: "Add your first temple project site to begin tracking donations.",
  },
  categories: {
    sectionTitle: "Donation Categories",
    sectionDescription: "Categories and fundraising targets for this site.",
    addButton: "Add category",
    editButton: "Edit category",
    searchPlaceholder: "Search categories...",
    emptyTitle: "No donation categories yet",
    emptyDescription: "Create a category with a target amount to start recording pledges.",
  },
  pledges: {
    tableTitle: "Donor Pledges",
    addButton: "Add donor / pledge",
    searchPlaceholder: "Search donor name, phone, or city...",
    emptyTitle: "No pledges recorded",
    emptyDescription: "Add a donor pledge to track promised amounts and installments.",
  },
  payments: {
    sectionTitle: "Installments",
    addButton: "Record installment",
    voidButton: "Void payment",
  },
} as const;

/**
 * Centralized field metadata (labels, placeholders, help text).
 * Forms import from here so field labels are easy to rename for the client.
 */
export const FIELD_META = {
  site: {
    name: { label: "Site Name", placeholder: "e.g., Main Derasar Complex" },
    shortDescription: {
      label: "Short Description",
      placeholder: "Brief summary of the project",
    },
    address: { label: "Address", placeholder: "Street, area, landmark" },
    city: { label: "City", placeholder: "e.g., Ahmedabad" },
    status: { label: "Status" },
    startDate: { label: "Start Date" },
    notes: { label: "Notes", placeholder: "Internal notes about this site..." },
  },
  category: {
    name: { label: "Category Name", placeholder: "e.g., Category A" },
    description: {
      label: "Description",
      placeholder: "What this fund covers",
    },
    targetAmountRupees: {
      label: "Target Amount (₹)",
      placeholder: "e.g., 2500000",
    },
    status: { label: "Status" },
    displayOrder: { label: "Display Order", placeholder: "1" },
    notes: { label: "Notes", placeholder: "Internal notes..." },
  },
  donor: {
    fullName: { label: "Full Name", placeholder: "e.g., Rameshbhai Shah" },
    phone: { label: "Phone", placeholder: "e.g., 9825012345" },
    altPhone: { label: "Alternate Phone", placeholder: "Optional" },
    email: { label: "Email", placeholder: "Optional" },
    address: { label: "Address", placeholder: "Residential or business address" },
    city: { label: "City", placeholder: "e.g., Surat" },
    notes: { label: "Donor Notes", placeholder: "Family reference, preferences..." },
  },
  pledge: {
    pledgedAmountRupees: {
      label: "Promised Amount (₹)",
      placeholder: "e.g., 101000",
    },
    pledgeDate: { label: "Pledge Date" },
    dueDate: { label: "Due Date (Optional)" },
    notes: { label: "Pledge Notes", placeholder: "Commitment remarks..." },
  },
  payment: {
    amountRupees: { label: "Amount Received (₹)", placeholder: "e.g., 25000" },
    paymentDate: { label: "Payment Date" },
    paymentMode: { label: "Payment Mode" },
    receiptNumber: {
      label: "Receipt Number",
      placeholder: "Manual receipt book no. (optional)",
    },
    referenceNo: {
      label: "Reference / UTR / Cheque No.",
      placeholder: "Cheque no., UTR, or ref (optional)",
    },
    notes: { label: "Notes", placeholder: "Optional remarks..." },
    voidReason: {
      label: "Reason for Voiding",
      placeholder: "Explain why this entry is being voided",
    },
  },
} as const;

/**
 * Centralized table column labels so column headers are changed in one place.
 */
export const TABLE_COLUMNS = {
  sites: {
    name: "Site",
    city: "City",
    status: "Status",
    categoriesCount: "Categories",
    target: "Target",
    pledged: "Pledged",
    received: "Received",
    progress: "Progress",
  },
  categories: {
    name: "Category",
    target: "Target",
    pledged: "Pledged",
    received: "Received",
    outstanding: "Outstanding",
    progress: "Progress",
    donorsCount: "Donors",
    status: "Status",
  },
  donorPledges: {
    donorName: "Donor Name",
    phone: "Phone",
    city: "City",
    pledgedAmount: "Promised",
    receivedAmount: "Received",
    balanceAmount: "Balance",
    status: "Status",
    lastPaymentDate: "Last Payment",
  },
  pledgeLogs: {
    effectiveDate: "Date",
    changeType: "Change",
    delta: "Adjustment",
    newAmount: "New Total",
    reason: "Reason",
    changedBy: "Updated By",
  },
  installments: {
    paymentDate: "Date",
    amount: "Amount",
    paymentMode: "Mode",
    receiptNumber: "Receipt No.",
    referenceNo: "Reference",
    receivedBy: "Received By",
    actions: "Actions",
  },
} as const;
