// GATE 7 FINAL HARDENING — prova determinística da Fase 2 (A-M4).
// Este projeto de frontend não tem framework de teste (ver CLAUDE.md — só o
// backend roda Jest); este script importa a MESMA função pura usada pelo
// componente real em produção (src/components/ModuleRoute.tsx →
// src/lib/moduleRouteAccess.ts) e a exercita contra os cenários exigidos pela
// Fase 2 do Gate 7: acesso autorizado, acesso negado (papel fora da lista),
// módulo desabilitado no tenant, módulo desabilitado na permissão do usuário,
// tenant legado sem enabledModules, e bypass de papel Matriz.
//
//   cd frontend && npx tsx ../frontend/scripts/gate7-module-route-access-check.ts
//   (ou: npx ts-node --compiler-options '{"module":"commonjs","jsx":"react-jsx"}' scripts/gate7-module-route-access-check.ts)
import { isModuleRouteAuthorized } from "../src/lib/moduleRouteAccess";

const CENTRAL_ATENDIMENTO_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN", "TENANT_ADMIN", "MANAGER", "SUPPORT_ADMIN", "ATTENDANT"];

type Caso = { nome: string; user: any; esperado: boolean };

const casos: Caso[] = [
  {
    nome: "ATTENDANT da franquia, módulo liberado no tenant, sem restrição de usuário → AUTORIZADO",
    user: { role: "ATTENDANT", tenantEnabledModules: { "central-atendimento": { habilitado: true, itens: {} } }, permissoes: null },
    esperado: true,
  },
  {
    nome: "TENANT_ADMIN, tenant legado sem enabledModules configurado → AUTORIZADO (fallback aberto)",
    user: { role: "TENANT_ADMIN", tenantEnabledModules: null, permissoes: null },
    esperado: true,
  },
  {
    nome: "DRIVER (papel fora da lista) → NEGADO, mesmo com módulo liberado",
    user: { role: "DRIVER", tenantEnabledModules: { "central-atendimento": { habilitado: true, itens: {} } }, permissoes: null },
    esperado: false,
  },
  {
    nome: "FRANCHISEE (papel fora da lista) → NEGADO",
    user: { role: "FRANCHISEE", tenantEnabledModules: null, permissoes: null },
    esperado: false,
  },
  {
    nome: "MANAGER, mas wizard da franquia NÃO habilitou central-atendimento → NEGADO",
    user: { role: "MANAGER", tenantEnabledModules: { "corridas": { habilitado: true, itens: {} } }, permissoes: null },
    esperado: false,
  },
  {
    nome: "TENANT_ADMIN, módulo liberado no tenant mas cargo do usuário restringe (permissoes com outro módulo habilitado, central-atendimento ausente) → NEGADO",
    user: {
      role: "TENANT_ADMIN",
      tenantEnabledModules: { "central-atendimento": { habilitado: true, itens: {} } },
      permissoes: { "financeiro": { habilitado: true, itens: {} }, "central-atendimento": { habilitado: false, itens: {} } },
    },
    esperado: false,
  },
  {
    nome: "TENANT_ADMIN, permissoes existe mas nenhum módulo habilitado (árvore nunca tocada) → AUTORIZADO (não trava a conta)",
    user: {
      role: "TENANT_ADMIN",
      tenantEnabledModules: { "central-atendimento": { habilitado: true, itens: {} } },
      permissoes: { "financeiro": { habilitado: false, itens: {} } },
    },
    esperado: true,
  },
  {
    nome: "MASTER_ADMIN (Matriz) sempre passa, mesmo com módulo desabilitado no tenant informado",
    user: { role: "MASTER_ADMIN", tenantEnabledModules: { "central-atendimento": { habilitado: false, itens: {} } }, permissoes: null },
    esperado: true,
  },
  {
    nome: "sem usuário (null) → NEGADO (fail closed)",
    user: null,
    esperado: false,
  },
  {
    nome: "PASSENGER → NEGADO",
    user: { role: "PASSENGER", tenantEnabledModules: null, permissoes: null },
    esperado: false,
  },
];

let falhas = 0;
for (const c of casos) {
  const resultado = isModuleRouteAuthorized(c.user, "central-atendimento", CENTRAL_ATENDIMENTO_ROLES);
  const ok = resultado === c.esperado;
  if (!ok) falhas++;
  console.log(`${ok ? "OK  " : "FAIL"} — ${c.nome} (esperado=${c.esperado}, obtido=${resultado})`);
}

console.log(`\n${casos.length - falhas}/${casos.length} cenários corretos.`);
process.exit(falhas === 0 ? 0 : 1);
