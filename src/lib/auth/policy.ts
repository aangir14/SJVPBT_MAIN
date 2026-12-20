// First 1,000 entries from SecLists/Passwords/Common-Credentials/10k-most-common.txt (MIT).
import common from "./common.json";

const blocked = new Set(
  [
    ...common,
    "1234567890",
    "0123456789",
    "12345678910",
    "12345678901",
    "123456789012",
    "qwertyuiop",
    "password123",
    "password1234",
    "qwerty12345",
  ].map((s) => s.toLowerCase()),
);

export function passwordError(username: string, password: string) {
  if (Array.from(password).length < 10 || password.length > 256)
    return "Use 10 to 256 characters.";
  const value = password.toLowerCase();
  if (value === username.toLowerCase())
    return "Choose a password different from your username.";
  if (blocked.has(value)) return "Choose a less common password.";
  return null;
}

export function failedAttempt(failures: number[], now: number) {
  const windowMs = 15 * 60_000;
  const recent = [...failures.filter((t) => t > now - windowMs), now];
  return recent.length >= 5
    ? { failures: [], lockedUntil: new Date(now + windowMs) }
    : { failures: recent, lockedUntil: null };
}

export function sessionValid(
  row: {
    isActive: boolean;
    revokedAt: Date | null;
    absoluteExpiresAt: Date;
    lastSeenAt: Date;
  },
  now: number,
  idleMinutes: number,
) {
  return (
    row.isActive &&
    !row.revokedAt &&
    row.absoluteExpiresAt.getTime() > now &&
    row.lastSeenAt.getTime() + idleMinutes * 60_000 > now
  );
}
