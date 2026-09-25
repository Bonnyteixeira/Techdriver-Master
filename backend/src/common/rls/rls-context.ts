import { AsyncLocalStorage } from 'node:async_hooks';
import { Role } from '../../roles/roles.enum';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS — Fase B (2026-09-25). Contexto de tenant por request, propagado por
//  AsyncLocalStorage até a camada de banco (rls-query-runner.patch.ts).
//
//  Quem é travado pelo BANCO nesta fase: os papéis que a APLICAÇÃO já trava no
//  tenant do JWT em todo endpoint (resolveTenantScope/assertTenantAccess) —
//  a política do Postgres passa a espelhar exatamente essa regra.
//
//  Fora da Fase B (continuam com o bypass padrão do papel `techdriver_app`,
//  isolados só pela aplicação — ver ADR-0001, "o que falta para a Fase C"):
//    • Matriz (ADMIN_ROLES) — operam a rede inteira por desenho;
//    • CONTADOR — lê várias franquias por grants (portal multi-franquia);
//    • DRIVER / PASSENGER — escopo por POSSE (o próprio perfil), não por
//      tenant; precisam de policies próprias antes de entrar.
//    • jobs (BullMQ), WebSocket e rotas sem JWT — sem request HTTP autenticado.
// ─────────────────────────────────────────────────────────────────────────────
export const PAPEIS_TRAVADOS_NO_TENANT: readonly string[] = [
  Role.TENANT_ADMIN,
  Role.MANAGER,
  Role.FRANCHISEE,
  Role.ATTENDANT,
];

export interface ContextoRls {
  /** Tenant do JWT. '' = papel travado sem tenant → o banco não mostra nada (fail-closed). */
  tenantId: string;
}

export const rlsStore = new AsyncLocalStorage<ContextoRls>();

export function contextoRls(): ContextoRls | undefined {
  return rlsStore.getStore();
}

// `true` no 3º argumento = SET LOCAL: vale só até o fim da transação corrente.
// É o único jeito correto com PgBouncer em pool_mode=transaction — um SET de
// sessão poderia ficar grudado numa conexão de servidor e vazar para o
// request de outro usuário.
export const SQL_TENANT_LOCAL =
  `SELECT set_config('app.bypass_rls', 'off', true), set_config('app.current_tenant', $1, true)`;

export function rlsLigado(): boolean {
  // Fase B ligada por padrão; DB_RLS_ENFORCED=false é o interruptor de emergência.
  return process.env.DB_RLS_ENFORCED !== 'false';
}
