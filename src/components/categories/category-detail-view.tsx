"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { AddPledgeDialog } from "@/components/categories/add-pledge-dialog";
import { DonorPledgesTable } from "@/components/categories/donor-pledges-table";
import { PledgeDetailSheet } from "@/components/categories/pledge-detail-sheet";
import { CategoryStatusBadge } from "@/components/common/status-badge";
import { CategoryFormDialog } from "@/components/sites/category-form-dialog";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { UI_LABELS } from "@/config/app";
import { formatINR } from "@/lib/money";
import type { CategoryPageData } from "@/server/pledges";
import type { CategoryWithStats } from "@/server/sites";

interface CategoryDetailViewProps {
  data: CategoryPageData;
  initialQuery: string;
  canEditCategory: boolean;
  canDeleteCategory: boolean;
  canVoidPayment: boolean;
  canDeletePledge: boolean;
}

export function CategoryDetailView({
  data,
  initialQuery,
  canEditCategory,
  canDeleteCategory,
  canVoidPayment,
  canDeletePledge,
}: CategoryDetailViewProps) {
  const router = useRouter();
  const [editCategoryOpen, setEditCategoryOpen] = useState(false);
  const [addPledgeOpen, setAddPledgeOpen] = useState(false);
  const [selectedPledgeId, setSelectedPledgeId] = useState<number | null>(null);

  const selectedPledge =
    selectedPledgeId !== null
      ? (data.rows.find((r) => r.pledgeId === selectedPledgeId) ?? null)
      : null;

  const categoryForEdit: CategoryWithStats = {
    id: data.category.id,
    siteId: data.category.siteId,
    name: data.category.name,
    description: data.category.description,
    targetAmountPaise: data.category.targetAmountPaise,
    status: data.category.status,
    displayOrder: data.category.displayOrder,
    notes: data.category.notes,
    pledgedPaise: data.stats.totalPledgedPaise,
    receivedPaise: data.stats.totalReceivedPaise,
    outstandingPaise: data.stats.totalOutstandingPaise,
    donorCount: data.stats.donorCount,
    progressPercent: data.stats.progressPercent,
  };

  return (
    <div className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/sites">{UI_LABELS.nav.sites}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={`/sites/${data.site.id}`}>{data.site.name}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{data.category.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Top Category Header & 6 Stat Tiles */}
      <Card>
        <CardContent className="pt-6 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {data.category.name}
                </h1>
                <CategoryStatusBadge status={data.category.status} />
              </div>

              {data.category.description ? (
                <p className="text-sm text-muted-foreground max-w-2xl">
                  {data.category.description}
                </p>
              ) : null}

              {data.category.notes ? (
                <p className="text-xs text-muted-foreground rounded-md bg-muted/50 px-3 py-2 max-w-2xl">
                  {data.category.notes}
                </p>
              ) : null}
            </div>

            {canEditCategory ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditCategoryOpen(true)}
                className="gap-1.5 self-start"
              >
                <Pencil className="h-3.5 w-3.5" />
                {UI_LABELS.categories.editButton}
              </Button>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">Target</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatINR(data.stats.targetAmountPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Total Pledged
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {formatINR(data.stats.totalPledgedPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Total Received
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">
                {formatINR(data.stats.totalReceivedPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Outstanding
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-amber-700">
                {formatINR(data.stats.totalOutstandingPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Target Collected
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {data.stats.progressPercent}%
              </p>
              <Progress
                value={data.stats.progressPercent}
                className="mt-2 h-1.5"
              />
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Donors
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {data.stats.donorCount}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Donor Pledges TanStack Table */}
      <DonorPledgesTable
        rows={data.rows}
        initialQuery={initialQuery}
        onAddPledge={() => setAddPledgeOpen(true)}
        onSelectPledge={(pledgeId) => setSelectedPledgeId(pledgeId)}
      />

      <PledgeDetailSheet
        pledge={selectedPledge}
        open={selectedPledge !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedPledgeId(null);
        }}
        canVoidPayment={canVoidPayment}
        canDeletePledge={canDeletePledge}
      />

      {canEditCategory ? (
        <CategoryFormDialog
          open={editCategoryOpen}
          onOpenChange={setEditCategoryOpen}
          siteId={data.site.id}
          category={categoryForEdit}
          canDelete={canDeleteCategory}
          onDeleted={() => router.push(`/sites/${data.site.id}`)}
        />
      ) : null}

      <AddPledgeDialog
        open={addPledgeOpen}
        onOpenChange={setAddPledgeOpen}
        categoryId={data.category.id}
        categoryName={data.category.name}
        donorOptions={data.donorOptions}
      />
    </div>
  );
}
