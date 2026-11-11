# ADR-0008 — Motor de despacho: follow-up por corrida + aceite atômico

- **Status**: Aceito · **Decidido**: 2026-09 (Central de Despacho Gate Enterprise / Gate Final) · **Registrado**: 2026-09-25

## Contexto

Achados reais no gate de despacho: a configuração da Central (raio inicial/máximo,
ondas, tempo de aceite, métodos por categoria) **não era aplicada pelo motor real**;
havia uma única tentativa com o raio máximo; e dois motoristas podiam disputar a
mesma corrida.

## Decisão

1. **Follow-up por corrida**: cada corrida despachada agenda o próprio job
   (`dispatch-followup`, com `delay`) que se reagenda até aceite, cancelamento ou
   expiração — expandindo o raio progressivamente e convocando a próxima onda.
   Não há um "tick" global varrendo todas as corridas abertas.
2. **Aceite como compare-and-set no banco**:
   `UPDATE corridas SET status='MOTORISTA_ACEITO', motorista_id=$m … WHERE id=$c
   AND status = 'BUSCANDO_MOTORISTA'` — quem recebe `affected = 1` venceu; os
   demais recebem erro. Sem lock distribuído. (Até a Etapa 4 da auditoria de
   mobilidade o WHERE aceitava também `SOLICITADA`; EST-02 tirou — o aceite
   nunca pula estado. O mesmo motorista é serializado por
   `pg_advisory_xact_lock` para não aceitar duas corridas — RN-054.)
3. **Identidade do JWT**: o motorista que aceita é resolvido do token, nunca do
   corpo; convocação, status ATIVO, tenant e vínculo motorista × veículo são
   validados em todo caminho (inclusive quando a Matriz age pela operação).
4. Oferta com prazo (`tempoAceiteSeg`); aceite fora do prazo → 409 `OFFER_EXPIRED`
   e evento registrado.

## Alternativas descartadas

- Lock em Redis por corrida: mais uma peça que pode falhar/expirar errado; o
  Postgres já dá a atomicidade de graça.
- Tick global: custo proporcional ao número de corridas abertas a cada segundo,
  e contenção entre réplicas.

## Consequências

- ✅ Exatamente um aceite por corrida, provado sob concorrência real no gate.
- ✅ Expansão de raio sobrevive a restart (o job está no Redis).
- ⚠️ Muitas corridas simultâneas = muitos jobs com delay no Redis (barato, mas monitorado).
