export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runtimeEnv } = await import("./lib/env");
    runtimeEnv();
    const { registerShutdown } = await import("./db");
    registerShutdown();
  }
}
