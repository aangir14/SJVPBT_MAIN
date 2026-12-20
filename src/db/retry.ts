import { setTimeout as delay } from "node:timers/promises";

export function connectionError(error: unknown): boolean {
  for (let depth = 0; depth < 6 && error instanceof Error; depth++) {
    const code = "code" in error ? String(error.code) : "";
    if (
      /^(ECONNRESET|ETIMEDOUT|ECONNREFUSED|57P0[123]|08...|EPIPE)$/.test(
        code,
      ) ||
      /connection terminated|timeout exceeded when trying to connect/i.test(
        error.message,
      )
    )
      return true;
    error = error.cause;
  }
  return false;
}

export async function retry<T>(operation: () => Promise<T>, safe = () => true) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= 2 || !safe() || !connectionError(error)) throw error;
      await delay(500 * (attempt + 1));
    }
  }
}
