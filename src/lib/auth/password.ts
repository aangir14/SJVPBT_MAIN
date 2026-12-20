import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * Hashes a plain-text password with Argon2id.
 * Never store or log the plain-text password.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

/**
 * Verifies a plain-text password against a stored Argon2 hash.
 */
export async function verifyPassword(
  passwordHash: string,
  plainPassword: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}
