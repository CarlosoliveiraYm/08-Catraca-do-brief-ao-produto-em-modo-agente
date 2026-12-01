// Hook de inicialização do servidor Next: inicia o worker do gateway simulado no runtime Node.
// O import fica DENTRO do `if` com NEXT_RUNTIME (padrão recomendado pelo Next): no pacote edge
// (usado pelo middleware) a condição vira constante falsa e o worker (pg/pg-boss) não é empacotado.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.GATEWAY_WORKER !== "off") {
    const { startGatewayWorker } = await import("./lib/gateway/worker");
    await startGatewayWorker();
  }
}
