import { AsyncLocalStorage } from 'node:async_hooks';
import { Counter } from 'prom-client';
import { ADMIN_ROLES, Role } from '../../roles/roles.enum';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS — contexto de tenant por execução, propagado por AsyncLocalStorage até a
//  camada de banco (rls-query-runner.patch.ts), que o aplica com SET LOCAL.
//
//  Fase B (2026-09-25): só os papéis de franquia entravam no contexto; todo o
//  resto herdava o `app.bypass_rls = on` padrão do papel `techdriver_app`.
//  Fase C (2026-09-29): TODO caminho declara o contexto explicitamente — é o
//  pré-requisito do corte (`ALTER ROLE techdriver_app RESET app.bypass_rls`,
//  ADR-0001). Tipos:
//
//    tenant       papel de franquia — só o tenant do JWT (fail-closed se vazio)
//    rede         Matriz (ADMIN_ROLES), jobs de rede, webhooks: bypass DECLARADO
//    contador     CONTADOR — as franquias que os grants do portal liberam,
//                 calculadas DENTRO do banco (app_contador_tenants)
//    posse        DRIVER / PASSENGER — o tenant do próprio perfil + o próprio
//                 perfil nas tabelas de posse (contas, chaves Pix, cartões...)
//    autenticacao guards/estratégias antes do handler (JWT, RolesGuard,
//                 ModuleAccessGuard): leem a conta e o tenant pelo id — bypass
//                 declarado, restrito à fase pré-handler
//    indefinido   o caminho NÃO declarou nada — roda como antes (padrão do
//                 papel) e entra no contador `techdriver_rls_queries_sem_contexto_total`
// ─────────────────────────────────────────────────────────────────────────────
export const PAPEIS_TRAVADOS_NO_TENANT: readonly string[] = [
  Role.TENANT_ADMIN,
  Role.MANAGER,
  Role.FRANCHISEE,
  Role.ATTENDANT,
];
export const PAPEIS_DE_REDE: readonly string[] = ADMIN_ROLES;
export const PAPEIS_POR_POSSE: readonly string[] = [Role.DRIVER, Role.PASSENGER];

export type TipoContextoRls = 'tenant' | 'rede' | 'contador' | 'posse' | 'autenticacao' | 'indefinido';

export interface ContextoRls {
  /** Ausente = 'tenant' (formato da Fase B). */
  tipo?: TipoContextoRls;
  /** Tenant do JWT. '' = papel travado sem tenant → o banco não mostra nada (fail-closed). */
  tenantId?: string;
  /** Usuário do JWT (contador/posse). */
  userId?: string;
  papel?: string;
  /** De onde vem o contexto — rótulo do contador e dos logs (rota, fila, gateway). */
  origem?: string;
}

export const rlsStore = new AsyncLocalStorage<ContextoRls>();

export function contextoRls(): ContextoRls | undefined {
  return rlsStore.getStore();
}

/** Executa `fn` num contexto RLS declarado (jobs, WebSocket, webhooks, rotas públicas). */
export function executarComContexto<T>(ctx: ContextoRls, fn: () => T): T {
  return rlsStore.run(ctx, fn);
}

/** Atalho: trabalho de REDE (Matriz/job que consolida várias franquias) — bypass declarado. */
export function executarComoRede<T>(origem: string, fn: () => T): T {
  return rlsStore.run({ tipo: 'rede', origem }, fn);
}

/** Atalho: trabalho de UMA franquia fora de request HTTP (job por tenant, webhook resolvido). */
export function executarComoTenant<T>(tenantId: string, origem: string, fn: () => T): T {
  return rlsStore.run({ tipo: 'tenant', tenantId, origem }, fn);
}

// `true` no 3º argumento = SET LOCAL: vale só até o fim da transação corrente.
// É o único jeito correto com PgBouncer em pool_mode=transaction — um SET de
// sessão poderia ficar grudado numa conexão de servidor e vazar para o
// request de outro usuário. (Mantido: formato da Fase B, usado pela prova de banco.)
export const SQL_TENANT_LOCAL =
  `SELECT set_config('app.bypass_rls', 'off', true), set_config('app.current_tenant', $1, true)`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAPEL = /^[A-Z_]{1,40}$/;
// Os valores entram como LITERAIS (1 round-trip a menos: BEGIN + SET no mesmo
// envio). Só passam UUIDs e nomes de papel validados — qualquer outra coisa
// vira '' (que, para tenant, é fail-closed: o banco não devolve nada).
const lit = (v: string | undefined, re: RegExp): string => (v && re.test(v) ? `'${v}'` : `''`);

/**
 * O SET LOCAL de um contexto. `null` = contexto indefinido (não aplica nada).
 * A lista de franquias do CONTADOR e o perfil de posse são calculados PELO
 * BANCO (funções SECURITY DEFINER sobre os grants/perfis), nunca informados
 * pela aplicação.
 */
export function sqlDoContexto(ctx: ContextoRls): string | null {
  const tipo = ctx.tipo ?? 'tenant';
  if (tipo === 'indefinido') return null;
  if (tipo === 'rede' || tipo === 'autenticacao') {
    return `SELECT set_config('app.bypass_rls', 'on', true), set_config('app.current_tenant', '', true), `
      + `set_config('app.current_user', '', true), set_config('app.current_role', '', true), set_config('app.grant_tenants', '', true), `
      + `set_config('app.current_owner', '', true)`;
  }
  const tenant = tipo === 'contador' ? `''` : lit(ctx.tenantId, UUID);
  const user = lit(ctx.userId, UUID); // tenant também: regras por participação (conversas)
  const papel = tipo === 'tenant' ? `''` : lit(ctx.papel, PAPEL);
  return `SELECT set_config('app.bypass_rls', 'off', true), set_config('app.current_tenant', ${tenant}, true), `
    + `set_config('app.current_user', ${user}, true), set_config('app.current_role', ${papel}, true), `
    + `set_config('app.grant_tenants', ${tipo === 'contador' ? `app_contador_tenants(${user})` : `''`}, true), `
    + `set_config('app.current_owner', ${tipo === 'posse' ? `app_perfil_do_usuario(${user}, ${papel})` : `''`}, true)`;
}

export function rlsLigado(): boolean {
  // Ligado por padrão; DB_RLS_ENFORCED=false é o interruptor de emergência
  // (volta à Fase A: nenhum SET LOCAL, tudo com o padrão do papel).
  return process.env.DB_RLS_ENFORCED !== 'false';
}

// ── Pré-requisito do corte (ADR-0001, Fase C item 6) ─────────────────────────
// Toda query que chega ao banco sem contexto declarado. O corte só acontece
// depois de este contador ficar em ZERO por um período observado em produção.
// Registrado no /metrics pelo MetricsService.
export const rlsQueriesSemContexto = new Counter({
  name: 'techdriver_rls_queries_sem_contexto_total',
  help: 'Queries executadas sem contexto RLS declarado (pré-requisito do corte do bypass: tem de ficar em zero)',
  labelNames: ['origem'] as const,
  registers: [],
});

const origensLogadas = new Set<string>();
// Sem contexto nenhum (nem `indefinido`), a origem é o 1º arquivo da APLICAÇÃO
// na pilha (fora de node_modules e desta pasta) — sem número de linha, para o
// rótulo do Prometheus ter cardinalidade limitada ao número de arquivos.
function origemPelaPilha(pilha: string[]): string {
  const quadro = pilha.find((l) => !l.includes('node_modules') && !l.includes('common/rls/') && !l.includes('node:') && /\.(t|j)s:\d+/.test(l));
  const arquivo = quadro?.match(/(?:src|dist)\/([^\s:()]+)\.(?:t|j)s:\d+/)?.[1];
  return arquivo ? `sem-contexto:${arquivo}` : 'sem-contexto:desconhecida';
}

// Consultas internas do TypeORM ao abrir a conexão — não tocam tabela nenhuma
// (RLS é irrelevante para elas) e não passam por código da aplicação.
const INTERNAS_DO_DRIVER = /^\s*SELECT (version\(\)|\* FROM current_schema\(\))\s*$/i;

/** Conta toda query sem contexto e loga (uma vez por origem, por processo) de onde ela veio. */
export function registrarQuerySemContexto(ctx: ContextoRls | undefined, sql: string): void {
  if (!ctx && INTERNAS_DO_DRIVER.test(sql)) return;
  const linhas = ctx?.origem ? [] : (new Error().stack ?? '').split('\n').slice(2);
  const origem = ctx?.origem ?? origemPelaPilha(linhas);
  rlsQueriesSemContexto.inc({ origem });
  if (origensLogadas.has(origem) || origensLogadas.size > 500) return;
  origensLogadas.add(origem);
  const pilha = (linhas.length ? linhas : (new Error().stack ?? '').split('\n').slice(2)).slice(0, 8).map((l) => l.trim()).join(' ← ');
  console.warn(`[RLS] query sem contexto declarado · origem=${origem} · sql=${sql.replace(/\s+/g, ' ').slice(0, 120)} · ${pilha}`);
}

/**
 * Decorator de método: o método inteiro roda no contexto de REDE declarado
 * (jobs BullMQ e workers periódicos que consolidam ou varrem várias franquias).
 */
export function ContextoDeRede(origem: string): MethodDecorator {
  return (_alvo, _nome, descritor: PropertyDescriptor) => {
    const original = descritor.value as (...a: unknown[]) => unknown;
    descritor.value = function (this: unknown, ...args: unknown[]) {
      return executarComoRede(origem, () => original.apply(this, args));
    };
    return descritor;
  };
}
