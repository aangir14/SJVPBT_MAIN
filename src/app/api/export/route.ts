import { asc, getTableColumns, gt } from "drizzle-orm";
import { db, donationCategories, donors, payments, pledges, sites } from "@/db";
import { writeAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { csvRow } from "@/lib/csv";

const tables = {
  sites,
  categories: donationCategories,
  donors,
  pledges,
  payments,
};

export async function GET() {
  const user = await requireUser("export");
  const columns = [
    ...new Set(
      Object.values(tables).flatMap((table) =>
        Object.keys(getTableColumns(table)),
      ),
    ),
  ];
  await writeAuditLog(db, {
    userId: user.id,
    entityId: 0,
    entityType: "export",
    action: "export",
    after: { format: "csv", tables: Object.keys(tables) },
  });

  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (text: string) => writer.write(encoder.encode(text));
  // Once bytes have been emitted this operation must never be replayed.
  void db
    .transaction(
      async (tx) => {
        await send("\uFEFF" + csvRow(["table", "paymentState", ...columns]));
        for (const [name, table] of Object.entries(tables)) {
          let last = 0;
          while (true) {
            const rows: Record<string, unknown>[] = await tx
              .select()
              .from(table)
              .where(gt(table.id, last))
              .orderBy(asc(table.id))
              .limit(200);
            if (!rows.length) break;
            await send(
              rows
                .map((row) =>
                  csvRow([
                    name,
                    name === "payments"
                      ? row.voidedAt
                        ? "VOIDED"
                        : row.deletedAt
                          ? "DELETED"
                          : "ACTIVE"
                      : "",
                    ...columns.map((key) => row[key]),
                  ]),
                )
                .join(""),
            );
            last = Number(rows[rows.length - 1].id);
          }
        }
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    )
    .then(() => writer.close())
    .catch(() => writer.abort(new Error("Export interrupted.")));
  return new Response(readable, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="donations.csv"',
    },
  });
}
