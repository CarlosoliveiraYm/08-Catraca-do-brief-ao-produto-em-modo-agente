# Plano — F2 Eventos do organizador

Branch: `feat/F2-eventos`. Cada etapa termina com `./scripts/gates.sh` verde.

1. **Formatação** (`src/lib/format.ts`): data em `-03:00`, valor para `datetime-local` e `formatBRL` com espaço comum. Testes unitários.
2. **Validação** (`src/lib/events/validation.ts`): `parseEventForm`, preço e data. Testes unitários para cada código de erro e para data no passado.
3. **Vagas** (`src/lib/events/seats.ts`): `lockEvent`, `occupiedSeats` e `availableSeats`. Teste unitário de `availableSeats` (inclusive cancelado) e teste de integração de `occupiedSeats` com ingressos de fixture em todos os status.
4. **Serviço** (`src/lib/events/service.ts`): criar, editar (transação, lock e R03), publicar e listar por organizador, além de `findOwnedEvent`. Testes de integração:
   - nasce rascunho e publicar o publica;
   - aumentar e reduzir a lotação, rejeitando abaixo das ocupadas;
   - preço novo não altera ingressos antigos;
   - data no passado é rejeitada na edição;
   - cancelado é rejeitado;
   - posse.
5. **Catálogo** (`src/lib/events/catalog.ts`): `listEventsOnSale` e `getEventOnSale`. Teste: rascunho e cancelado ficam fora, e `availableSeats` vem certo.
6. **Guards:** `authorizeOrganizerRequest` (handlers) e `getOwnedEventOr404` (páginas).
7. **Handlers:** `POST /api/organizer/events`, `/{id}` e `/{id}/publish`.
8. **Páginas:** lista, novo e gestão, com as seções reservadas como componentes.
9. **Testes de fixture** (`tests/helpers/fixtures.ts`): `insertTicket(eventId, status)`, para uso nesta e nas próximas features.
10. **Verificação local** com `curl` (itens do contrato), depois `state.json` → `in_evaluation`, push e avaliação independente.
