# Spec — F5 Check-in

- **PRD:** `docs/prd.md` → F5 (AC-F5-01 … AC-F5-08), XC-F2-F5-01 e XC-F3-F5-01
- **Wave:** W4 (**paralela** com a F4). Branch `feat/F5-check-in`, worktree `.worktrees/F5`.
- **Consome:** `F2.ownership` (`findOwnedEvent`, `getOwnedEventOr404`), `F2.page` (a seção `#checkin`), `F2.seats` (`lockEvent`), `F3.tickets`
- **Provê:** `checkIn(eventId, code)` e o formulário de check-in na página de gestão. O campo `tickets.checked_in_at` passa a ser preenchido, e a F7 e a API (`checkedIn`) o leem.

## 1. Escopo
O organizador informa o código de um ingresso na página de gestão do **próprio** evento e recebe
uma das cinco mensagens da R10. A F5 não toca em `src/app/api/partner/**` nem em arquivos da F4.

## 2. Decisões técnicas

### 2.1 Serviço (`src/lib/checkin/service.ts`)
```ts
type CheckinResult = 'invalid' | 'cancelled' | 'not_confirmed' | 'already_used' | 'ok';
checkIn(eventId: string, rawCode: string): Promise<CheckinResult>
```
O código é normalizado com `trim()` e `toUpperCase()`. A função roda em `withTransaction` e
**trava o evento** com `lockEvent`, como manda INV-1. Assim, um check-in nunca se intercala com o
cancelamento (F6) ou com mudanças no mesmo evento. A **primeira condição verdadeira** vence (R10):

| # | Condição | Resultado | Mensagem |
|---|---|---|---|
| 1 | nenhum ingresso com esse código **neste evento** (inexistente ou de outro evento) | `invalid` | **Ingresso inválido para este evento** |
| 2 | evento `cancelled` | `cancelled` | **Evento cancelado** |
| 3 | ingresso com `status ≠ 'confirmed'` | `not_confirmed` | **Ingresso não confirmado** |
| 4 | `checked_in_at` preenchido | `already_used` | **Ingresso já utilizado** |
| 5 | nenhuma das anteriores | `ok`, com `UPDATE … SET checked_in_at = now() WHERE id = $1 AND checked_in_at IS NULL` | **Entrada liberada** |

- A busca do passo 1 usa `WHERE code = $1 AND event_id = $2 FOR UPDATE`, que trava também a linha do ingresso. Dois check-ins simultâneos do mesmo código resultam em exatamente um `ok` e um `already_used`.
- O campo de check-in **continua disponível** em evento cancelado e a lista acima vale. Por isso, um código de outro evento numa página de evento cancelado dá *inválido*, e um código deste evento dá *Evento cancelado*. O brief permite as duas formas, e esta é a mais simples de verificar.

### 2.2 Rota e tela
| Rota | Comportamento |
|---|---|
| `POST /api/organizer/events/{id}/checkin` (campo `code`) | `authorizeOrganizerRequest`: visitante recebe 303 para `/login`, participante recebe 404. `findOwnedEvent`: evento de outro organizador recebe `404` (R13). Depois chama `checkIn` e responde `303 → /organizer/events/{id}?checkin=<resultado>&code=<código normalizado>` |
| Seção `#checkin` em `/organizer/events/{id}` | Um formulário com o campo `code` e o botão **Registrar entrada**. Se a URL trouxer `checkin`, mostra `<p role="status" id="checkin-result">` com a mensagem exata e o código consultado. |

- `src/app/organizer/events/[id]/sections/checkin.tsx` passa a receber `{ event, result, code }`.
- Em `src/app/organizer/events/[id]/page.tsx`, a única mudança é repassar `searchParams.checkin` e `searchParams.code` para a seção. Nenhuma outra parte da página é alterada.
- As mensagens ficam em `src/lib/checkin/messages.ts` (`CHECKIN_MESSAGES`).

### 2.4 O resultado exibido vem do servidor (AC-F5-08; correção pós-entrega)
**Problema.** Na primeira versão, o handler redirecionava para `?checkin=<resultado>&code=<código>`,
e a página **mostrava a mensagem a partir da URL**. Um endereço forjado (`?checkin=ok&code=QUALQUER`)
exibia **Entrada liberada** sem check-in algum. O estado real não mudava, mas a tela da portaria
podia ser enganada. O Fluxo do avaliador final apontou isso (`docs/fluxo-avaliador/`).

**Correção:**
- **Registro da tentativa.** Cada tentativa é gravada na tabela `checkin_attempts` (migration `002_checkin_attempts.sql`), com:
  - `id` UUID (`gen_random_uuid()`);
  - `event_id`, `organizer_id`;
  - `code` normalizado, `result` e `created_at`.
- **Redirect.** Aponta para `…/{id}?checkin=<resultado>&attempt=<uuid>`. O `checkin` fica só como informação para scripts.
- **Exibição.** A seção `#checkin` **ignora** `checkin` e `code` da URL. Ela busca a tentativa por `attempt` **e** por `event_id` **e** por `organizer_id` do usuário logado. A mensagem só aparece se a tentativa existir, e vem do `result` gravado, com o código e o horário (`registrado às HH:MM:SS`).
- **Casos sem mensagem:** UUID inválido, tentativa inexistente, de outro evento ou de outro organizador.
- **Módulo:** `src/lib/checkin/attempts.ts`, com `recordCheckinAttempt` e `findCheckinAttempt`.

### 2.3 O que a F5 **não** faz
- Não altera `status` de ingresso: check-in não é status.
- Não cancela eventos, porque isso é da F6. Nos testes e no contrato, o evento cancelado é simulado com `UPDATE events SET status='cancelled'`, e os ingressos são ajustados como a F6 faria.

## 3. Testes (gates), com nomes contendo o ID do critério
- `AC-F5-01` a `AC-F5-05`: cada mensagem, com fixtures de todos os status.
- `AC-F5-06`: a precedência (código de outro evento em evento cancelado dá `invalid`; pendente em evento cancelado dá `cancelled`; recusado, cancelado e estornado dão `not_confirmed`; `already_used` só para confirmado com check-in), a normalização do código (minúsculas e espaços) e a concorrência (dois check-ins simultâneos dão exatamente um `ok`).
- `AC-F5-07`: o handler de check-in, chamado por outro organizador, devolve 404 e não marca `checked_in_at`.
- `AC-F5-08`: o handler grava a tentativa e redireciona com `attempt`; `findCheckinAttempt` só devolve a tentativa para o mesmo evento e organizador; UUID inválido, inexistente ou de outro organizador devolve `null`.

### 2.5 Endurecimento da página de gestão contra mensagens forjadas (AC-F5-08)
Ciclo de correções guiado pelas avaliações independentes (relatórios em `reports/`):

| Reprovação | Causa | Correção |
|---|---|---|
| `…1621-c06385c` | O Next.js ecoa os parâmetros da URL no payload RSC (`<script>`) | `src/middleware.ts` + `canonicalManageQuery`: só passam `ok`, `error` e `checkin` de uma lista fechada e `attempt` como UUID |
| `…1633-c3768f1` | O middleware só tratava GET; POST na página renderizava e ecoava a query | Página de gestão só aceita GET e HEAD; os outros métodos recebem 405 |
| `…1642-43869b9` | (a) O redirect canônico dava 307 onde o contrato pede 200; (b) `?error=event_cancelled` em evento ativo exibia "Evento cancelado não pode ser…" | (a) *rewrite* em vez de redirect: 200 no mesmo endereço, renderizando só a query limpa; (b) a página só exibe `event_cancelled` se o evento estiver de fato cancelado |

**Limite conhecido.** O Next guarda a URL original, **codificada**, num campo interno do payload (a URL canônica do roteador). Os espaços viram `+` e os acentos viram `%XX`. Como as cinco mensagens da R10 têm espaço, a frase exata nunca aparece por esse caminho. As páginas 404 do Next (fora da página de gestão) também ecoam a query, e ficam fora do escopo da R10.
