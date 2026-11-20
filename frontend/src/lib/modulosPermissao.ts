// FONTE ÚNICA da taxonomia de módulos/subpáginas do sistema.
//
// Consumidores: a etapa "Módulos & Permissões" do wizard de franquias
// (modules/franquias/pages/Cadastro.tsx — importa MODULOS_E_ITENS daqui), a
// Sidebar (layouts/Sidebar.tsx — via podeVer({ moduleId })), o
// ModuleAccessGuard do backend (mesmos ids em @RequireModule), o módulo real
// de Usuários Administrativos/Cargos e o RH (services/recursos-humanos-mock
// re-exporta MODULOS_E_ITENS daqui). Módulo novo no sistema = uma linha aqui.
//
// IMPORTANTE — "módulo liberado" ≠ "permissão do usuário":
//   • Tenant.enabledModules[id].habilitado  → a FRANQUIA tem acesso ao recurso
//     (definido pela Matriz no wizard/Detalhes; enforced pelo ModuleAccessGuard)
//   • User.permissoes[id].itens[...]         → QUAL usuário faz o quê dentro do
//     recurso (RBAC, definido em Usuários/Cargos e RH)
// Mesmo shape ({ habilitado, itens }), papéis diferentes — não misturar.
//
// Os `itens` abaixo são as subpáginas/ações de cada módulo. Só `habilitado`
// é verificado pelo ModuleAccessGuard; os `itens` alimentam o RBAC por usuário.

export interface AcaoPermissao { key: string; label: string; }
export interface ModuloPermissao { key: string; label: string; acoes: AcaoPermissao[]; exclusivoMatriz?: boolean; }

// { [moduloId]: { habilitado, itens: { [itemSlug]: boolean } } } — mesmo shape
// de Tenant.enabledModules e AdminCargo.permissoesPadrao/User.permissoes no backend.
export type PermissoesState = Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

// Exportada (slugAcao) pra o RH derivar as mesmas chaves de ação a partir da
// lista compartilhada, sem duplicar o slugify.
export function slugAcao(texto: string): string {
  return texto
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "e")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
const slug = slugAcao;

// Exportada pra ser a lista única consumida pelo wizard de franquias e pelo RH
// (antes cada um tinha a própria cópia — CLAUDE.md pedia "atualizar as três
// listas" a cada módulo novo; agora é uma só).
// `exclusivoMatriz`: tela que administra a REDE/Matriz (outras franquias,
// usuários da Matriz, site da Matriz). Aparece no wizard de franquia para a
// lista ficar completa, mas travada — nunca é liberável para uma franquia
// (o backend recusa papéis de franquia nessas rotas). Em Usuários/Cargos/RH
// da própria Matriz continua sendo uma permissão normal.
export interface ModuloDef { id: string; label: string; itens: string[]; exclusivoMatriz?: boolean }

// Subpáginas de Plataforma & Integrações que funcionam no escopo de uma
// franquia (cada uma grava só na própria franquia). As demais abas do módulo
// (Idiomas, Clima, E-mail, Push da Matriz, App Mobile, White Label da
// plataforma, Monitoramento, Configurações, Auditoria, Ajuda Global,
// Institucional) são da plataforma inteira e continuam só da Matriz.
export const PLATAFORMA_ITENS_FRANQUIA = ["Google Maps", "WhatsApp", "Inteligência Artificial", "Gateways de Pagamento", "Roteamento Financeiro"] as const;

export const MODULOS_E_ITENS: ModuloDef[] = [
  { id: "dashboard-corporativo", label: "Dashboard Corporativo", itens: ["Dashboard Executivo", "Indicadores", "Mapa Operacional", "Alertas", "Ranking", "Resumo Financeiro"] },
  { id: "categorias", label: "Categorias", itens: ["Visualizar", "Criar", "Editar", "Excluir"] },
  { id: "motoristas", label: "Motoristas", itens: ["Visualizar", "Aprovar", "Bloquear", "Suspender", "Criar", "Editar", "Exportar"] },
  { id: "passageiros", label: "Passageiros", itens: ["Visualizar", "Editar", "Bloquear", "Exportar"] },
  { id: "veiculos", label: "Veículos", itens: ["Visualizar", "Aprovar", "Editar", "Excluir"] },
  { id: "corridas", label: "Corridas", itens: ["Corridas em Tempo Real", "Histórico", "Reprocessamento", "Cancelamentos", "Relatórios"] },
  { id: "financeiro", label: "Financeiro", itens: ["Contas a Receber", "Contas a Pagar", "Fluxo de Caixa", "Receitas", "Despesas"] },
  // Antes ficava fora da taxonomia (sempre visível) — agora liberável no wizard.
  { id: "gestao-operacional", label: "Gestão Operacional", itens: ["Dashboard Operacional", "Carteiras", "Repasses", "Saques", "Assinaturas", "Diárias", "Liquidação", "Regras Operacionais", "Auditoria Operacional"] },
  { id: "pagamentos", label: "Pagamentos", itens: ["PIX", "Cartão", "Boleto", "Gateway", "Estornos"] },
  { id: "controladoria", label: "Controladoria", itens: ["DRE", "Custos", "Margens", "Indicadores", "Relatórios"] },
  { id: "contabilidade", label: "Portal Contábil", itens: ["Escritório Contábil", "Documentos", "Obrigações", "Relatórios"] },
  { id: "corporativo", label: "Corporativo", itens: ["Empresas", "Funcionários", "Centros de Custos", "Convênios"] },
  { id: "marketplace", label: "Marketplace", itens: ["Parceiros", "Produtos", "Serviços", "Pedidos"] },
  { id: "analytics", label: "Analytics", itens: ["Dashboard", "Gráficos", "Relatórios", "Exportações"] },
  { id: "seguranca", label: "Segurança", itens: ["Ocorrências", "Fraudes", "Monitoramento", "Auditoria"] },
  { id: "recursos-humanos", label: "Recursos Humanos", itens: ["Funcionários", "Cargos", "Permissões", "Acessos"] },
  { id: "ia-insights", label: "IA & Insights", itens: ["Insights", "Alertas", "Previsões", "Recomendações"] },
  { id: "mapa-calor", label: "Mapa de Calor", itens: ["Visualizar", "Exportar"] },
  { id: "tarifas-dinamicas", label: "Tarifas Dinâmicas", itens: ["Configurar", "Editar", "Simular"] },
  { id: "cercas-geograficas", label: "Cercas Geográficas", itens: ["Criar", "Editar", "Excluir"] },
  { id: "central-inteligencia-urbana", label: "Central de Inteligência Urbana", itens: ["Dashboard Urbano", "Zonas Urbanas", "Pontos Estratégicos", "Eventos Urbanos", "Mobilidade e Trânsito", "Áreas Operacionais", "Mapa de Calor Urbano", "Insights Urbanos"] },
  { id: "central-despacho", label: "Central de Despacho", itens: ["Regras", "Modelos Operacionais", "Categorias", "Prioridades"] },
  { id: "central-atendimento", label: "Central de Atendimento", itens: ["Chamados", "Reclamações", "Ocorrências"] },
  { id: "central-comunicacao", label: "Central de Comunicação", itens: ["Mensagens", "Áudios", "Imagens", "Grupos"] },
  { id: "central-notificacoes", label: "Central de Notificações", itens: ["Push", "Campanhas", "Agendamentos"] },
  { id: "central-suporte", label: "Central de Suporte", itens: ["Tickets", "SLA", "Base de Conhecimento"] },
  { id: "central-operacional-live", label: "Central Operação Live", itens: ["Monitoramento", "Corridas", "Motoristas", "Eventos"] },
  { id: "servicos-personalizados", label: "Serviços Personalizados", itens: ["Criar", "Editar", "Excluir", "Precificação", "Distribuição Financeira", "Compatibilidades"] },
  { id: "marketing-promocoes", label: "Marketing & Promoções", itens: ["Cupons", "Cashback", "Campanhas", "Promoções"] },
  { id: "juridico-contratos", label: "Jurídico & Contratos", itens: ["Contratos", "Licenças", "Documentos", "Uploads"] },
  // Marca própria da franquia (White Label self-service) — nome do app, logo,
  // ícone, splash, cores, fonte. Rota /minha-marca, backend GET/PUT /branding
  // (escopo do próprio tenant). Estava fora da taxonomia e da Sidebar.
  { id: "minha-marca", label: "Minha Marca", itens: ["Nome do App", "Logo", "Ícone", "Splash", "Cores", "Fonte"] },
  { id: "plataforma-integracoes", label: "Plataforma & Integrações", itens: [...PLATAFORMA_ITENS_FRANQUIA] },
  // ─── Exclusivos da Matriz (administram a rede) ───
  { id: "franquias", label: "Franquias", itens: ["Visualizar", "Cadastrar", "Editar", "Ativar/Suspender", "Transferir"], exclusivoMatriz: true },
  { id: "usuarios-administrativos", label: "Usuários Administrativos", itens: ["Visualizar", "Criar", "Editar", "Excluir", "Gerenciar Cargos"], exclusivoMatriz: true },
  { id: "site-institucional", label: "Site Institucional", itens: ["Páginas", "Mídia", "Redes Sociais", "Leads", "Publicação"], exclusivoMatriz: true },
];

export const MODULOS_PERMISSAO: ModuloPermissao[] = MODULOS_E_ITENS.map((m) => ({
  key: m.id,
  label: m.label,
  acoes: m.itens.map((item) => ({ key: slug(item), label: item })),
  exclusivoMatriz: m.exclusivoMatriz,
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
