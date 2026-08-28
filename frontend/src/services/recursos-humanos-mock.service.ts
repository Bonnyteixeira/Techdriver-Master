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
import { MODULOS_E_ITENS, slugAcao } from "../lib/modulosPermissao";

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Permissões: estrutura dos módulos do sistema ──────────────────────── */
// Puramente client-side (taxonomia de módulos/itens usada pelo formulário de
// permissões). A LISTA agora vem de lib/modulosPermissao.ts (fonte única — a
// mesma do wizard de franquias e da Sidebar). Só o SHAPE do estado de
// permissões difere aqui: pra um funcionário é `{ [modulo]: { [acao]: bool } }`
// (sem `habilitado` — a franquia já tem o módulo; a questão é o que a pessoa
// pode fazer), não o `{ habilitado, itens }` da liberação por tenant.

export interface AcaoPermissao { key: string; label: string; }
export interface ModuloPermissao { key: string; label: string; acoes: AcaoPermissao[]; }
export type PermissoesState = Record<string, Record<string, boolean>>;

const slug = slugAcao;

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
