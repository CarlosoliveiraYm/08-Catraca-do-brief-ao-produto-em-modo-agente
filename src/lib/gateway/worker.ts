// Worker da resposta do gateway. Roda dentro do processo do Next (src/instrumentation.ts).
import { applyGatewayResult, GATEWAY_QUEUE, getBoss, stopBoss, type GatewayJob } from "./queue";
import { assertGatewayMode } from "./simulator";

const g = globalThis as unknown as { __catracaWorker?: Promise<string> };

export function startGatewayWorker(): Promise<string> {
  g.__catracaWorker ??= (async () => {
    assertGatewayMode();
    const boss = await getBoss();
    const id = await boss.work<GatewayJob>(
      GATEWAY_QUEUE,
      { pollingIntervalSeconds: 0.5, batchSize: 10 },
      async (jobs) => {
        for (const job of jobs) await applyGatewayResult(job.data.ticketId, job.data.approved);
      },
    );
    console.log("[gateway] worker iniciado (modo simulado)");
    return id;
  })();
  return g.__catracaWorker;
}

export async function stopGatewayWorker(): Promise<void> {
  g.__catracaWorker = undefined;
  await stopBoss();
}
