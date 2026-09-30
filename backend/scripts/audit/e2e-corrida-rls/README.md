# E2E — fluxo completo da corrida com RLS ligado (2026-09-30)

```bash
cd backend
JWT_SECRET=… METRICS_TOKEN=… PGPASSWORD=… node scripts/audit/e2e-corrida-rls/fluxo.mjs
```

Passageiro com cartão tokenizado solicita → cobrança no cartão na confirmação →
despacho convoca o motorista online → oferta → aceite REST + `ride.accept` WS →
a caminho → pings WS (`driver.location.update`) + REST (`/tracking/location`) →
chegou → inicia → dirige → finaliza → liquidação. Critério: todas as etapas com o
status esperado, eventos de tempo real no passageiro, corrida FINALIZADA com
pagamento APROVADO, e **`techdriver_rls_queries_sem_contexto_total` sem mudar**.

| Execução | Resultado | Arquivo |
|---|---|---|
| antes da correção | fluxo funcional 22/22 ✔, **contador 2 → 36** ✘ (todas de `events/events.gateway`) | `evidencia-antes-da-correcao.json` |
| depois (`@UseInterceptors(RlsInterceptor)` nos gateways) | **23/23 ✔, contador 0 → 0** | `evidencia.json` |

**Causa:** interceptor global (`APP_INTERCEPTOR`) não alcança gateway WebSocket —
o `WsContextCreator` do Nest cria o `InterceptorsContextCreator` sem a config da
aplicação. O ramo `ws` do `RlsInterceptor` nunca rodava. Com o bypass ainda
ligado nada quebrava; no corte do bypass o tempo real (entrar na sala da corrida,
GPS do motorista) pararia. Regressão coberta por `src/common/rls/rls-websocket.spec.ts`
(varre todo `@WebSocketGateway` do src).

**Fixtures:** tokens de motorista/passageiro assinados com o `JWT_SECRET` da stack
(mesmas claims do login; a JwtStrategy revalida no banco). Sem conta Asaas no
ambiente local: gateway Asaas **de rede** cadastrado pela Matriz via API, Sandbox
e sem chave (adapter em dry-run), ativado no banco pela fixture — o teste de
conectividade que o ativaria exige chave real. É justamente o caso que usa a
elevação declarada `pagamentos:gateway-de-rede-tokenizacao`.

**Achado financeiro (decisão de produto pendente):** o cartão é cobrado pela
*estimativa* (R$ 16,75 nesta execução) e `reconcileForFinalizedRide` sobrescreve
`payments.amount` com o valor *final* (R$ 18,75) sem cobrar a diferença nem
estornar o excedente — o registro diverge do valor capturado no gateway.
