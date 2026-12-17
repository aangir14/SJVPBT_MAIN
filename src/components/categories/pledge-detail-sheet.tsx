"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { PledgeStatusBadge } from "@/components/common/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  FIELD_META,
  PAYMENT_MODE_LABELS,
  TABLE_COLUMNS,
  UI_LABELS,
  type PaymentMode,
} from "@/config/app";
import { formatDateIN, todayIST } from "@/lib/format";
import {
  calculatePaidAndBalance,
  derivePledgeStatus,
  formatINR,
  paiseToRupeesInput,
  parseRupeesToPaise,
} from "@/lib/money";
import {
  donorFormSchema,
  paymentFormSchema,
  updatePledgeFormSchema,
  voidPaymentFormSchema,
  type DonorFormValues,
  type PaymentFormValues,
  type UpdatePledgeFormValues,
  type VoidPaymentFormValues,
} from "@/lib/validations/pledges";
import { updateDonorAction } from "@/server/donors";
import {
  checkReceiptNumberExistsAction,
  createPaymentAction,
  getPledgeInstallmentsAction,
  voidPaymentAction,
  type InstallmentRow,
} from "@/server/payments";
import {
  softDeletePledgeAction,
  updatePledgeAction,
  type CategoryPledgeRow,
} from "@/server/pledges";

interface PledgeDetailSheetProps {
  pledge: CategoryPledgeRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canVoidPayment: boolean;
  canDeletePledge: boolean;
}

const PAYMENT_MODES: PaymentMode[] = [
  "cash",
  "cheque",
  "upi",
  "bank_transfer",
  "other",
];

export function PledgeDetailSheet({
  pledge,
  open,
  onOpenChange,
  canVoidPayment,
  canDeletePledge,
}: PledgeDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {open && pledge ? (
        <PledgeDetailSheetBody
          key={pledge.pledgeId}
          pledge={pledge}
          onClose={() => onOpenChange(false)}
          canVoidPayment={canVoidPayment}
          canDeletePledge={canDeletePledge}
        />
      ) : null}
    </Sheet>
  );
}

function PledgeDetailSheetBody({
  pledge,
  onClose,
  canVoidPayment,
  canDeletePledge,
}: {
  pledge: CategoryPledgeRow;
  onClose: () => void;
  canVoidPayment: boolean;
  canDeletePledge: boolean;
}) {
  const router = useRouter();
  const [installments, setInstallments] = useState<InstallmentRow[] | null>(
    null
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [voidingPaymentId, setVoidingPaymentId] = useState<number | null>(null);

  const [editingDonor, setEditingDonor] = useState(false);
  const [editingPledge, setEditingPledge] = useState(false);

  const refreshInstallments = async () => {
    setLoadError(null);
    const res = await getPledgeInstallmentsAction(pledge.pledgeId);
    if (!res.success) {
      setLoadError(res.error ?? "Failed to load installments.");
      return;
    }
    setInstallments(res.data ?? []);
  };

  useEffect(() => {
    let active = true;
    getPledgeInstallmentsAction(pledge.pledgeId).then((res) => {
      if (!active) return;
      if (!res.success) {
        setLoadError(res.error ?? "Failed to load installments.");
      } else {
        setInstallments(res.data ?? []);
      }
    });
    return () => {
      active = false;
    };
  }, [pledge.pledgeId]);

  const activePaymentAmounts =
    installments === null
      ? [pledge.paidAmountPaise]
      : installments.filter((p) => !p.voidedAt).map((p) => p.amountPaise);

  const { paidPaise, balancePaise, excessPaise } = calculatePaidAndBalance(
    pledge.pledgedAmountPaise,
    activePaymentAmounts
  );

  const liveStatus = derivePledgeStatus({
    pledgedAmountPaise: pledge.pledgedAmountPaise,
    paidAmountPaise: paidPaise,
    dueDate: pledge.dueDate,
    statusOverride: pledge.statusOverride,
    today: todayIST(),
  });

  const handleMutationSuccess = async () => {
    await refreshInstallments();
    router.refresh();
  };

  return (
    <SheetContent
      side="right"
      className="w-full sm:max-w-2xl overflow-y-auto p-0"
    >
      <div className="p-6 space-y-6">
        <SheetHeader className="p-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5 pr-8">
            <SheetTitle className="text-xl">{pledge.donorName}</SheetTitle>
            <PledgeStatusBadge status={liveStatus} />
          </div>
          <SheetDescription>
            {[pledge.phone, pledge.city].filter(Boolean).join(" · ") ||
              "Donor pledge & installment history"}
          </SheetDescription>
        </SheetHeader>

        {/* Running Totals */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Promised</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">
              {formatINR(pledge.pledgedAmountPaise)}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Total Paid</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-emerald-700">
              {formatINR(paidPaise)}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Balance</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-amber-700">
              {formatINR(balancePaise)}
            </p>
          </div>
        </div>

        {excessPaise > 0 ? (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <AlertDescription>
              Total payments exceed the promised amount by{" "}
              <span className="font-semibold">{formatINR(excessPaise)}</span>.
            </AlertDescription>
          </Alert>
        ) : null}

        <Separator />

        {/* Add Installment Form */}
        <AddInstallmentSection
          pledgeId={pledge.pledgeId}
          pledgedAmountPaise={pledge.pledgedAmountPaise}
          currentPaidPaise={paidPaise}
          onCreated={handleMutationSuccess}
        />

        <Separator />

        {/* Installments Table */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              {UI_LABELS.payments.sectionTitle}
            </h3>
            {installments ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {installments.filter((p) => !p.voidedAt).length} active
                {installments.some((p) => p.voidedAt)
                  ? ` · ${installments.filter((p) => p.voidedAt).length} voided`
                  : ""}
              </span>
            ) : null}
          </div>

          {loadError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{loadError}</AlertDescription>
            </Alert>
          ) : installments === null ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : installments.length === 0 ? (
            <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
              No installments recorded yet. Use the form above to record the
              first payment.
            </p>
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>{TABLE_COLUMNS.installments.paymentDate}</TableHead>
                    <TableHead className="text-right">
                      {TABLE_COLUMNS.installments.amount}
                    </TableHead>
                    <TableHead>{TABLE_COLUMNS.installments.paymentMode}</TableHead>
                    <TableHead>
                      {TABLE_COLUMNS.installments.receiptNumber}
                    </TableHead>
                    <TableHead>{TABLE_COLUMNS.installments.referenceNo}</TableHead>
                    <TableHead>{TABLE_COLUMNS.installments.receivedBy}</TableHead>
                    <TableHead className="text-right">
                      {TABLE_COLUMNS.installments.actions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {installments.map((item) => {
                    const isVoided = Boolean(item.voidedAt);
                    return (
                      <TableRow
                        key={item.id}
                        className={isVoided ? "bg-muted/30 opacity-65" : undefined}
                      >
                        <TableCell className="tabular-nums text-xs">
                          <span className={isVoided ? "line-through" : undefined}>
                            {formatDateIN(item.paymentDate)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs font-medium">
                          <span className={isVoided ? "line-through" : undefined}>
                            {formatINR(item.amountPaise)}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          {PAYMENT_MODE_LABELS[item.paymentMode]}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {item.receiptNumber || "—"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {item.referenceNo || "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.receivedByName}
                        </TableCell>
                        <TableCell className="text-right">
                          {isVoided ? (
                            <Badge
                              variant="outline"
                              title={item.voidReason ?? undefined}
                              className="border-rose-200 bg-rose-50 text-rose-700 text-[10px]"
                            >
                              Voided
                            </Badge>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                title="Printable receipt"
                              >
                                <Link href={`/receipts/${item.id}`} target="_blank">
                                  <Printer className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                              {canVoidPayment ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                  onClick={() => setVoidingPaymentId(item.id)}
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {voidingPaymentId !== null ? (
            <VoidPaymentPanel
              paymentId={voidingPaymentId}
              onCancel={() => setVoidingPaymentId(null)}
              onVoided={async () => {
                setVoidingPaymentId(null);
                await handleMutationSuccess();
              }}
            />
          ) : null}
        </div>

        <Separator />

        {/* Donor Details (Editable) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Donor Details
            </h3>
            {!editingDonor ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => setEditingDonor(true)}
              >
                <Pencil className="h-3 w-3" />
                Edit
              </Button>
            ) : null}
          </div>

          {editingDonor ? (
            <EditDonorForm
              pledge={pledge}
              onCancel={() => setEditingDonor(false)}
              onSaved={() => {
                setEditingDonor(false);
                router.refresh();
              }}
            />
          ) : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/15 p-3.5 text-xs">
              <div>
                <dt className="text-muted-foreground">Full Name</dt>
                <dd className="font-medium text-foreground">{pledge.donorName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="tabular-nums">{pledge.phone || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Alternate Phone</dt>
                <dd className="tabular-nums">{pledge.altPhone || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="truncate">{pledge.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">City</dt>
                <dd>{pledge.city || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Address</dt>
                <dd>{pledge.address || "—"}</dd>
              </div>
              {pledge.donorNotes ? (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd>{pledge.donorNotes}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </div>

        <Separator />

        {/* Pledge Details (Editable) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Pledge Details
            </h3>
            {!editingPledge ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => setEditingPledge(true)}
              >
                <Pencil className="h-3 w-3" />
                Edit
              </Button>
            ) : null}
          </div>

          {editingPledge ? (
            <EditPledgeForm
              pledge={pledge}
              canDelete={canDeletePledge}
              onCancel={() => setEditingPledge(false)}
              onSaved={() => {
                setEditingPledge(false);
                router.refresh();
              }}
              onDeleted={() => {
                onClose();
                router.refresh();
              }}
            />
          ) : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/15 p-3.5 text-xs">
              <div>
                <dt className="text-muted-foreground">Promised Amount</dt>
                <dd className="font-medium tabular-nums">
                  {formatINR(pledge.pledgedAmountPaise)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Pledge Date</dt>
                <dd className="tabular-nums">{formatDateIN(pledge.pledgeDate)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Due Date</dt>
                <dd className="tabular-nums">{formatDateIN(pledge.dueDate)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last Payment</dt>
                <dd className="tabular-nums">
                  {formatDateIN(pledge.lastPaymentDate)}
                </dd>
              </div>
              {pledge.pledgeNotes ? (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Notes</dt>
                  <dd>{pledge.pledgeNotes}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </div>
      </div>
    </SheetContent>
  );
}

function AddInstallmentSection({
  pledgeId,
  pledgedAmountPaise,
  currentPaidPaise,
  onCreated,
}: {
  pledgeId: number;
  pledgedAmountPaise: number;
  currentPaidPaise: number;
  onCreated: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [duplicateReceipt, setDuplicateReceipt] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      amountRupees: "",
      paymentDate: todayIST(),
      paymentMode: "cash",
      receiptNumber: "",
      referenceNo: "",
      notes: "",
    },
  });

  const amountInput = useWatch({ control, name: "amountRupees" });
  const enteredPaise = parseRupeesToPaise(amountInput ?? "") ?? 0;
  const projectedTotalPaise = currentPaidPaise + enteredPaise;
  const willExceedPledge =
    enteredPaise > 0 && projectedTotalPaise > pledgedAmountPaise;
  const projectedExcessPaise = projectedTotalPaise - pledgedAmountPaise;

  const checkReceiptNumber = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setDuplicateReceipt(null);
      return;
    }
    const res = await checkReceiptNumberExistsAction(trimmed);
    setDuplicateReceipt(res.exists ? trimmed : null);
  };

  const onSubmit = (values: PaymentFormValues) => {
    setServerError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await createPaymentAction(pledgeId, values);
      if (!result.success) {
        setServerError(result.error ?? "Could not record installment.");
        return;
      }

      reset({
        amountRupees: "",
        paymentDate: todayIST(),
        paymentMode: values.paymentMode,
        receiptNumber: "",
        referenceNo: "",
        notes: "",
      });
      setDuplicateReceipt(null);
      setSuccessMsg("Installment recorded.");
      await onCreated();
    });
  };

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">
        {UI_LABELS.payments.addButton}
      </h3>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-3 rounded-lg border bg-muted/15 p-4"
      >
        {serverError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        {successMsg ? (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <AlertDescription>{successMsg}</AlertDescription>
          </Alert>
        ) : null}

        {willExceedPledge ? (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <AlertDescription>
              This payment makes the total ({formatINR(projectedTotalPaise)})
              exceed the pledge by {formatINR(projectedExcessPaise)}. You can
              still save if intentional.
            </AlertDescription>
          </Alert>
        ) : null}

        {duplicateReceipt ? (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <AlertDescription>
              Receipt number{" "}
              <span className="font-semibold">{duplicateReceipt}</span> already
              exists on another active payment. Please verify before saving.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="pay-amount" className="text-xs">
              {FIELD_META.payment.amountRupees.label} *
            </Label>
            <Input
              id="pay-amount"
              inputMode="decimal"
              placeholder={FIELD_META.payment.amountRupees.placeholder}
              disabled={isPending}
              className="bg-background"
              {...register("amountRupees")}
            />
            {errors.amountRupees ? (
              <p className="text-xs text-destructive">
                {errors.amountRupees.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-date" className="text-xs">
              {FIELD_META.payment.paymentDate.label} *
            </Label>
            <Input
              id="pay-date"
              type="date"
              disabled={isPending}
              className="bg-background"
              {...register("paymentDate")}
            />
            {errors.paymentDate ? (
              <p className="text-xs text-destructive">
                {errors.paymentDate.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-mode" className="text-xs">
              {FIELD_META.payment.paymentMode.label} *
            </Label>
            <Controller
              name="paymentMode"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={isPending}
                >
                  <SelectTrigger id="pay-mode" className="w-full bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_MODES.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {PAYMENT_MODE_LABELS[mode]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="pay-receipt" className="text-xs">
              {FIELD_META.payment.receiptNumber.label}
            </Label>
            <Input
              id="pay-receipt"
              placeholder={FIELD_META.payment.receiptNumber.placeholder}
              disabled={isPending}
              className="bg-background"
              {...register("receiptNumber", {
                onBlur: (e) => {
                  void checkReceiptNumber(e.target.value);
                },
              })}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-ref" className="text-xs">
              {FIELD_META.payment.referenceNo.label}
            </Label>
            <Input
              id="pay-ref"
              placeholder={FIELD_META.payment.referenceNo.placeholder}
              disabled={isPending}
              className="bg-background"
              {...register("referenceNo")}
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="pay-notes" className="text-xs">
            {FIELD_META.payment.notes.label}
          </Label>
          <Input
            id="pay-notes"
            placeholder={FIELD_META.payment.notes.placeholder}
            disabled={isPending}
            className="bg-background"
            {...register("notes")}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isPending} className="gap-1.5">
            {isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Recording...
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Save installment
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

function VoidPaymentPanel({
  paymentId,
  onCancel,
  onVoided,
}: {
  paymentId: number;
  onCancel: () => void;
  onVoided: () => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<VoidPaymentFormValues>({
    resolver: zodResolver(voidPaymentFormSchema),
    defaultValues: { voidReason: "" },
  });

  const onSubmit = (values: VoidPaymentFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = await voidPaymentAction(paymentId, values);
      if (!result.success) {
        setServerError(result.error ?? "Could not void payment.");
        return;
      }
      await onVoided();
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-3 rounded-lg border border-rose-200 bg-rose-50/50 p-3.5"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-rose-900">
          Void Installment #{paymentId}
        </p>
      </div>

      {serverError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1">
        <Label htmlFor="void-reason" className="text-xs">
          {FIELD_META.payment.voidReason.label} *
        </Label>
        <Input
          id="void-reason"
          placeholder={FIELD_META.payment.voidReason.placeholder}
          disabled={isPending}
          className="bg-background"
          {...register("voidReason")}
        />
        {errors.voidReason ? (
          <p className="text-xs text-destructive">{errors.voidReason.message}</p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          disabled={isPending}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="destructive"
          size="sm"
          disabled={isPending}
        >
          {isPending ? "Voiding..." : "Confirm Void"}
        </Button>
      </div>
    </form>
  );
}

function EditDonorForm({
  pledge,
  onCancel,
  onSaved,
}: {
  pledge: CategoryPledgeRow;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DonorFormValues>({
    resolver: zodResolver(donorFormSchema),
    defaultValues: {
      fullName: pledge.donorName,
      phone: pledge.phone ?? "",
      altPhone: pledge.altPhone ?? "",
      email: pledge.email ?? "",
      address: pledge.address ?? "",
      city: pledge.city ?? "",
      notes: pledge.donorNotes ?? "",
    },
  });

  const onSubmit = (values: DonorFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = await updateDonorAction(
        pledge.donorId,
        values,
        `/sites/${pledge.siteId}/categories/${pledge.categoryId}`
      );
      if (!result.success) {
        setServerError(result.error ?? "Could not update donor.");
        return;
      }
      onSaved();
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-3 rounded-lg border bg-muted/15 p-3.5"
    >
      {serverError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1">
        <Label htmlFor="edit-donor-name" className="text-xs">
          {FIELD_META.donor.fullName.label} *
        </Label>
        <Input
          id="edit-donor-name"
          disabled={isPending}
          className="bg-background"
          {...register("fullName")}
        />
        {errors.fullName ? (
          <p className="text-xs text-destructive">{errors.fullName.message}</p>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="edit-donor-phone" className="text-xs">
            {FIELD_META.donor.phone.label}
          </Label>
          <Input
            id="edit-donor-phone"
            disabled={isPending}
            className="bg-background"
            {...register("phone")}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="edit-donor-alt-phone" className="text-xs">
            {FIELD_META.donor.altPhone.label}
          </Label>
          <Input
            id="edit-donor-alt-phone"
            disabled={isPending}
            className="bg-background"
            {...register("altPhone")}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="edit-donor-email" className="text-xs">
            {FIELD_META.donor.email.label}
          </Label>
          <Input
            id="edit-donor-email"
            disabled={isPending}
            className="bg-background"
            {...register("email")}
          />
          {errors.email ? (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          ) : null}
        </div>
        <div className="space-y-1">
          <Label htmlFor="edit-donor-city" className="text-xs">
            {FIELD_META.donor.city.label}
          </Label>
          <Input
            id="edit-donor-city"
            disabled={isPending}
            className="bg-background"
            {...register("city")}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="edit-donor-address" className="text-xs">
          {FIELD_META.donor.address.label}
        </Label>
        <Input
          id="edit-donor-address"
          disabled={isPending}
          className="bg-background"
          {...register("address")}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="edit-donor-notes" className="text-xs">
          {FIELD_META.donor.notes.label}
        </Label>
        <Textarea
          id="edit-donor-notes"
          rows={2}
          disabled={isPending}
          className="bg-background"
          {...register("notes")}
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          disabled={isPending}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Saving..." : "Save donor"}
        </Button>
      </div>
    </form>
  );
}

function EditPledgeForm({
  pledge,
  canDelete,
  onCancel,
  onSaved,
  onDeleted,
}: {
  pledge: CategoryPledgeRow;
  canDelete: boolean;
  onCancel: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdatePledgeFormValues>({
    resolver: zodResolver(updatePledgeFormSchema),
    defaultValues: {
      pledgedAmountRupees: paiseToRupeesInput(pledge.pledgedAmountPaise),
      pledgeDate: pledge.pledgeDate,
      dueDate: pledge.dueDate ?? "",
      notes: pledge.pledgeNotes ?? "",
    },
  });

  const onSubmit = (values: UpdatePledgeFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = await updatePledgeAction(pledge.pledgeId, values);
      if (!result.success) {
        setServerError(result.error ?? "Could not update pledge.");
        return;
      }
      onSaved();
    });
  };

  const handleDelete = () => {
    setServerError(null);
    startTransition(async () => {
      const result = await softDeletePledgeAction(pledge.pledgeId);
      if (!result.success) {
        setServerError(result.error ?? "Could not delete pledge.");
        return;
      }
      onDeleted();
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-3 rounded-lg border bg-muted/15 p-3.5"
    >
      {serverError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="edit-pledge-amount" className="text-xs">
            {FIELD_META.pledge.pledgedAmountRupees.label} *
          </Label>
          <Input
            id="edit-pledge-amount"
            inputMode="decimal"
            disabled={isPending}
            className="bg-background"
            {...register("pledgedAmountRupees")}
          />
          {errors.pledgedAmountRupees ? (
            <p className="text-xs text-destructive">
              {errors.pledgedAmountRupees.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <Label htmlFor="edit-pledge-date" className="text-xs">
            {FIELD_META.pledge.pledgeDate.label} *
          </Label>
          <Input
            id="edit-pledge-date"
            type="date"
            disabled={isPending}
            className="bg-background"
            {...register("pledgeDate")}
          />
          {errors.pledgeDate ? (
            <p className="text-xs text-destructive">
              {errors.pledgeDate.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <Label htmlFor="edit-pledge-due" className="text-xs">
            {FIELD_META.pledge.dueDate.label}
          </Label>
          <Input
            id="edit-pledge-due"
            type="date"
            disabled={isPending}
            className="bg-background"
            {...register("dueDate")}
          />
          {errors.dueDate ? (
            <p className="text-xs text-destructive">{errors.dueDate.message}</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="edit-pledge-notes" className="text-xs">
          {FIELD_META.pledge.notes.label}
        </Label>
        <Textarea
          id="edit-pledge-notes"
          rows={2}
          disabled={isPending}
          className="bg-background"
          {...register("notes")}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {canDelete ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={isPending}
              >
                Confirm Delete
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
              disabled={isPending}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete pledge
            </Button>
          )
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Saving..." : "Save pledge"}
          </Button>
        </div>
      </div>
    </form>
  );
}
