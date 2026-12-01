/**
 * Lê o corpo de um formulário. Corpo ausente ou com Content-Type diferente de form (que faz
 * req.formData() lançar TypeError e virar HTTP 500) é tratado como formulário vazio: cada handler
 * então responde com o seu erro de validação normal.
 */
export async function readForm(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    return new FormData();
  }
}
