import { getPool } from "@/lib/db";
import { stopGatewayWorker } from "@/lib/gateway/worker";
import { closeTestPool } from "./db";

/** Encerra worker/pg-boss e pools para o Vitest terminar limpo. */
export async function teardownAll(): Promise<void> {
  await stopGatewayWorker();
  await closeTestPool();
  await getPool().end();
}

export async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, timeoutMs = 8000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (ok(v)) return v;
    if (Date.now() - start > timeoutMs) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
}
