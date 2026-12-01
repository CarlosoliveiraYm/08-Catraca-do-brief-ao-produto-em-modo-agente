// Hook de inicialização do servidor Next: inicia o worker do gateway simulado no runtime Node.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.GATEWAY_WORKER === "off") return;
  const { startGatewayWorker } = await import("./lib/gateway/worker");
  await startGatewayWorker();
}
