import { AsyncLocalStorage } from 'async_hooks';

// Certificação Final de Evidências (Item 7 — Observabilidade): achado real —
// o id de correlação (RequestIdMiddleware) só chegava ao log estruturado
// dentro do próprio HttpExceptionFilter (que tem acesso direto ao objeto
// `request`), nunca em nenhum `this.logger.log/warn/error(...)` de qualquer
// outro service/controller do resto do app (todos são providers singleton,
// sem acesso ao request em curso). Resultado: um WARN no meio de um request
// (ex.: "Falha ao registrar indicação de franquia") não tinha como ser
// correlacionado ao request HTTP que o causou, nem ao x-request-id devolvido
// no header — zero ponto cego só valia pra erros 4xx/5xx, não pro resto.
//
// AsyncLocalStorage propaga o contexto por TODA a árvore de chamadas
// assíncronas disparada dentro de `run()` — inclusive controllers/services/
// repositórios chamados a partir do middleware — sem precisar tornar nenhum
// provider request-scoped (que teria custo real de performance, uma
// instância nova por request em toda a árvore de DI).
const als = new AsyncLocalStorage<{ requestId: string }>();

export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  return als.run({ requestId }, fn);
}

export function getRequestId(): string | undefined {
  return als.getStore()?.requestId;
}
