import { pathId } from "@/lib/validations/scope";
import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban } from "lucide-react";
import { PrintReceiptButton } from "@/components/receipts/print-receipt-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { APP_CONFIG, PAYMENT_MODE_LABELS } from "@/config/app";
import { formatDateIN } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { getPrintableReceipt } from "@/server/payments";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  await requireUser("read", true);
  const { paymentId } = await params;
  const receipt = await getPrintableReceipt(pathId(paymentId));

  if (!receipt) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link
            href={`/sites/${receipt.siteId}/categories/${receipt.categoryId}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Category
          </Link>
        </Button>

        <PrintReceiptButton />
      </div>

      <Card className="bg-background shadow-sm print:border-0 print:shadow-none">
        <CardContent className="p-8 space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {APP_CONFIG.organizationPlaceholder}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Donation Receipt
              </h1>
              <p className="text-xs text-muted-foreground">
                Placeholder layout — subject to trust letterhead and tax text
              </p>
            </div>

            <div className="sm:text-right space-y-1 text-sm">
              <p className="font-mono font-semibold">
                {receipt.receiptNumber
                  ? `Receipt #${receipt.receiptNumber}`
                  : `Entry #${receipt.paymentId}`}
              </p>
              <p className="text-xs text-muted-foreground">
                Date: {formatDateIN(receipt.paymentDate)}
              </p>
            </div>
          </div>

          {receipt.voidedAt ? (
            <Alert variant="destructive">
              <Ban className="h-4 w-4" />
              <AlertDescription>
                <strong>VOIDED</strong> —{" "}
                {receipt.voidReason || "This receipt was voided."}
              </AlertDescription>
            </Alert>
          ) : null}

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Received From
              </p>
              <p className="font-semibold text-foreground">
                {receipt.donorName}
              </p>
              {receipt.donorPhone ? (
                <p className="text-muted-foreground tabular-nums">
                  Phone: {receipt.donorPhone}
                </p>
              ) : null}
              {receipt.donorAddress || receipt.donorCity ? (
                <p className="text-muted-foreground">
                  {[receipt.donorAddress, receipt.donorCity]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Project & Category
              </p>
              <p className="font-medium text-foreground">{receipt.siteName}</p>
              <p className="text-muted-foreground">{receipt.categoryName}</p>
            </div>
          </div>

          <div className="rounded-lg border bg-muted/20 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Amount Received
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">
                {formatINR(receipt.amountPaise)}
              </p>
            </div>

            <div className="text-sm sm:text-right space-y-1">
              <p>
                <span className="text-muted-foreground">Mode: </span>
                <span className="font-medium">
                  {PAYMENT_MODE_LABELS[receipt.paymentMode]}
                </span>
              </p>
              {receipt.referenceNo ? (
                <p className="tabular-nums">
                  <span className="text-muted-foreground">Ref: </span>
                  <span className="font-medium">{receipt.referenceNo}</span>
                </p>
              ) : null}
            </div>
          </div>

          {receipt.notes ? (
            <div className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Notes: </span>
              {receipt.notes}
            </div>
          ) : null}

          <Separator />

          <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-end sm:justify-between text-xs text-muted-foreground">
            <div>
              <p>Recorded by: {receipt.receivedByName}</p>
              <p>
                Total pledge commitment:{" "}
                {formatINR(receipt.pledgedAmountPaise)}
              </p>
            </div>

            <div className="sm:text-right">
              <div className="mb-1 h-8 w-40 border-b border-dashed sm:ml-auto" />
              <p>Authorised Signatory</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
