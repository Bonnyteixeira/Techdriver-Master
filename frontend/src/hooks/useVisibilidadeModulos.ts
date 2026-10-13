import { useAuth } from "../contexts/AuthContext";

// Papéis "Matriz" (sem tenantId, operam a rede inteira) — mesmo ADMIN_ROLES do backend.
export const ADMIN_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN", "FINANCIAL_ADMIN", "SUPPORT_ADMIN", "AUDITOR_ADMIN"];

// Módulos que toda franquia precisa para operar — não são recurso opcional do
// wizard. Espelha MODULOS_SEMPRE_LIBERADOS do ModuleAccessGuard (backend):
// `categorias` é pré-requisito de homologação da franquia, então o link sempre
// aparece mesmo que o wizard/preset não o tenha marcado.
const MODULOS_SEMPRE_VISIVEIS = ["categorias"];

// moduleId bate com a mesma taxonomia de lib/modulosPermissao.ts e Tenant.enabledModules
// (etapa "Módulos & Permissões" do wizard) — sem isso, uma franquia via botões/atalhos
// pra módulos que o próprio wizard não habilitou, e o clique só resultaria em 403
// (ModuleAccessGuard). masterOnly = tela exclusiva da empresa dona da plataforma
// (ex.: Franquias, Plataforma & Integrações) — nunca aparece pra uma franquia.
// somenteWhiteLabel = recurso só de operação White Label (ex.: Minha Marca); a
// Matriz continua vendo (opera a marca das operações White Label da rede).
export interface ItemMenu { moduleId?: string; masterOnly?: boolean; somenteWhiteLabel?: boolean }

/** Usado pela Sidebar e por atalhos dentro de páginas (ex.: botões "Nova Franquia" /
 *  "Novo Parceiro" do Dashboard Corporativo) pra decidir se um link deve aparecer. */
export function useVisibilidadeModulos() {
  const { user } = useAuth();
  const role = user?.role ?? "";
  const isAdminRede = ADMIN_ROLES.includes(role);
  const enabledModules = user?.tenantEnabledModules;
  // Tenant legado sem enabledModules configurado (nunca rodou o wizard) fica aberto —
  // mesma filosofia de fallback do ModuleAccessGuard no backend.
  const semRestricaoDeModulo = !enabledModules || Object.keys(enabledModules).length === 0;

  return (item: ItemMenu): boolean => {
    if (item.masterOnly) return isAdminRede;
    if (item.somenteWhiteLabel && !isAdminRede && user?.tenantType !== "WHITE_LABEL") return false;
    if (!item.moduleId) return true;
    if (MODULOS_SEMPRE_VISIVEIS.includes(item.moduleId)) return true;
    if (isAdminRede || semRestricaoDeModulo) return true;
    return !!enabledModules?.[item.moduleId]?.habilitado;
  };
}
