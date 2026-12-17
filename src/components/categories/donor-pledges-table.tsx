"use client";

import { useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { PledgeStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  APP_CONFIG,
  PLEDGE_STATUS_LABELS,
  TABLE_COLUMNS,
  UI_LABELS,
  type PledgeStatus,
} from "@/config/app";
import { formatDateIN } from "@/lib/format";
import { formatINR } from "@/lib/money";
import type { CategoryPledgeRow } from "@/server/pledges";

interface DonorPledgesTableProps {
  rows: CategoryPledgeRow[];
  initialQuery: string;
  onAddPledge: () => void;
  onSelectPledge: (pledgeId: number) => void;
}

const STATUS_FILTER_OPTIONS: Array<{
  value: "all" | PledgeStatus;
  label: string;
}> = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: PLEDGE_STATUS_LABELS.pending },
  { value: "partial", label: PLEDGE_STATUS_LABELS.partial },
  { value: "completed", label: PLEDGE_STATUS_LABELS.completed },
  { value: "overdue", label: PLEDGE_STATUS_LABELS.overdue },
];

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof features, CategoryPledgeRow>();

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp className="ml-1 h-3.5 w-3.5" />;
  if (direction === "desc") return <ArrowDown className="ml-1 h-3.5 w-3.5" />;
  return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />;
}

export function DonorPledgesTable({
  rows,
  initialQuery,
  onAddPledge,
  onSelectPledge,
}: DonorPledgesTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | PledgeStatus>("all");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "donorName", desc: false },
  ]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: APP_CONFIG.pagination.defaultPageSize,
  });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (nextValue: string) => {
    setSearchInput(nextValue);
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextValue.trim()) {
        params.set("q", nextValue.trim());
      } else {
        params.delete("q");
      }
      const queryString = params.toString();
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
        scroll: false,
      });
    }, 200);
  };

  const filteredRows = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.donorName.toLowerCase().includes(q) ||
        (row.phone ?? "").toLowerCase().includes(q) ||
        (row.city ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, searchInput, statusFilter]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("donorName", {
          header: ({ column }) => (
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="inline-flex items-center font-medium hover:text-foreground"
            >
              {TABLE_COLUMNS.donorPledges.donorName}
              <SortIcon direction={column.getIsSorted()} />
            </button>
          ),
          cell: ({ row }) => (
            <span className="font-medium text-foreground">
              {row.original.donorName}
            </span>
          ),
        }),
        columnHelper.accessor("phone", {
          enableSorting: false,
          header: TABLE_COLUMNS.donorPledges.phone,
          cell: ({ row }) => (
            <span className="text-muted-foreground tabular-nums">
              {row.original.phone || "—"}
            </span>
          ),
        }),
        columnHelper.accessor("city", {
          header: ({ column }) => (
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="inline-flex items-center font-medium hover:text-foreground"
            >
              {TABLE_COLUMNS.donorPledges.city}
              <SortIcon direction={column.getIsSorted()} />
            </button>
          ),
          cell: ({ row }) => (
            <span className="text-muted-foreground">
              {row.original.city || "—"}
            </span>
          ),
        }),
        columnHelper.accessor("pledgedAmountPaise", {
          header: ({ column }) => (
            <div className="text-right">
              <button
                type="button"
                onClick={() =>
                  column.toggleSorting(column.getIsSorted() === "asc")
                }
                className="inline-flex items-center justify-end font-medium hover:text-foreground"
              >
                {TABLE_COLUMNS.donorPledges.pledgedAmount}
                <SortIcon direction={column.getIsSorted()} />
              </button>
            </div>
          ),
          cell: ({ row }) => (
            <div className="text-right tabular-nums font-medium">
              {formatINR(row.original.pledgedAmountPaise)}
            </div>
          ),
        }),
        columnHelper.accessor("pledgeDate", {
          header: ({ column }) => (
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="inline-flex items-center font-medium hover:text-foreground"
            >
              {TABLE_COLUMNS.donorPledges.pledgeDate}
              <SortIcon direction={column.getIsSorted()} />
            </button>
          ),
          cell: ({ row }) => (
            <span className="tabular-nums text-muted-foreground">
              {formatDateIN(row.original.pledgeDate)}
            </span>
          ),
        }),
        columnHelper.accessor("paidAmountPaise", {
          header: ({ column }) => (
            <div className="text-right">
              <button
                type="button"
                onClick={() =>
                  column.toggleSorting(column.getIsSorted() === "asc")
                }
                className="inline-flex items-center justify-end font-medium hover:text-foreground"
              >
                {TABLE_COLUMNS.donorPledges.receivedAmount}
                <SortIcon direction={column.getIsSorted()} />
              </button>
            </div>
          ),
          cell: ({ row }) => (
            <div className="text-right tabular-nums font-medium text-emerald-700">
              {formatINR(row.original.paidAmountPaise)}
            </div>
          ),
        }),
        columnHelper.accessor("balanceAmountPaise", {
          header: ({ column }) => (
            <div className="text-right">
              <button
                type="button"
                onClick={() =>
                  column.toggleSorting(column.getIsSorted() === "asc")
                }
                className="inline-flex items-center justify-end font-medium hover:text-foreground"
              >
                {TABLE_COLUMNS.donorPledges.balanceAmount}
                <SortIcon direction={column.getIsSorted()} />
              </button>
            </div>
          ),
          cell: ({ row }) => (
            <div className="text-right tabular-nums text-amber-700">
              {formatINR(row.original.balanceAmountPaise)}
            </div>
          ),
        }),
        columnHelper.accessor("status", {
          header: ({ column }) => (
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="inline-flex items-center font-medium hover:text-foreground"
            >
              {TABLE_COLUMNS.donorPledges.status}
              <SortIcon direction={column.getIsSorted()} />
            </button>
          ),
          cell: ({ row }) => <PledgeStatusBadge status={row.original.status} />,
        }),
        columnHelper.accessor("lastPaymentDate", {
          header: ({ column }) => (
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="inline-flex items-center font-medium hover:text-foreground"
            >
              {TABLE_COLUMNS.donorPledges.lastPaymentDate}
              <SortIcon direction={column.getIsSorted()} />
            </button>
          ),
          cell: ({ row }) => (
            <span className="tabular-nums text-muted-foreground">
              {formatDateIN(row.original.lastPaymentDate)}
            </span>
          ),
        }),
        columnHelper.display({
          id: "actions",
          header: () => <span className="sr-only">Details</span>,
          cell: ({ row }) => (
            <div className="text-right">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPledge(row.original.pledgeId);
                }}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
            </div>
          ),
        }),
      ]),
    [onSelectPledge]
  );

  const table = useTable({
    features,
    columns,
    data: filteredRows,
    state: {
      sorting,
      pagination,
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  const footerTotals = useMemo(() => {
    let pledged = 0;
    let received = 0;
    let balance = 0;
    for (const row of filteredRows) {
      pledged += row.pledgedAmountPaise;
      received += row.paidAmountPaise;
      balance += row.balanceAmountPaise;
    }
    return { pledged, received, balance };
  }, [filteredRows]);

  const { pageIndex, pageSize } = table.state.pagination;
  const totalCount = filteredRows.length;
  const startItem = totalCount === 0 ? 0 : pageIndex * pageSize + 1;
  const endItem = Math.min((pageIndex + 1) * pageSize, totalCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            {UI_LABELS.pledges.tableTitle}
          </h2>
          <p className="text-xs text-muted-foreground">
            Click any row or &ldquo;View&rdquo; to inspect donor details and
            record installments.
          </p>
        </div>

        <Button onClick={onAddPledge} className="gap-1.5 self-start">
          <Plus className="h-4 w-4" />
          {UI_LABELS.pledges.addButton}
        </Button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={UI_LABELS.pledges.searchPlaceholder}
              className="pl-9 bg-background"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val as "all" | PledgeStatus);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            <SelectTrigger className="w-[170px] bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground tabular-nums">
          {totalCount} {totalCount === 1 ? "pledge" : "pledges"}
        </p>
      </div>

      {totalCount === 0 ? (
        <div className="rounded-lg border bg-background px-6 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h3 className="mt-3 text-base font-medium text-foreground">
            {rows.length === 0
              ? UI_LABELS.pledges.emptyTitle
              : "No matching pledges"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length === 0
              ? UI_LABELS.pledges.emptyDescription
              : "Try clearing your search or changing the status filter."}
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-lg border bg-background overflow-hidden">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow
                    key={headerGroup.id}
                    className="bg-muted/40 hover:bg-muted/40"
                  >
                    {headerGroup.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder ? null : (
                          <table.FlexRender header={header} />
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    onClick={() => onSelectPledge(row.original.pledgeId)}
                    className="cursor-pointer transition-colors hover:bg-muted/50"
                  >
                    {row.getAllCells().map((cell) => (
                      <TableCell key={cell.id}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="bg-muted/50 font-semibold">
                  <TableCell colSpan={3}>
                    Totals ({totalCount}{" "}
                    {totalCount === 1 ? "pledge" : "pledges"})
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(footerTotals.pledged)}
                  </TableCell>
                  <TableCell />
                  <TableCell className="text-right tabular-nums text-emerald-700">
                    {formatINR(footerTotals.received)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-amber-700">
                    {formatINR(footerTotals.balance)}
                  </TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">
              Showing {startItem}–{endItem} of {totalCount}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                Previous
              </Button>
              <span className="tabular-nums px-1">
                Page {pageIndex + 1} of {Math.max(1, table.getPageCount())}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                Next
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
