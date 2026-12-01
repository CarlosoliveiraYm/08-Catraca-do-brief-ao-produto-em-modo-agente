// Fila da resposta assíncrona do gateway (pg-boss no mesmo Postgres).
import type { PoolClient } from "pg";
import PgBoss from "pg-boss";
import { getPool } from "@/lib/db";
import type { GatewayDecision } from "./simulator";

export const GATEWAY_QUEUE = "gateway-response";
export type GatewayJob = { ticketId: string; approved: boolean };

const g = globalThis as unknown as { __catracaBoss?: Promise<PgBoss> };

/** Singleton do pg-boss: inicia (cria o schema pgboss na 1ª vez) e garante a fila. */
export function getBoss(): Promise<PgBoss> {
  g.__catracaBoss ??= (async () => {
    const boss = new PgBoss({ connectionString: process.env.DATABASE_URL, max: 5 });
    boss.on("error", (err) => console.error("[pg-boss]", err.message));
    await boss.start();
    await boss.createQueue(GATEWAY_QUEUE); // idempotente
    return boss;
  })().catch((err) => {
    g.__catracaBoss = undefined;
    throw err;
  });
  return g.__catracaBoss;
}

/**
 * Enfileira a resposta do gateway DENTRO da transação da compra: se a compra fizer rollback,
 * o job não existe; se fizer commit, o job existe. Nunca sobra ingresso pending sem resposta.
 */
export async function enqueueGatewayResponse(tx: PoolClient, ticketId: string, decision: GatewayDecision) {
  const boss = await getBoss();
  const job: GatewayJob = { ticketId, approved: decision.approved };
  const jobId = await boss.send(GATEWAY_QUEUE, job, {
    startAfter: new Date(Date.now() + decision.delayMs),
    retryLimit: 5,
    retryDelay: 1,
    db: { executeSql: (text: string, values: unknown[]) => tx.query(text, values) },
  });
  // send() devolve null se o job não foi inserido (ex.: fila inexistente): aborta a compra inteira.
  if (!jobId) throw new Error(`falha ao enfileirar a resposta do gateway do ingresso ${ticketId}`);
}

/**
 * Aplica a resposta do gateway SÓ se o ingresso ainda estiver pending (INV-2 / R08 / R11).
 * Idempotente: retentativas e respostas tardias (ingresso já cancelado/estornado) não mudam nada.
 * Retorna true se mudou o status.
 */
export async function applyGatewayResult(ticketId: string, approved: boolean): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `UPDATE tickets
        SET status = CASE WHEN $2::boolean THEN 'confirmed' ELSE 'declined' END,
            resolved_at = now(), updated_at = now()
      WHERE id = $1 AND status = 'pending'`,
    [ticketId, approved],
  );
  return (rowCount ?? 0) > 0;
}

/** Encerra o pg-boss (usado em testes e no desligamento). */
export async function stopBoss(): Promise<void> {
  const pending = g.__catracaBoss;
  g.__catracaBoss = undefined;
  if (pending) await (await pending).stop({ graceful: false, wait: true });
}
