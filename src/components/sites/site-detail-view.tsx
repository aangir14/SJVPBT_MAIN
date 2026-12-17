"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import {
  CategoryStatusBadge,
  SiteStatusBadge,
} from "@/components/common/status-badge";
import { CategoryFormDialog } from "@/components/sites/category-form-dialog";
import { SiteFormDialog } from "@/components/sites/site-form-dialog";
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TABLE_COLUMNS, UI_LABELS } from "@/config/app";
import { SITE_SECTIONS } from "@/config/site-sections";
import { formatDateIN } from "@/lib/format";
import { formatINR } from "@/lib/money";
import type { CategoryWithStats, SiteWithStats } from "@/server/sites";

interface SiteDetailViewProps {
  site: SiteWithStats;
  categories: CategoryWithStats[];
  canEditSite: boolean;
  canDeleteSite: boolean;
  canCreateCategory: boolean;
}

export function SiteDetailView({
  site,
  categories,
  canEditSite,
  canDeleteSite,
  canCreateCategory,
}: SiteDetailViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [editSiteOpen, setEditSiteOpen] = useState(false);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return categories;
    return categories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(query) ||
        (cat.description ?? "").toLowerCase().includes(query)
    );
  }, [categories, search]);

  const comingSoonSections = SITE_SECTIONS.filter(
    (section) => section.status === "coming_soon"
  );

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
            <BreadcrumbPage>{site.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Top Site Header & Summary */}
      <Card>
        <CardContent className="pt-6 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {site.name}
                </h1>
                <SiteStatusBadge status={site.status} />
              </div>

              {site.shortDescription ? (
                <p className="text-sm text-muted-foreground max-w-2xl">
                  {site.shortDescription}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground pt-1">
                {site.address || site.city ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {[site.address, site.city].filter(Boolean).join(", ")}
                  </span>
                ) : null}
                {site.startDate ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    Started {formatDateIN(site.startDate)}
                  </span>
                ) : null}
              </div>

              {site.notes ? (
                <p className="text-xs text-muted-foreground rounded-md bg-muted/50 px-3 py-2 max-w-2xl">
                  {site.notes}
                </p>
              ) : null}
            </div>

            {canEditSite ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditSiteOpen(true)}
                className="gap-1.5 self-start"
              >
                <Pencil className="h-3.5 w-3.5" />
                {UI_LABELS.sites.editButton}
              </Button>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Total Target
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {formatINR(site.totalTargetPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Total Pledged
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {formatINR(site.totalPledgedPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Total Received
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">
                {formatINR(site.totalReceivedPaise)}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Outstanding
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-amber-700">
                {formatINR(site.totalOutstandingPaise)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sticky In-Page Section Navigation */}
      <nav
        aria-label="Site sections"
        className="sticky top-14 z-20 -mx-4 border-y bg-background/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-lg sm:border"
      >
        <div className="flex items-center gap-2 overflow-x-auto">
          {SITE_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <span>{section.label}</span>
              {section.status === "coming_soon" ? (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal">
                  Soon
                </span>
              ) : null}
            </a>
          ))}
        </div>
      </nav>

      {/* Section 1: Donation Categories */}
      <section id="categories" className="scroll-mt-32 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {UI_LABELS.categories.sectionTitle}
            </h2>
            <p className="text-sm text-muted-foreground">
              {UI_LABELS.categories.sectionDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={UI_LABELS.categories.searchPlaceholder}
                className="pl-9 bg-background"
              />
            </div>

            {canCreateCategory ? (
              <Button
                onClick={() => setAddCategoryOpen(true)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                {UI_LABELS.categories.addButton}
              </Button>
            ) : null}
          </div>
        </div>

        {filteredCategories.length === 0 ? (
          <div className="rounded-lg border bg-background px-6 py-12 text-center">
            <Layers className="mx-auto h-8 w-8 text-muted-foreground/60" />
            <h3 className="mt-3 text-base font-medium text-foreground">
              {categories.length === 0
                ? UI_LABELS.categories.emptyTitle
                : "No matching categories"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {categories.length === 0
                ? UI_LABELS.categories.emptyDescription
                : "Try adjusting your search query."}
            </p>
          </div>
        ) : (
          <div className="rounded-lg border bg-background overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>{TABLE_COLUMNS.categories.name}</TableHead>
                  <TableHead className="text-right">
                    {TABLE_COLUMNS.categories.target}
                  </TableHead>
                  <TableHead className="text-right">
                    {TABLE_COLUMNS.categories.pledged}
                  </TableHead>
                  <TableHead className="text-right">
                    {TABLE_COLUMNS.categories.received}
                  </TableHead>
                  <TableHead className="text-right">
                    {TABLE_COLUMNS.categories.outstanding}
                  </TableHead>
                  <TableHead className="min-w-[150px]">
                    {TABLE_COLUMNS.categories.progress}
                  </TableHead>
                  <TableHead className="text-right">
                    {TABLE_COLUMNS.categories.donorsCount}
                  </TableHead>
                  <TableHead>{TABLE_COLUMNS.categories.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCategories.map((cat) => (
                  <TableRow
                    key={cat.id}
                    onMouseEnter={() =>
                      router.prefetch(
                        `/sites/${site.id}/categories/${cat.id}`
                      )
                    }
                    onClick={() =>
                      router.push(`/sites/${site.id}/categories/${cat.id}`)
                    }
                    className="cursor-pointer transition-colors hover:bg-muted/50"
                  >
                    <TableCell>
                      <Link
                        href={`/sites/${site.id}/categories/${cat.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-medium text-foreground hover:underline"
                      >
                        {cat.name}
                      </Link>
                      {cat.description ? (
                        <div className="text-xs text-muted-foreground line-clamp-1">
                          {cat.description}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {formatINR(cat.targetAmountPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(cat.pledgedPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-emerald-700 font-medium">
                      {formatINR(cat.receivedPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-amber-700">
                      {formatINR(cat.outstandingPaise)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Progress
                          value={cat.progressPercent}
                          className="h-2 flex-1"
                        />
                        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                          {cat.progressPercent}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {cat.donorCount}
                    </TableCell>
                    <TableCell>
                      <CategoryStatusBadge status={cat.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {/* Placeholder Area for Future Registered Sections */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span>More sections coming soon</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {comingSoonSections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-32 rounded-lg border border-dashed bg-muted/20 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-foreground">
                  {section.label}
                </h3>
                <span className="rounded-full border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                  Placeholder
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {section.description}
              </p>
            </section>
          ))}
        </div>
      </div>

      {canEditSite ? (
        <SiteFormDialog
          open={editSiteOpen}
          onOpenChange={setEditSiteOpen}
          site={site}
          canDelete={canDeleteSite}
        />
      ) : null}

      {canCreateCategory ? (
        <CategoryFormDialog
          open={addCategoryOpen}
          onOpenChange={setAddCategoryOpen}
          siteId={site.id}
        />
      ) : null}
    </div>
  );
}
