import { describe, expect, it } from "vitest";
import { failedAttempt, passwordError, sessionValid } from "../auth/policy";
import { allowed, type Permission } from "../permissions";
import { runtimeEnv } from "../env";
import { csvRow } from "../csv";
import { connectionError, retry } from "../../db/retry";

describe("session validity", () => {
  const row = {
    lastSeenAt: new Date(0),
    absoluteExpiresAt: new Date(120000),
    revokedAt: null,
    isActive: true,
  };
  it("expires at the idle boundary", () => {
    expect(sessionValid(row, 59999, 1)).toBe(true);
    expect(sessionValid(row, 60000, 1)).toBe(false);
  });
  it("never slides the absolute deadline", () => {
    const seen = { ...row, lastSeenAt: new Date(119000) };
    expect(sessionValid(seen, 119999, 1)).toBe(true);
    expect(sessionValid(seen, 120000, 1)).toBe(false);
  });
  it("rejects deactivated users and revoked sessions immediately", () => {
    expect(sessionValid({ ...row, isActive: false }, 1, 1)).toBe(false);
    expect(sessionValid({ ...row, revokedAt: new Date(0) }, 1, 1)).toBe(false);
  });
});

describe("role grants", () => {
  const shared: Permission[] = [
    "account",
    "read",
    "donors",
    "pledges",
    "payments",
  ];
  const restricted: Permission[] = [
    "void",
    "delete",
    "sites",
    "categories",
    "users",
    "audit",
    "export",
    "system",
  ];
  it.each([...shared, ...restricted])(
    "checks %s for all roles",
    (permission) => {
      expect(allowed("admin", permission)).toBe(true);
      expect(allowed("staff", permission)).toBe(shared.includes(permission));
      expect(allowed("guest", permission)).toBe(false);
    },
  );
  it("denies unknown operations", () => {
    expect(allowed("admin", "drop" as Permission)).toBe(false);
  });
});

describe("rolling lockout", () => {
  it("counts a fifth recent failure and locks for 15 minutes", () => {
    expect(failedAttempt([1, 2, 3], 4).lockedUntil).toBeNull();
    const locked = failedAttempt([1, 2, 3, 4], 5);
    expect(locked.lockedUntil?.getTime()).toBe(900005);
    expect(locked.failures).toEqual([]);
  });
  it("drops attempts exactly 15 minutes old", () => {
    expect(failedAttempt([0, 1, 2, 3], 900000)).toEqual({
      failures: [1, 2, 3, 900000],
      lockedUntil: null,
    });
  });
});

describe("password policy", () => {
  it.each([
    "123456789",
    "1234567890",
    "Password123",
    "FamilyAdmin",
    "a".repeat(257),
  ])("rejects unsafe values", (password) => {
    expect(passwordError("familyadmin", password)).toBeTruthy();
  });
  it("allows ten ordinary letters without composition requirements", () => {
    expect(passwordError("admin", "orchidriver")).toBeNull();
  });
});

describe("environment", () => {
  const DATABASE_URL =
    "postgresql://app_runtime:example@ep-demo-pooler.example.neon.tech/app";
  it("accepts the runtime role without owner credentials", () => {
    expect(runtimeEnv({ DATABASE_URL })).toMatchObject({
      SESSION_IDLE_MINUTES: 120,
      SESSION_ABSOLUTE_HOURS: 24,
    });
  });
  it.each([
    "",
    "wrong",
    DATABASE_URL.replace("-pooler", ""),
    DATABASE_URL.replace("app_runtime", "owner"),
  ])("fails closed on invalid DB configuration", (value) => {
    expect(() => runtimeEnv({ DATABASE_URL: value })).toThrow(
      /^Missing or invalid environment variables: DATABASE_URL$/,
    );
  });
  it.each(["0", "1.5", "-1", "abc"])("refuses invalid timeouts", (value) => {
    expect(() =>
      runtimeEnv({ DATABASE_URL, SESSION_IDLE_MINUTES: value }),
    ).toThrow("SESSION_IDLE_MINUTES");
    expect(() =>
      runtimeEnv({ DATABASE_URL, SESSION_ABSOLUTE_HOURS: value }),
    ).toThrow("SESSION_ABSOLUTE_HOURS");
  });
});

describe("CSV", () => {
  it.each(["=1", "+1", "-1", "@a", "\tdata", "\n=1", "   =cmd"])(
    "escapes formula cells",
    (value) => {
      expect(csvRow([value])).toBe(`"'${value}"\r\n`);
    },
  );
  it("quotes delimiters, newlines and embedded quotes", () => {
    expect(csvRow(['a,"b"\nc', null])).toBe('"a,""b""\nc",""\r\n');
  });
});

describe("retry safety", () => {
  it("detects wrapped connection errors only", () => {
    for (const code of ["ECONNRESET", "ETIMEDOUT", "57P01"]) {
      expect(
        connectionError(
          new Error("query", { cause: Object.assign(new Error(), { code }) }),
        ),
      ).toBe(true);
    }
    expect(
      connectionError(new Error("Connection terminated unexpectedly")),
    ).toBe(true);
    expect(connectionError(new Error("duplicate key"))).toBe(false);
  });
  it("does not replay after commit may have begun", async () => {
    let calls = 0;
    await expect(
      retry(
        async () => {
          calls++;
          throw new Error("Connection terminated");
        },
        () => false,
      ),
    ).rejects.toThrow();
    expect(calls).toBe(1);
  });
  it("limits transient failures to two retries", async () => {
    let calls = 0;
    await expect(
      retry(async () => {
        calls++;
        throw new Error("Connection terminated");
      }),
    ).rejects.toThrow();
    expect(calls).toBe(3);
  });
});
