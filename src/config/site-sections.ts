import { UI_LABELS } from "@/config/app";

export interface SiteSectionDefinition {
  id: string;
  label: string;
  description: string;
  status: "active" | "coming_soon";
}

/**
 * Registry of stacked sections rendered on `/sites/[siteId]`.
 * Add future sections (e.g., Expenses, Milestones) here so sticky in-page
 * navigation and stacked layout automatically stay in sync.
 */
export const SITE_SECTIONS: readonly SiteSectionDefinition[] = [
  {
    id: "categories",
    label: UI_LABELS.categories.sectionTitle,
    description: UI_LABELS.categories.sectionDescription,
    status: "active",
  },
  {
    id: "upcoming-expenses",
    label: "Expenses & Bills (Planned)",
    description:
      "Placeholder section for tracking site bills and vendor disbursements.",
    status: "coming_soon",
  },
  {
    id: "upcoming-milestones",
    label: "Project Milestones (Planned)",
    description:
      "Placeholder section for tracking construction stages and key dates.",
    status: "coming_soon",
  },
];
