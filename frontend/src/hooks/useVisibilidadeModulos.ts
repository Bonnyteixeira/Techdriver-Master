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

// ─── Plataforma & Integrações para franquias ────────────────────────────────
// Só estas abas funcionam no escopo de uma franquia (gravam na própria
// franquia). `item` = subitem do wizard (PLATAFORMA_ITENS_FRANQUIA).
export const ABAS_PLATAFORMA_FRANQUIA: { item: string; to: string }[] = [
  { item: "Google Maps", to: "/plataforma-integracoes/google-maps" },
  { item: "WhatsApp", to: "/plataforma-integracoes/whatsapp" },
  { item: "Inteligência Artificial", to: "/plataforma-integracoes/ia" },
  { item: "Gateways de Pagamento", to: "/plataforma-integracoes/gateways" },
  { item: "Roteamento Financeiro", to: "/plataforma-integracoes/roteamento-financeiro" },
];

const slugItem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "e").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Abas de Plataforma & Integrações que o usuário logado pode abrir.
 *  Matriz: todas (`null`). Franquia: só as do escopo dela que o wizard liberou. */
export function usePlataformaAcesso(): { todas: boolean; abasLiberadas: string[]; rotaInicial: string } {
  const { user } = useAuth();
  const podeVer = useVisibilidadeModulos();
  if (ADMIN_ROLES.includes(user?.role ?? "")) {
    return { todas: true, abasLiberadas: [], rotaInicial: "/plataforma-integracoes" };
  }
  if (!podeVer({ moduleId: "plataforma-integracoes" })) {
    return { todas: false, abasLiberadas: [], rotaInicial: "/dashboard-corporativo" };
  }
  // itens podem vir com a chave do rótulo (wizard) ou do slug (aba Módulos dos
  // Detalhes); itens não configurados = módulo liberado inteiro.
  const itens = user?.tenantEnabledModules?.["plataforma-integracoes"]?.itens ?? {};
  const configurou = Object.keys(itens).length > 0;
  const abasLiberadas = ABAS_PLATAFORMA_FRANQUIA
    .filter((a) => !configurou || itens[a.item] === true || itens[slugItem(a.item)] === true)
    .map((a) => a.to);
  return { todas: false, abasLiberadas, rotaInicial: abasLiberadas[0] ?? "/dashboard-corporativo" };
}

// Ordem do menu — usada para mandar a franquia para o primeiro módulo
// liberado quando o Dashboard Corporativo não foi liberado para ela.
const ORDEM_INICIAL: { moduleId: string; to: string }[] = [
  { moduleId: "dashboard-corporativo", to: "/dashboard-corporativo" },
  { moduleId: "categorias", to: "/categorias" },
  { moduleId: "motoristas", to: "/motoristas" },
  { moduleId: "passageiros", to: "/passageiros" },
  { moduleId: "veiculos", to: "/veiculos" },
  { moduleId: "corridas", to: "/corridas" },
  { moduleId: "financeiro", to: "/financeiro" },
  { moduleId: "gestao-operacional", to: "/gestao-operacional" },
  { moduleId: "pagamentos", to: "/pagamentos" },
];

/** Primeira tela liberada para o usuário (a "home" quando o Dashboard está desligado). */
export function useRotaInicialPainel(): string {
  const podeVer = useVisibilidadeModulos();
  return ORDEM_INICIAL.find((r) => podeVer({ moduleId: r.moduleId }))?.to ?? "/categorias";
}
