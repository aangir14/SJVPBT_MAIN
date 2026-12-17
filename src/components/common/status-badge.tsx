import { Badge } from "@/components/ui/badge";
import {
  CATEGORY_STATUS_LABELS,
  PLEDGE_STATUS_LABELS,
  SITE_STATUS_LABELS,
  type CategoryStatus,
  type PledgeStatus,
  type SiteStatus,
} from "@/config/app";
import { cn } from "@/lib/utils";

const SITE_STATUS_STYLES: Record<SiteStatus, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  completed: "border-sky-200 bg-sky-50 text-sky-700",
  on_hold: "border-amber-200 bg-amber-50 text-amber-800",
};

const PLEDGE_STATUS_STYLES: Record<PledgeStatus, string> = {
  pending: "border-slate-200 bg-slate-100 text-slate-700",
  partial: "border-amber-200 bg-amber-50 text-amber-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  overdue: "border-rose-200 bg-rose-50 text-rose-700",
};

export function SiteStatusBadge({ status }: { status: SiteStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", SITE_STATUS_STYLES[status])}
    >
      {SITE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function CategoryStatusBadge({ status }: { status: CategoryStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", SITE_STATUS_STYLES[status])}
    >
      {CATEGORY_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PledgeStatusBadge({ status }: { status: PledgeStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", PLEDGE_STATUS_STYLES[status])}
    >
      {PLEDGE_STATUS_LABELS[status]}
    </Badge>
  );
}
