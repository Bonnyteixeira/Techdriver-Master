// Módulo Recursos Humanos: departamentos, funções/cargos, funcionários e controle
// de acessos — real (backend/src/hr). "Acesso ao Sistema" cria um usuário de login
// de verdade (backend/src/users) quando possuiAcesso=true — decisão de produto: a
// tela sempre prometeu isso ("um usuário será criado automaticamente"), então não
// fazia sentido continuar simulado. Perfis globais (Suporte/Financeiro/Auditor) só
// podem ser concedidos por funcionários da própria Matriz — o backend rejeita se
// uma franquia tentar conceder um desses (vazaria acesso à rede inteira).
// Configurações (políticas de senha/sessão/2FA) continuam locais: não existe hoje
// infraestrutura de enforcement configurável por tenant para essas políticas.
import api from "./api";

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Permissões: estrutura dos módulos do sistema ──────────────────────── */
// Puramente client-side (taxonomia de módulos/itens usada pelo formulário de
// permissões) — não depende de nenhum endpoint.

export interface AcaoPermissao { key: string; label: string; }
export interface ModuloPermissao { key: string; label: string; acoes: AcaoPermissao[]; }
export type PermissoesState = Record<string, Record<string, boolean>>;

// Lista idêntica à Etapa 06 (Módulos & Permissões) do Wizard de Cadastro de
// Franquias (frontend/src/modules/franquias/pages/Cadastro.tsx) — os mesmos
// 28 módulos e subpáginas/funcionalidades, para que o que a Matriz libera na
// franquia e o que o RH libera para um funcionário sigam a mesma taxonomia.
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
  { id: "central-despacho", label: "Central de Despacho", itens: ["Regras", "Modelos Operacionais", "Categorias", "Prioridades"] },
  { id: "central-atendimento", label: "Central de Atendimento", itens: ["Chamados", "Reclamações", "Ocorrências"] },
  { id: "central-comunicacao", label: "Central de Comunicação", itens: ["Mensagens", "Áudios", "Imagens", "Grupos"] },
  { id: "central-notificacoes", label: "Central de Notificações", itens: ["Push", "Campanhas", "Agendamentos"] },
  { id: "central-suporte", label: "Central de Suporte", itens: ["Tickets", "SLA", "Base de Conhecimento"] },
  { id: "central-operacional-live", label: "Central Operação Live", itens: ["Monitoramento", "Corridas", "Motoristas", "Eventos"] },
  { id: "servicos-personalizados", label: "Serviços Personalizados", itens: ["Criar", "Editar", "Excluir", "Precificação", "Distribuição Financeira", "Compatibilidades"] },
  { id: "marketing-promocoes", label: "Marketing & Promoções", itens: ["Cupons", "Cashback", "Campanhas", "Promoções"] },
  { id: "juridico-contratos", label: "Jurídico & Contratos", itens: ["Contratos", "Licenças", "Documentos", "Uploads"] },
];

export const MODULOS_PERMISSAO: ModuloPermissao[] = MODULOS_E_ITENS.map((m) => ({
  key: m.id,
  label: m.label,
  acoes: m.itens.map((item) => ({ key: slug(item), label: item })),
}));

export function permissoesVazias(): PermissoesState {
  const estado: PermissoesState = {};
  MODULOS_PERMISSAO.forEach((m) => {
    estado[m.key] = {};
    m.acoes.forEach((a) => { estado[m.key][a.key] = false; });
  });
  return estado;
}

export function clonarPermissoes(origem: PermissoesState): PermissoesState {
  return JSON.parse(JSON.stringify(origem)) as PermissoesState;
}

export function contarPermissoesAtivas(p: PermissoesState): { ativas: number; total: number } {
  let ativas = 0, total = 0;
  MODULOS_PERMISSAO.forEach((m) => m.acoes.forEach((a) => {
    total++;
    if (p[m.key]?.[a.key]) ativas++;
  }));
  return { ativas, total };
}

/* ─── Perfis de acesso disponíveis na aba "Acesso ao Sistema" ───────────── */
// SUPPORT_ADMIN/FINANCIAL_ADMIN/AUDITOR_ADMIN são globais (Matriz) no RBAC real —
// o backend rejeita a concessão se o funcionário for de uma franquia específica.

export interface PerfilAcesso { key: string; label: string; }
export const PERFIS_ACESSO: PerfilAcesso[] = [
  { key: "TENANT_ADMIN", label: "Administrador da Franquia" },
  { key: "MANAGER", label: "Gestor" },
  { key: "SUPPORT_ADMIN", label: "Suporte (Matriz)" },
  { key: "FINANCIAL_ADMIN", label: "Financeiro (Matriz)" },
  { key: "AUDITOR_ADMIN", label: "Auditor (Matriz)" },
  { key: "COLABORADOR", label: "Colaborador" },
];

/* ─── Departamentos ──────────────────────────────────────────────────────── */

export interface Departamento {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  gestorResponsavelId?: string | null;
  criadoEm: string;
}

export const departamentosService = {
  async list(tenantId?: string): Promise<Departamento[]> {
    const { data } = await api.get("/hr/departamentos", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async create(payload: Omit<Departamento, "id" | "criadoEm">, _autor = "Sistema"): Promise<Departamento> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/hr/departamentos", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<Departamento>, _autor = "Sistema"): Promise<Departamento | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/hr/departamentos/${id}`, body);
    return data.data;
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/hr/departamentos/${id}`);
  },
};

/* ─── Funções e Cargos ───────────────────────────────────────────────────── */

export const NIVEIS_HIERARQUICOS = ["Diretoria", "Gerência", "Supervisão", "Operacional", "Estagiário"] as const;
export type NivelHierarquico = typeof NIVEIS_HIERARQUICOS[number];

export interface Funcao {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  departamentoId: string | null;
  nivelHierarquico: NivelHierarquico;
  permissoesPadrao: PermissoesState;
  criadoEm: string;
}

export const funcoesService = {
  async list(tenantId?: string): Promise<Funcao[]> {
    const { data } = await api.get("/hr/funcoes", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async create(payload: Omit<Funcao, "id" | "criadoEm">, _autor = "Sistema"): Promise<Funcao> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/hr/funcoes", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<Funcao>, _autor = "Sistema"): Promise<Funcao | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/hr/funcoes/${id}`, body);
    return data.data;
  },
  async duplicar(id: string, _autor = "Sistema"): Promise<Funcao | null> {
    const { data } = await api.post(`/hr/funcoes/${id}/duplicate`);
    return data.data;
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/hr/funcoes/${id}`);
  },
};

/* ─── Funcionários ───────────────────────────────────────────────────────── */

export type SexoFuncionario = "MASCULINO" | "FEMININO" | "OUTRO";
export type EstadoCivil = "SOLTEIRO" | "CASADO" | "DIVORCIADO" | "VIUVO" | "UNIAO_ESTAVEL";
export type TipoVinculo = "CLT" | "PJ" | "TERCEIRIZADO" | "ESTAGIO" | "TEMPORARIO";
export type StatusFuncionario = "ATIVO" | "INATIVO" | "AFASTADO";
export type StatusAcesso = "CONVITE_ENVIADO" | "AGUARDANDO_PRIMEIRO_ACESSO" | "ATIVO" | "BLOQUEADO" | "INATIVO";

export interface Funcionario {
  id: string;
  tenantId: string;
  foto?: string | null;

  nome: string;
  cpf: string;
  rg?: string;
  dataNascimento?: string | null;
  sexo?: SexoFuncionario | null;
  estadoCivil?: EstadoCivil | null;

  telefone?: string;
  celular?: string;
  whatsapp?: string;
  email: string;

  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;

  matricula: string;
  dataAdmissao: string;
  departamentoId: string | null;
  funcaoId: string | null;
  cargo?: string;
  gestorResponsavelId?: string | null;
  tipoVinculo: TipoVinculo;
  status: StatusFuncionario;

  possuiAcesso: boolean;
  emailAcesso?: string;
  login?: string;
  perfilAcesso?: string | null;
  statusAcesso: StatusAcesso;
  ultimoAcesso?: string | null;
  senhaTemporaria?: string | null;

  permissoes: PermissoesState;

  criadoEm: string;
}

// Datas (date columns do Postgres) já vêm como "YYYY-MM-DD" da API, mas normaliza
// por segurança caso algum dia venham como timestamp completo. senhaGerada (nome
// real da API) é mapeado pra senhaTemporaria — nome que o Formulario.tsx já lê.
function normalizarFuncionario(raw: any): Funcionario {
  return {
    ...raw,
    dataNascimento: raw.dataNascimento ? String(raw.dataNascimento).slice(0, 10) : raw.dataNascimento,
    dataAdmissao: raw.dataAdmissao ? String(raw.dataAdmissao).slice(0, 10) : raw.dataAdmissao,
    senhaTemporaria: raw.senhaGerada ?? null,
  };
}

export const funcionariosService = {
  async list(tenantId?: string): Promise<Funcionario[]> {
    const { data } = await api.get("/hr/funcionarios", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarFuncionario);
  },
  async get(id: string): Promise<Funcionario | null> {
    try {
      const { data } = await api.get(`/hr/funcionarios/${id}`);
      return normalizarFuncionario(data.data);
    } catch {
      return null;
    }
  },
  async create(payload: Omit<Funcionario, "id" | "criadoEm" | "statusAcesso" | "senhaTemporaria"> & { statusAcesso?: StatusAcesso; senhaManual?: string }, _autor = "Sistema"): Promise<Funcionario> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/hr/funcionarios", body, tenantId ? { params: { tenantId } } : undefined);
    return normalizarFuncionario(data.data);
  },
  async update(id: string, payload: Partial<Funcionario>, _autor = "Sistema"): Promise<Funcionario | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/hr/funcionarios/${id}`, body);
    return normalizarFuncionario(data.data);
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/hr/funcionarios/${id}`);
  },
  async bloquear(id: string, _autor = "Sistema"): Promise<Funcionario | null> {
    const { data } = await api.post(`/hr/funcionarios/${id}/bloquear`);
    return normalizarFuncionario(data.data);
  },
  async desbloquear(id: string, _autor = "Sistema"): Promise<Funcionario | null> {
    const { data } = await api.post(`/hr/funcionarios/${id}/desbloquear`);
    return normalizarFuncionario(data.data);
  },
  async resetarSenha(id: string, _autor = "Sistema"): Promise<Funcionario | null> {
    const { data } = await api.post(`/hr/funcionarios/${id}/resetar-senha`);
    return normalizarFuncionario(data.data);
  },
  async reenviarCredenciais(id: string, _autor = "Sistema"): Promise<Funcionario | null> {
    const { data } = await api.post(`/hr/funcionarios/${id}/reenviar-credenciais`);
    return normalizarFuncionario(data.data);
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */
// Continua local: políticas de senha/sessão/2FA/tentativas de login não têm
// infraestrutura de enforcement configurável por tenant no backend hoje — ligar
// isso de verdade exigiria mudanças na autenticação em si (fora do escopo de RH).

export interface ConfiguracoesRH {
  forcarTrocaSenhaPrimeiroAcesso: boolean;
  autenticacaoDoisFatores: boolean;
  tempoSessaoMinutos: number;
  politicaSenha: "SIMPLES" | "MEDIA" | "FORTE";
  permitirMultiplosLogins: boolean;
  bloqueioAutomatico: boolean;
  tentativasLogin: number;
  enviarCredenciaisPorEmail: boolean;
  notificarBloqueios: boolean;
  notificarAlteracoesPermissoes: boolean;
}

const DEFAULT_CONFIG_RH: ConfiguracoesRH = {
  forcarTrocaSenhaPrimeiroAcesso: true,
  autenticacaoDoisFatores: false,
  tempoSessaoMinutos: 60,
  politicaSenha: "MEDIA",
  permitirMultiplosLogins: false,
  bloqueioAutomatico: true,
  tentativasLogin: 5,
  enviarCredenciaisPorEmail: true,
  notificarBloqueios: true,
  notificarAlteracoesPermissoes: true,
};

const KEY_CONFIG_RH = "techdriver-rh-configuracoes";

export const configuracoesRHService = {
  async get(): Promise<ConfiguracoesRH> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG_RH);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG_RH, JSON.stringify(DEFAULT_CONFIG_RH));
      return DEFAULT_CONFIG_RH;
    }
    try {
      return { ...DEFAULT_CONFIG_RH, ...JSON.parse(raw) } as ConfiguracoesRH;
    } catch {
      return DEFAULT_CONFIG_RH;
    }
  },
  async update(payload: Partial<ConfiguracoesRH>): Promise<ConfiguracoesRH> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG_RH, JSON.stringify(atualizado));
    return atualizado;
  },
};
