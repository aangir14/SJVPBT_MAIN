"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Plus, Search } from "lucide-react";
import { SiteStatusBadge } from "@/components/common/status-badge";
import { SiteFormDialog } from "@/components/sites/site-form-dialog";
import { Button } from "@/components/ui/button";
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
import { formatINR } from "@/lib/money";
import type { SiteWithStats } from "@/server/sites";

interface SitesListViewProps {
  sites: SiteWithStats[];
  canCreate: boolean;
}

export function SitesListView({ sites, canCreate }: SitesListViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const filteredSites = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return sites;
    return sites.filter(
      (site) =>
        site.name.toLowerCase().includes(query) ||
        (site.city ?? "").toLowerCase().includes(query)
    );
  }, [sites, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {UI_LABELS.sites.pageTitle}
          </h1>
          <p className="text-sm text-muted-foreground">
            {UI_LABELS.sites.pageSubtitle}
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)} className="gap-1.5 self-start">
            <Plus className="h-4 w-4" />
            {UI_LABELS.sites.addButton}
          </Button>
        ) : null}
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={UI_LABELS.sites.searchPlaceholder}
            className="pl-9 bg-background"
          />
        </div>
      </div>

      {filteredSites.length === 0 ? (
        <div className="rounded-lg border bg-background px-6 py-14 text-center">
          <Building2 className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h2 className="mt-3 text-base font-medium text-foreground">
            {sites.length === 0
              ? UI_LABELS.sites.emptyTitle
              : "No matching sites"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sites.length === 0
              ? UI_LABELS.sites.emptyDescription
              : "Try clearing or changing your search query."}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-background overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>{TABLE_COLUMNS.sites.name}</TableHead>
                <TableHead>{TABLE_COLUMNS.sites.city}</TableHead>
                <TableHead>{TABLE_COLUMNS.sites.status}</TableHead>
                <TableHead className="text-right">
                  {TABLE_COLUMNS.sites.categoriesCount}
                </TableHead>
                <TableHead className="text-right">
                  {TABLE_COLUMNS.sites.target}
                </TableHead>
                <TableHead className="text-right">
                  {TABLE_COLUMNS.sites.pledged}
                </TableHead>
                <TableHead className="text-right">
                  {TABLE_COLUMNS.sites.received}
                </TableHead>
                <TableHead className="min-w-[160px]">
                  {TABLE_COLUMNS.sites.progress}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSites.map((site) => (
                <TableRow
                  key={site.id}
                  onMouseEnter={() => router.prefetch(`/sites/${site.id}`)}
                  onClick={() => router.push(`/sites/${site.id}`)}
                  className="cursor-pointer transition-colors hover:bg-muted/50"
                >
                  <TableCell>
                    <Link
                      href={`/sites/${site.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-foreground hover:underline"
                    >
                      {site.name}
                    </Link>
                    {site.shortDescription ? (
                      <div className="text-xs text-muted-foreground line-clamp-1">
                        {site.shortDescription}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {site.city || "—"}
                  </TableCell>
                  <TableCell>
                    <SiteStatusBadge status={site.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {site.categoriesCount}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium">
                    {formatINR(site.totalTargetPaise)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(site.totalPledgedPaise)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700 font-medium">
                    {formatINR(site.totalReceivedPaise)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Progress
                        value={site.progressPercent}
                        className="h-2 flex-1"
                      />
                      <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                        {site.progressPercent}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {canCreate ? (
        <SiteFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      ) : null}
    </div>
  );
}
