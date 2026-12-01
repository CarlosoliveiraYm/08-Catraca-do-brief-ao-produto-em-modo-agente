// Gateway de pagamento SIMULADO (modo padrão; não existe gateway real neste MVP).
// Decide pelo final do cartão (tabela do brief). Os atrasos ficam no início das faixas do brief
// para que, somados ao polling do worker (≤ 0,5 s), o status mude dentro da janela prometida.

export type GatewayDecision = { approved: boolean; delayMs: number };

const FAST: [number, number] = [2_000, 4_000]; // brief: 2–5 s
const SLOW: [number, number] = [30_000, 38_000]; // brief: 30–40 s

const pick = ([min, max]: [number, number], random: () => number) => Math.round(min + (max - min) * random());

export function delayScale(): number {
  const raw = Number(process.env.GATEWAY_DELAY_SCALE ?? "1");
  return Number.isFinite(raw) && raw >= 0 ? raw : 1;
}

export function simulateGateway(
  cardNumber: string,
  random: () => number = Math.random,
  scale: number = delayScale(),
): GatewayDecision {
  const suffix = cardNumber.slice(-4);
  let approved = false;
  let range = FAST;
  if (suffix === "0001") approved = true;
  else if (suffix === "0003") [approved, range] = [true, SLOW];
  else if (suffix === "0004") range = SLOW;
  // "0002" e qualquer outro final: recusado, rápido.
  return { approved, delayMs: Math.round(pick(range, random) * scale) };
}

/** Só existe o modo simulado. Qualquer outro valor é erro de configuração (falha na subida). */
export function assertGatewayMode(): void {
  const mode = process.env.PAYMENT_GATEWAY ?? "simulated";
  if (mode !== "simulated") {
    throw new Error(`PAYMENT_GATEWAY='${mode}' não suportado: este MVP só tem o gateway simulado.`);
  }
}
