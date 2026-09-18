import { MeResponse } from "../services/auth.service";

// GATE 7 FINAL HARDENING — Central de Atendimento (A-M4, fechamento definitivo).
// Lógica pura (sem React) por trás de `components/ModuleRoute.tsx`, extraída
// pra poder ser exercitada por um script determinístico sem precisar montar
// componentes React (este projeto não tem framework de teste de frontend —
// ver CLAUDE.md; suíte real é só backend/Jest). Replica as MESMAS 3 checagens
// do `ModuleAccessGuard` (backend, fail-closed):
//   1) papel — precisa estar em `allowedRoles` (mesmo `@Roles()` do controller);
//   2) módulo do tenant — `Tenant.enabledModules[moduleId]?.habilitado`; tenant
//      sem `enabledModules` (legado) fica aberto, mesmo fallback do guard real;
//   3) permissão do usuário — `User.permissoes[moduleId]?.habilitado`; só
//      restringe se a conta tiver ALGUM módulo marcado.
// Papéis Matriz (ADMIN_ROLES) sempre passam — igual ao backend.
export const ADMIN_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN", "FINANCIAL_ADMIN", "SUPPORT_ADMIN", "AUDITOR_ADMIN"];

export function isModuleRouteAuthorized(
  user: Pick<MeResponse, "role" | "tenantEnabledModules" | "permissoes"> | null | undefined,
  moduleId: string,
  allowedRoles: string[],
): boolean {
  const role = String(user?.role ?? "");
  const isAdminRede = ADMIN_ROLES.includes(role);

  const roleAutorizada = isAdminRede || allowedRoles.includes(role);

  const enabledModules = user?.tenantEnabledModules;
  const semRestricaoDeTenant = !enabledModules || Object.keys(enabledModules).length === 0;
  const moduloLiberadoNoTenant = isAdminRede || semRestricaoDeTenant || !!enabledModules?.[moduleId]?.habilitado;

  const permissoes = user?.permissoes;
  const temRestricaoDeUsuario = !!permissoes && Object.values(permissoes).some((m) => m?.habilitado);
  const moduloLiberadoNoUsuario = isAdminRede || !temRestricaoDeUsuario || !!permissoes?.[moduleId]?.habilitado;

  return roleAutorizada && moduloLiberadoNoTenant && moduloLiberadoNoUsuario;
}
