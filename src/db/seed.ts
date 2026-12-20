import { randomBytes } from "node:crypto";
import { loginSchema } from "../lib/validations/auth";
import { passwordError } from "../lib/auth/policy";
import { ownerUrl } from "../../scripts/owner";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { count, eq } from "drizzle-orm";
import type { PaymentMode } from "../config/app";
import { hashPassword } from "../lib/auth/password";
import { rupeesToPaise } from "../lib/money";
import {
  donationCategories,
  donors,
  payments,
  pledgeLogs,
  pledges,
  sites,
  users,
} from "./schema";

const STAFF_DEMO_USERNAME = "staff";

const DONOR_FIRST_NAMES = [
  "Aarav",
  "Meena",
  "Kiran",
  "Devika",
  "Ramesh",
  "Nita",
  "Sanjay",
  "Priya",
  "Harish",
  "Kavita",
  "Nilesh",
  "Bhavna",
  "Manoj",
  "Sonal",
  "Prakash",
  "Rekha",
  "Vijay",
  "Anjali",
  "Deepak",
  "Pooja",
  "Mahesh",
  "Seema",
  "Ashok",
  "Ritu",
  "Rajesh",
  "Heena",
  "Suresh",
  "Pinal",
  "Ketan",
  "Neha",
  "Jignesh",
  "Minal",
  "Hitesh",
  "Shruti",
  "Pankaj",
  "Alpa",
  "Chirag",
  "Divya",
  "Paresh",
  "Komal",
];

const DONOR_LAST_NAMES = [
  "Shah",
  "Patel",
  "Mehta",
  "Desai",
  "Jain",
  "Parekh",
  "Kothari",
  "Sanghvi",
  "Doshi",
  "Gandhi",
];

const CITIES = [
  "Ahmedabad",
  "Surat",
  "Vadodara",
  "Rajkot",
  "Mumbai",
  "Pune",
  "Bhavnagar",
  "Jamnagar",
];

const PAYMENT_MODES: PaymentMode[] = [
  "cash",
  "cheque",
  "upi",
  "bank_transfer",
  "other",
];

async function main() {
  if (process.env.NODE_ENV === "production")
    throw new Error("Seed disabled in production.");
  const url = ownerUrl();
  if (url.hostname !== process.env.SEED_ALLOWED_HOST)
    throw new Error("Seed host is not on the SEED_ALLOWED_HOST allow-list.");
  const adminUsernameRaw = process.env.SEED_ADMIN_USERNAME?.trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!adminUsernameRaw || !adminPassword) {
    throw new Error(
      "SEED_ADMIN_USERNAME and SEED_ADMIN_PASSWORD must be set in .env.local before running db:seed.",
    );
  }

  const adminUsername = adminUsernameRaw.toLowerCase();
  if (
    !loginSchema.safeParse({ username: adminUsername, password: adminPassword })
      .success ||
    adminUsername === STAFF_DEMO_USERNAME
  )
    throw new Error("Invalid seed credentials.");
  const problem = passwordError(adminUsername, adminPassword);
  if (problem) throw new Error(problem);
  const db = drizzle({
    client: new Pool({ connectionString: url.toString(), max: 1 }),
  });

  console.log("Seeding users...");

  // 1. Ensure Admin user exists
  const [existingAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, adminUsername))
    .limit(1);

  let adminUserId: number;
  if (existingAdmin) {
    adminUserId = existingAdmin.id;
    console.log(`Admin user "${adminUsername}" already exists.`);
  } else {
    const adminPasswordHash = await hashPassword(adminPassword);
    const [insertedAdmin] = await db
      .insert(users)
      .values({
        username: adminUsername,
        passwordHash: adminPasswordHash,
        displayName: "Trust Administrator",
        role: "admin",
        isActive: true,
      })
      .returning({ id: users.id });
    adminUserId = insertedAdmin.id;
    console.log(`Created admin user "${adminUsername}".`);
  }

  // 2. Ensure Staff user exists
  const [existingStaff] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, STAFF_DEMO_USERNAME))
    .limit(1);

  let staffUserId: number;
  if (existingStaff) {
    staffUserId = existingStaff.id;
    console.log(`Staff user "${STAFF_DEMO_USERNAME}" already exists.`);
  } else {
    const staffPasswordHash = await hashPassword(
      randomBytes(32).toString("base64url"),
    );
    const [insertedStaff] = await db
      .insert(users)
      .values({
        username: STAFF_DEMO_USERNAME,
        passwordHash: staffPasswordHash,
        displayName: "Office Staff",
        role: "staff",
        isActive: true,
      })
      .returning({ id: users.id });
    staffUserId = insertedStaff.id;
    console.log("Created staff user:");
    console.log(`  Username: ${STAFF_DEMO_USERNAME}`);
    console.log("Reset the staff password from the admin page before use.");
  }

  // 3. Check if sample domain data already exists
  const [{ siteCount }] = await db.select({ siteCount: count() }).from(sites);
  if (siteCount > 0) {
    // Ensure pledge_logs exist for any existing seeded pledges
    const [{ logCount }] = await db
      .select({ logCount: count() })
      .from(pledgeLogs);
    if (logCount === 0) {
      const existingPledges = await db.select().from(pledges);
      if (existingPledges.length > 0) {
        const backfillLogs: Array<typeof pledgeLogs.$inferInsert> = [];
        existingPledges.forEach((p, idx) => {
          backfillLogs.push({
            pledgeId: p.id,
            changeType: "initial",
            previousAmountPaise: 0,
            newAmountPaise: p.pledgedAmountPaise,
            deltaPaise: p.pledgedAmountPaise,
            effectiveDate: p.pledgeDate,
            reason: "Initial pledge commitment",
            changedByUserId: idx % 2 === 0 ? staffUserId : adminUserId,
          });
        });
        await db.insert(pledgeLogs).values(backfillLogs);
        console.log(`Backfilled ${backfillLogs.length} initial pledge_logs.`);
      }
    }

    console.log(
      `Database already contains ${siteCount} site(s). Skipping sample data seed.`,
    );
    await db.$client.end();
    return;
  }

  console.log(
    "Seeding sample sites, categories, donors, pledges, and payments...",
  );

  await db.transaction(async (tx) => {
    // Sites
    const insertedSites = await tx
      .insert(sites)
      .values([
        {
          name: "Main Derasar Complex (Placeholder)",
          shortDescription:
            "Primary temple hall renovation and stone carving works.",
          address: "14 Temple Trust Road, Navrangpura",
          city: "Ahmedabad",
          status: "active",
          startDate: "2025-04-01",
          notes: "Placeholder site for client demo walkthrough.",
        },
        {
          name: "Upashray Wing (Placeholder)",
          shortDescription: "Community hall, dining area, and guest rooms.",
          address: "88 Trust Marg, Athwa Lines",
          city: "Surat",
          status: "on_hold",
          startDate: "2026-01-15",
          notes:
            "Planning phase; second site to demonstrate multi-site layout.",
        },
      ])
      .returning();

    const [site1, site2] = insertedSites;

    // Categories (5 for site 1, 1 for site 2)
    const insertedCategories = await tx
      .insert(donationCategories)
      .values([
        {
          siteId: site1.id,
          name: "Category A",
          description: "Placeholder fundraising category A (major structure).",
          targetAmountPaise: rupeesToPaise(5_000_000),
          status: "active",
          displayOrder: 1,
          notes: "Primary collection bucket.",
        },
        {
          siteId: site1.id,
          name: "Category B",
          description: "Placeholder fundraising category B (interior works).",
          targetAmountPaise: rupeesToPaise(3_500_000),
          status: "active",
          displayOrder: 2,
        },
        {
          siteId: site1.id,
          name: "Category C",
          description: "Placeholder fundraising category C (ceremonial items).",
          targetAmountPaise: rupeesToPaise(2_500_000),
          status: "active",
          displayOrder: 3,
        },
        {
          siteId: site1.id,
          name: "Category D",
          description:
            "Placeholder fundraising category D (utility & lighting).",
          targetAmountPaise: rupeesToPaise(1_500_000),
          status: "completed",
          displayOrder: 4,
        },
        {
          siteId: site1.id,
          name: "Category E",
          description: "Placeholder fundraising category E (general reserve).",
          targetAmountPaise: rupeesToPaise(1_000_000),
          status: "active",
          displayOrder: 5,
        },
        {
          siteId: site2.id,
          name: "Category F",
          description: "Placeholder fundraising category for second site.",
          targetAmountPaise: rupeesToPaise(2_000_000),
          status: "on_hold",
          displayOrder: 1,
        },
      ])
      .returning();

    const site1Categories = insertedCategories.slice(0, 5);
    const site2Category = insertedCategories[5];

    // 40 fake donors
    const donorRows = DONOR_FIRST_NAMES.map((firstName, idx) => {
      const lastName = DONOR_LAST_NAMES[idx % DONOR_LAST_NAMES.length];
      const city = CITIES[idx % CITIES.length];
      const phoneSuffix = String(10000 + idx * 137).slice(-5);
      return {
        fullName: `${firstName} ${lastName}`,
        phone: `98000${phoneSuffix}`,
        altPhone: idx % 4 === 0 ? `98111${phoneSuffix}` : null,
        email:
          idx % 3 === 0
            ? `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`
            : null,
        address: `${10 + idx} Shanti Nagar, Sector ${(idx % 5) + 1}`,
        city,
        notes:
          idx % 5 === 0 ? "Prefers SMS/WhatsApp receipt confirmation." : null,
      };
    });

    const insertedDonors = await tx
      .insert(donors)
      .values(donorRows)
      .returning();

    // Build pledges with mixed states: completed, partial, pending, overdue
    // First 35 donors across Site 1 categories (7 per category),
    // last 5 donors on Site 2, plus 5 multi-category pledges from early donors.
    type PledgePlan = {
      categoryId: number;
      donorId: number;
      pledgedRupees: number;
      pledgeDate: string;
      dueDate: string | null;
      scenario:
        | "completed"
        | "partial"
        | "pending"
        | "overdue_zero"
        | "overdue_partial";
      installmentCount: number;
    };

    const pledgePlans: PledgePlan[] = [];
    const baseAmounts = [
      51_000, 101_000, 151_000, 251_000, 501_000, 75_000, 125_000,
    ];

    for (let i = 0; i < 35; i++) {
      const cat = site1Categories[i % site1Categories.length];
      const donor = insertedDonors[i];
      const pledgedRupees = baseAmounts[i % baseAmounts.length];
      const month = String((i % 9) + 1).padStart(2, "0");
      const day = String((i % 25) + 1).padStart(2, "0");
      const pledgeDate = `2026-${month}-${day}`;

      let scenario: PledgePlan["scenario"];
      let dueDate: string | null = null;
      let installmentCount = 0;

      // Category D (index 3) is completed, so give mostly completed pledges there
      if (cat.name === "Category D" || i % 4 === 0) {
        scenario = "completed";
        dueDate = "2026-11-30";
        installmentCount = (i % 4) + 1; // 1 to 4 installments
      } else if (i % 4 === 1) {
        scenario = "partial";
        dueDate = "2027-03-31";
        installmentCount = (i % 3) + 1; // 1 to 3 installments
      } else if (i % 4 === 2) {
        scenario = "pending";
        dueDate = i % 8 === 2 ? "2027-06-30" : null;
        installmentCount = 0;
      } else {
        // overdue
        scenario = i % 2 === 1 ? "overdue_partial" : "overdue_zero";
        dueDate = "2026-09-30";
        installmentCount = scenario === "overdue_partial" ? (i % 2) + 1 : 0;
      }

      pledgePlans.push({
        categoryId: cat.id,
        donorId: donor.id,
        pledgedRupees,
        pledgeDate,
        dueDate,
        scenario,
        installmentCount,
      });
    }

    // 5 donors on Site 2's Category F
    for (let i = 35; i < 40; i++) {
      pledgePlans.push({
        categoryId: site2Category.id,
        donorId: insertedDonors[i].id,
        pledgedRupees: baseAmounts[i % baseAmounts.length],
        pledgeDate: "2026-05-10",
        dueDate: i % 2 === 0 ? "2027-04-30" : null,
        scenario: i % 2 === 0 ? "partial" : "pending",
        installmentCount: i % 2 === 0 ? 1 : 0,
      });
    }

    // 5 additional pledges from existing donors into a different Site 1 category
    for (let i = 0; i < 5; i++) {
      const altCat = site1Categories[(i + 1) % site1Categories.length];
      pledgePlans.push({
        categoryId: altCat.id,
        donorId: insertedDonors[i].id,
        pledgedRupees: 101_000,
        pledgeDate: "2026-07-15",
        dueDate: "2027-02-28",
        scenario: i % 2 === 0 ? "completed" : "partial",
        installmentCount: i % 2 === 0 ? 2 : 1,
      });
    }

    const insertedPledges = await tx
      .insert(pledges)
      .values(
        pledgePlans.map((plan) => ({
          categoryId: plan.categoryId,
          donorId: plan.donorId,
          pledgedAmountPaise: rupeesToPaise(plan.pledgedRupees),
          pledgeDate: plan.pledgeDate,
          dueDate: plan.dueDate,
          notes:
            plan.scenario === "overdue_zero" ||
            plan.scenario === "overdue_partial"
              ? "Follow-up call scheduled."
              : null,
        })),
      )
      .returning();

    // Generate 1-4 installments for pledges with installmentCount > 0
    const paymentRows: Array<typeof payments.$inferInsert> = [];
    let receiptSeq = 1001;

    insertedPledges.forEach((pledge, idx) => {
      const plan = pledgePlans[idx];
      if (plan.installmentCount === 0) return;

      const totalPledgedPaise = pledge.pledgedAmountPaise;
      const targetPaidPaise =
        plan.scenario === "completed"
          ? totalPledgedPaise
          : Math.floor(
              (totalPledgedPaise * (plan.scenario === "partial" ? 55 : 35)) /
                100,
            );

      const parts = plan.installmentCount;
      const baseSlice = Math.floor(targetPaidPaise / parts);
      let allocated = 0;

      for (let k = 0; k < parts; k++) {
        const isLast = k === parts - 1;
        const amountPaise = isLast ? targetPaidPaise - allocated : baseSlice;
        allocated += amountPaise;

        if (amountPaise <= 0) continue;

        const mode = PAYMENT_MODES[(idx + k) % PAYMENT_MODES.length];
        const payMonth = String(Math.min(12, 4 + ((idx + k) % 8))).padStart(
          2,
          "0",
        );
        const payDay = String(
          Math.min(28, 5 + ((idx * 3 + k * 5) % 22)),
        ).padStart(2, "0");

        let referenceNo: string | null = null;
        if (mode === "cheque") {
          referenceNo = `CHQ-${440100 + receiptSeq}`;
        } else if (mode === "upi") {
          referenceNo = `UPI-${99001000 + receiptSeq}`;
        } else if (mode === "bank_transfer") {
          referenceNo = `UTR-${77005000 + receiptSeq}`;
        }

        paymentRows.push({
          pledgeId: pledge.id,
          amountPaise,
          paymentDate: `2026-${payMonth}-${payDay}`,
          paymentMode: mode,
          receiptNumber: `RB-${receiptSeq}`,
          referenceNo,
          receivedByUserId: (idx + k) % 2 === 0 ? staffUserId : adminUserId,
          notes: k === 0 ? "Initial installment received." : null,
        });

        receiptSeq += 1;
      }
    });

    if (paymentRows.length > 0) {
      await tx.insert(payments).values(paymentRows);
    }

    // Create initial pledge_logs for every pledge
    const logRows: Array<typeof pledgeLogs.$inferInsert> = insertedPledges.map(
      (p, idx) => ({
        pledgeId: p.id,
        changeType: "initial",
        previousAmountPaise: 0,
        newAmountPaise: p.pledgedAmountPaise,
        deltaPaise: p.pledgedAmountPaise,
        effectiveDate: p.pledgeDate,
        reason: "Initial pledge commitment",
        changedByUserId: idx % 2 === 0 ? staffUserId : adminUserId,
      }),
    );
    await tx.insert(pledgeLogs).values(logRows);

    console.log(
      `Seeded ${insertedSites.length} sites, ${insertedCategories.length} categories, ${insertedDonors.length} donors, ${insertedPledges.length} pledges, ${logRows.length} pledge logs, and ${paymentRows.length} payments.`,
    );
  });

  await db.$client.end();
}

main().catch((err) => {
  console.error(
    "Seed failed:",
    err instanceof Error && !err.cause ? err.message : "Database error",
  );
  process.exit(1);
});
