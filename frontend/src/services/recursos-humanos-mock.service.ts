// Módulo Recursos Humanos: gestão de colaboradores, departamentos, funções e
// controle de acessos/permissões da plataforma. Não existe um conceito de RH
// nem de permissão granular no backend (RBAC atual é só o enum Role) — tudo
// aqui é local/localStorage, mesmo padrão já usado em Central de Atendimento,
// Diárias (Financeiro) e Boletos (Pagamentos).

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readList<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try { return JSON.parse(raw) as T[]; } catch { return []; }
}

function writeList<T>(key: string, list: T[]): void {
  localStorage.setItem(key, JSON.stringify(list));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

function hashSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/* ─── Permissões: estrutura dos módulos do sistema ──────────────────────── */

export interface AcaoPermissao { key: string; label: string; }
export interface ModuloPermissao { key: string; label: string; acoes: AcaoPermissao[]; }
export type PermissoesState = Record<string, Record<string, boolean>>;

const CRUD_PADRAO: AcaoPermissao[] = [
  { key: "visualizar", label: "Visualizar" },
  { key: "criar", label: "Criar" },
  { key: "editar", label: "Editar" },
  { key: "excluir", label: "Excluir" },
  { key: "exportar", label: "Exportar" },
];

export const MODULOS_PERMISSAO: ModuloPermissao[] = [
  { key: "dashboard", label: "Dashboard", acoes: [{ key: "visualizar", label: "Visualizar" }] },
  { key: "franquias", label: "Franquias", acoes: CRUD_PADRAO },
  { key: "categorias", label: "Categorias", acoes: CRUD_PADRAO },
  { key: "tarifas-dinamicas", label: "Tarifas Dinâmicas", acoes: CRUD_PADRAO },
  { key: "mapa-calor", label: "Mapa de Calor", acoes: [{ key: "visualizar", label: "Visualizar" }, { key: "configurar", label: "Configurar" }] },
  {
    key: "motoristas", label: "Motoristas", acoes: [
      { key: "visualizar", label: "Visualizar" }, { key: "criar", label: "Criar" }, { key: "editar", label: "Editar" },
      { key: "excluir", label: "Excluir" }, { key: "aprovar", label: "Aprovar Cadastro" }, { key: "bloquear", label: "Bloquear Motorista" },
      { key: "exportar", label: "Exportar" },
    ],
  },
  { key: "passageiros", label: "Passageiros", acoes: CRUD_PADRAO },
  { key: "veiculos", label: "Veículos", acoes: CRUD_PADRAO },
  {
    key: "corridas", label: "Corridas", acoes: [
      { key: "visualizar", label: "Visualizar" }, { key: "criar", label: "Criar" }, { key: "editar", label: "Editar" },
      { key: "cancelar", label: "Cancelar" }, { key: "reatribuir", label: "Reatribuir" }, { key: "exportar", label: "Exportar" },
    ],
  },
  { key: "central-operacional-live", label: "Central Operacional Live", acoes: [{ key: "visualizar", label: "Visualizar" }] },
  {
    key: "financeiro", label: "Financeiro", acoes: [
      { key: "dashboard", label: "Dashboard" }, { key: "receitas", label: "Receitas" }, { key: "assinaturas", label: "Assinaturas" },
      { key: "royalties", label: "Royalties" }, { key: "repasses", label: "Repasses" }, { key: "fluxo-caixa", label: "Fluxo de Caixa" },
    ],
  },
  { key: "pagamentos", label: "Pagamentos", acoes: CRUD_PADRAO },
  { key: "central-atendimento", label: "Central de Atendimento", acoes: CRUD_PADRAO },
  { key: "central-comunicacao", label: "Central de Comunicação", acoes: CRUD_PADRAO },
  { key: "recursos-humanos", label: "Recursos Humanos", acoes: CRUD_PADRAO },
  {
    key: "plataforma-integracoes", label: "Plataforma & Integrações", acoes: [
      { key: "dashboard", label: "Dashboard" },
      { key: "aplicativo-mobile", label: "Aplicativo Mobile" },
      { key: "google-maps", label: "Google Maps" },
      { key: "whatsapp", label: "WhatsApp" },
      { key: "gateways-pagamento", label: "Gateways de Pagamento" },
      { key: "roteamento-financeiro", label: "Roteamento Financeiro" },
      { key: "inteligencia-artificial", label: "Inteligência Artificial" },
      { key: "white-label", label: "White Label" },
      { key: "monitoramento", label: "Monitoramento" },
      { key: "auditoria", label: "Auditoria" },
    ],
  },
];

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

export interface PerfilAcesso { key: string; label: string; }
export const PERFIS_ACESSO: PerfilAcesso[] = [
  { key: "TENANT_ADMIN", label: "Administrador da Franquia" },
  { key: "MANAGER", label: "Gestor" },
  { key: "SUPPORT_ADMIN", label: "Suporte" },
  { key: "FINANCIAL_ADMIN", label: "Financeiro" },
  { key: "AUDITOR_ADMIN", label: "Auditor" },
  { key: "COLABORADOR", label: "Colaborador" },
];

/* ─── Auditoria (log global de ações do módulo) ─────────────────────────── */

export interface LogAuditoria {
  id: string;
  tenantId: string;
  dataHora: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
}

const KEY_AUDITORIA = "techdriver-rh-auditoria";

function registrarAuditoria(entry: Omit<LogAuditoria, "id" | "dataHora">): void {
  const novo: LogAuditoria = { ...entry, id: genId("audit"), dataHora: new Date().toISOString() };
  const all = readList<LogAuditoria>(KEY_AUDITORIA);
  all.unshift(novo);
  writeList(KEY_AUDITORIA, all.slice(0, 500));
}

export const auditoriaService = {
  async list(tenantId?: string): Promise<LogAuditoria[]> {
    await delay();
    const all = readList<LogAuditoria>(KEY_AUDITORIA);
    return (tenantId ? all.filter((a) => a.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
};

/* ─── Departamentos ──────────────────────────────────────────────────────── */

export interface Departamento {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  gestorResponsavelId?: string | null;
  criadoEm: string;
}

const KEY_DEPARTAMENTOS = "techdriver-rh-departamentos";

export const departamentosService = {
  async list(tenantId?: string): Promise<Departamento[]> {
    await delay();
    const all = readList<Departamento>(KEY_DEPARTAMENTOS);
    return tenantId ? all.filter((d) => d.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Departamento, "id" | "criadoEm">, autor = "Sistema"): Promise<Departamento> {
    await delay();
    const novo: Departamento = { ...payload, id: genId("depto"), criadoEm: new Date().toISOString() };
    const all = readList<Departamento>(KEY_DEPARTAMENTOS);
    all.unshift(novo);
    writeList(KEY_DEPARTAMENTOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: `Cadastrou o departamento "${novo.nome}"`, modulo: "Departamentos", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Departamento>, autor = "Sistema"): Promise<Departamento | null> {
    await delay();
    const all = readList<Departamento>(KEY_DEPARTAMENTOS);
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_DEPARTAMENTOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Atualizou o departamento "${all[idx].nome}"`, modulo: "Departamentos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Departamento>(KEY_DEPARTAMENTOS);
    const alvo = all.find((d) => d.id === id);
    writeList(KEY_DEPARTAMENTOS, all.filter((d) => d.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: `Excluiu o departamento "${alvo.nome}"`, modulo: "Departamentos", registroAfetado: alvo.nome });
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

const KEY_FUNCOES = "techdriver-rh-funcoes";

export const funcoesService = {
  async list(tenantId?: string): Promise<Funcao[]> {
    await delay();
    const all = readList<Funcao>(KEY_FUNCOES);
    return tenantId ? all.filter((f) => f.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Funcao, "id" | "criadoEm">, autor = "Sistema"): Promise<Funcao> {
    await delay();
    const novo: Funcao = { ...payload, id: genId("funcao"), criadoEm: new Date().toISOString() };
    const all = readList<Funcao>(KEY_FUNCOES);
    all.unshift(novo);
    writeList(KEY_FUNCOES, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: `Cadastrou a função "${novo.nome}"`, modulo: "Funções e Cargos", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Funcao>, autor = "Sistema"): Promise<Funcao | null> {
    await delay();
    const all = readList<Funcao>(KEY_FUNCOES);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_FUNCOES, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Atualizou a função "${all[idx].nome}"`, modulo: "Funções e Cargos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async duplicar(id: string, autor = "Sistema"): Promise<Funcao | null> {
    await delay();
    const all = readList<Funcao>(KEY_FUNCOES);
    const origem = all.find((f) => f.id === id);
    if (!origem) return null;
    const copia: Funcao = { ...origem, id: genId("funcao"), nome: `${origem.nome} (Cópia)`, criadoEm: new Date().toISOString(), permissoesPadrao: clonarPermissoes(origem.permissoesPadrao) };
    all.unshift(copia);
    writeList(KEY_FUNCOES, all);
    registrarAuditoria({ tenantId: copia.tenantId, autor, acao: `Duplicou a função "${origem.nome}"`, modulo: "Funções e Cargos", registroAfetado: copia.nome });
    return copia;
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Funcao>(KEY_FUNCOES);
    const alvo = all.find((f) => f.id === id);
    writeList(KEY_FUNCOES, all.filter((f) => f.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: `Excluiu a função "${alvo.nome}"`, modulo: "Funções e Cargos", registroAfetado: alvo.nome });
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

const KEY_FUNCIONARIOS = "techdriver-rh-funcionarios";

function gerarSenhaTemporaria(): string {
  return `Td${Math.random().toString(36).slice(2, 6)}${Math.floor(Math.random() * 90 + 10)}!`;
}

export const funcionariosService = {
  async list(tenantId?: string): Promise<Funcionario[]> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    return tenantId ? all.filter((f) => f.tenantId === tenantId) : all;
  },
  async get(id: string): Promise<Funcionario | null> {
    await delay();
    return readList<Funcionario>(KEY_FUNCIONARIOS).find((f) => f.id === id) ?? null;
  },
  async create(payload: Omit<Funcionario, "id" | "criadoEm" | "statusAcesso" | "senhaTemporaria"> & { statusAcesso?: StatusAcesso }, autor = "Sistema"): Promise<Funcionario> {
    await delay();
    const senhaTemporaria = payload.possuiAcesso ? gerarSenhaTemporaria() : null;
    const novo: Funcionario = {
      ...payload,
      id: genId("func"),
      criadoEm: new Date().toISOString(),
      statusAcesso: payload.possuiAcesso ? "CONVITE_ENVIADO" : "INATIVO",
      senhaTemporaria,
    };
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    all.unshift(novo);
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: `Cadastrou o funcionário "${novo.nome}"`, modulo: "Funcionários", registroAfetado: novo.nome });
    if (novo.possuiAcesso) {
      registrarAuditoria({ tenantId: novo.tenantId, autor, acao: `Criou acesso ao sistema e enviou credenciais para "${novo.nome}"`, modulo: "Funcionários", registroAfetado: novo.nome });
    }
    return novo;
  },
  async update(id: string, payload: Partial<Funcionario>, autor = "Sistema"): Promise<Funcionario | null> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const antes = all[idx];
    const permissoesAlteradas = payload.permissoes && JSON.stringify(payload.permissoes) !== JSON.stringify(antes.permissoes);
    all[idx] = { ...antes, ...payload };
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Atualizou os dados do funcionário "${all[idx].nome}"`, modulo: "Funcionários", registroAfetado: all[idx].nome });
    if (permissoesAlteradas) {
      registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Alterou as permissões de "${all[idx].nome}"`, modulo: "Permissões", registroAfetado: all[idx].nome });
    }
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const alvo = all.find((f) => f.id === id);
    writeList(KEY_FUNCIONARIOS, all.filter((f) => f.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: `Excluiu o funcionário "${alvo.nome}"`, modulo: "Funcionários", registroAfetado: alvo.nome });
  },
  async bloquear(id: string, autor = "Sistema"): Promise<Funcionario | null> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], statusAcesso: "BLOQUEADO" };
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Bloqueou o acesso de "${all[idx].nome}"`, modulo: "Controle de Acessos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async desbloquear(id: string, autor = "Sistema"): Promise<Funcionario | null> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], statusAcesso: "ATIVO" };
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Desbloqueou o acesso de "${all[idx].nome}"`, modulo: "Controle de Acessos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async resetarSenha(id: string, autor = "Sistema"): Promise<Funcionario | null> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], senhaTemporaria: gerarSenhaTemporaria(), statusAcesso: "AGUARDANDO_PRIMEIRO_ACESSO" };
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Resetou a senha de "${all[idx].nome}"`, modulo: "Controle de Acessos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async reenviarCredenciais(id: string, autor = "Sistema"): Promise<Funcionario | null> {
    await delay();
    const all = readList<Funcionario>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Reenviou credenciais de acesso para "${all[idx].nome}"`, modulo: "Controle de Acessos", registroAfetado: all[idx].nome });
    return all[idx];
  },
};

/* ─── Controle de Acessos (sessões) ──────────────────────────────────────── */
// Derivado dos funcionários com acesso ao sistema — dados determinísticos
// (mesmo id gera sempre o mesmo resultado), sem depender de uma lista própria
// em localStorage, mesmo padrão de `gerarDiarias` em financeiro-mock.service.

export type StatusSessao = "ONLINE" | "OFFLINE" | "BLOQUEADO";

export interface SessaoAcesso {
  id: string;
  tenantId: string;
  funcionarioId: string;
  funcionarioNome: string;
  ip: string;
  dispositivo: string;
  dataHora: string;
  status: StatusSessao;
}

const DISPOSITIVOS_MOCK = ["Windows · Chrome", "macOS · Safari", "Android · App", "iOS · App", "Windows · Edge", "Linux · Firefox"];

export function gerarSessoesAcesso(funcionarios: Funcionario[]): SessaoAcesso[] {
  return funcionarios
    .filter((f) => f.possuiAcesso)
    .map((f) => {
      const seed = hashSeed(f.id);
      const bloqueado = f.statusAcesso === "BLOQUEADO";
      const online = !bloqueado && seed % 3 === 0;
      const horasAtras = seed % 72;
      const dataHora = new Date(Date.now() - horasAtras * 3600 * 1000).toISOString();
      return {
        id: `sessao-${f.id}`,
        tenantId: f.tenantId,
        funcionarioId: f.id,
        funcionarioNome: f.nome,
        ip: `${10 + (seed % 200)}.${(seed >> 3) % 255}.${(seed >> 5) % 255}.${(seed >> 7) % 255}`,
        dispositivo: DISPOSITIVOS_MOCK[seed % DISPOSITIVOS_MOCK.length],
        dataHora,
        status: bloqueado ? "BLOQUEADO" : online ? "ONLINE" : "OFFLINE",
      };
    });
}

/* ─── Configurações do módulo ────────────────────────────────────────────── */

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
