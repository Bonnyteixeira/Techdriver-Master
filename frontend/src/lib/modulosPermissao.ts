// Taxonomia de módulos e subpáginas do sistema — mesma lista usada na etapa
// "Módulos & Permissões" do wizard de franquias (modules/franquias/pages/Cadastro.tsx)
// e no mock de RH (services/recursos-humanos-mock.service.ts), agora com uma
// fonte própria para o módulo real de Usuários Administrativos/Cargos (não
// importa da wizard nem do mock — evita acoplar uma feature real a um
// arquivo de protótipo, e o wizard fica intocado por decisão do usuário).
// Se um módulo novo for adicionado ao sistema, atualizar as três listas.

export interface AcaoPermissao { key: string; label: string; }
export interface ModuloPermissao { key: string; label: string; acoes: AcaoPermissao[]; }

// { [moduloId]: { habilitado, itens: { [itemSlug]: boolean } } } — mesmo shape
// de Tenant.enabledModules e AdminCargo.permissoesPadrao/User.permissoes no backend.
export type PermissoesState = Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

function slug(texto: string): string {
  return texto
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "e")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const MODULOS_E_ITENS: { id: string; label: string; itens: string[] }[] = [
  { id: "dashboard-corporativo", label: "Dashboard Corporativo", itens: ["Dashboard Executivo", "Indicadores", "Mapa Operacional", "Alertas", "Ranking", "Resumo Financeiro"] },
  { id: "categorias", label: "Categorias", itens: ["Visualizar", "Criar", "Editar", "Excluir"] },
  { id: "motoristas", label: "Motoristas", itens: ["Visualizar", "Aprovar", "Bloquear", "Suspender", "Criar", "Editar", "Exportar"] },
  { id: "passageiros", label: "Passageiros", itens: ["Visualizar", "Editar", "Bloquear", "Exportar"] },
  { id: "veiculos", label: "Veículos", itens: ["Visualizar", "Aprovar", "Editar", "Excluir"] },
  { id: "corridas", label: "Corridas", itens: ["Corridas em Tempo Real", "Histórico", "Reprocessamento", "Cancelamentos", "Relatórios"] },
  { id: "financeiro", label: "Financeiro", itens: ["Contas a Receber", "Contas a Pagar", "Fluxo de Caixa", "Receitas", "Despesas"] },
  { id: "pagamentos", label: "Pagamentos", itens: ["PIX", "Cartão", "Boleto", "Gateway", "Estornos"] },
  { id: "controladoria", label: "Controladoria", itens: ["DRE", "Custos", "Margens", "Indicadores", "Relatórios"] },
  { id: "contabilidade", label: "Contabilidade", itens: ["Escritório Contábil", "Documentos", "Obrigações", "Relatórios"] },
  { id: "corporativo", label: "Corporativo", itens: ["Empresas", "Funcionários", "Centros de Custos", "Convênios"] },
  { id: "marketplace", label: "Marketplace", itens: ["Parceiros", "Produtos", "Serviços", "Pedidos"] },
  { id: "analytics", label: "Analytics", itens: ["Dashboard", "Gráficos", "Relatórios", "Exportações"] },
  { id: "seguranca", label: "Segurança", itens: ["Ocorrências", "Fraudes", "Monitoramento", "Auditoria"] },
  { id: "recursos-humanos", label: "Recursos Humanos", itens: ["Funcionários", "Cargos", "Permissões", "Acessos"] },
  { id: "ia-insights", label: "IA & Insights", itens: ["Insights", "Alertas", "Previsões", "Recomendações"] },
  { id: "mapa-calor", label: "Mapa de Calor", itens: ["Visualizar", "Exportar"] },
  { id: "tarifas-dinamicas", label: "Tarifas Dinâmicas", itens: ["Configurar", "Editar", "Simular"] },
  { id: "cercas-geograficas", label: "Cercas Geográficas", itens: ["Criar", "Editar", "Excluir"] },
  { id: "central-inteligencia-urbana", label: "Central Urbana", itens: ["Dashboard Urbano", "Zonas Urbanas", "Pontos Estratégicos", "Eventos Urbanos", "Mobilidade e Trânsito", "Áreas Operacionais", "Mapa de Calor Urbano", "Insights Urbanos"] },
  { id: "central-despacho", label: "Central de Despacho", itens: ["Regras", "Modelos Operacionais", "Categorias", "Prioridades"] },
  { id: "central-atendimento", label: "Central de Atendimento", itens: ["Chamados", "Reclamações", "Ocorrências"] },
  { id: "central-comunicacao", label: "Central de Comunicação", itens: ["Mensagens", "Áudios", "Imagens", "Grupos"] },
  { id: "central-notificacoes", label: "Central de Notificações", itens: ["Push", "Campanhas", "Agendamentos"] },
  { id: "central-suporte", label: "Central de Suporte", itens: ["Tickets", "SLA", "Base de Conhecimento"] },
  { id: "central-operacional-live", label: "Central Operação Live", itens: ["Monitoramento", "Corridas", "Motoristas", "Eventos"] },
  { id: "servicos-personalizados", label: "Serviços Personalizados", itens: ["Criar", "Editar", "Excluir", "Precificação", "Distribuição Financeira", "Compatibilidades"] },
  { id: "marketing-promocoes", label: "Marketing & Promoções", itens: ["Cupons", "Cashback", "Campanhas", "Promoções"] },
  { id: "juridico-contratos", label: "Jurídico & Contratos", itens: ["Contratos", "Licenças", "Documentos", "Uploads"] },
  { id: "usuarios-administrativos", label: "Usuários Administrativos", itens: ["Visualizar", "Criar", "Editar", "Excluir", "Gerenciar Cargos"] },
];

export const MODULOS_PERMISSAO: ModuloPermissao[] = MODULOS_E_ITENS.map((m) => ({
  key: m.id,
  label: m.label,
  acoes: m.itens.map((item) => ({ key: slug(item), label: item })),
}));

export function permissoesVazias(): PermissoesState {
  const estado: PermissoesState = {};
  MODULOS_PERMISSAO.forEach((m) => {
    const itens: Record<string, boolean> = {};
    m.acoes.forEach((a) => { itens[a.key] = false; });
    estado[m.key] = { habilitado: false, itens };
  });
  return estado;
}

export function clonarPermissoes(origem: PermissoesState): PermissoesState {
  return JSON.parse(JSON.stringify(origem)) as PermissoesState;
}

/** Nenhum módulo marcado = "sem restrição adicional" (mesma convenção de
 *  Tenant.enabledModules vazio) — usado para decidir se manda `null` ou o
 *  objeto de verdade ao salvar, e evitar bloquear a conta por acidente. */
export function temAlgumaPermissaoAtiva(p: PermissoesState): boolean {
  return Object.values(p).some((m) => m.habilitado);
}

export function contarPermissoesAtivas(p: PermissoesState): { ativos: number; total: number } {
  let ativos = 0, total = 0;
  MODULOS_PERMISSAO.forEach((m) => {
    total++;
    if (p[m.key]?.habilitado) ativos++;
  });
  return { ativos, total };
}
