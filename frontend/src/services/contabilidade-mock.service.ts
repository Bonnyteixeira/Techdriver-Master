// Módulo Contabilidade: escritórios contábeis, usuários contábeis, documentos
// fiscais, obrigações fiscais e folha de pagamento — real (backend/src/accounting).
// "Acesso ao Sistema" de um escritório cria um usuário de login de verdade
// (backend/src/users) quando possuiAcesso=true, mesmo padrão de Recursos Humanos.
// Cada escritório é uma linha independente por tenant (tenantId) — um escritório
// que atende várias franquias vira uma linha por franquia, cada uma cadastrada e
// liberada pelo seu próprio tenant, e não um array multi-tenant.
//
// A árvore de permissões e os tipos de PermissoesState são reaproveitados
// diretamente do módulo Recursos Humanos — é a mesma estrutura de módulos do
// sistema, não faz sentido duplicar.
import api from "./api";
import { settingsService } from "./settings.service";
import { PermissoesState, permissoesVazias } from "./recursos-humanos-mock.service";

/* ─── Escritórios Contábeis ──────────────────────────────────────────────── */

export type StatusEscritorio = "ATIVO" | "INATIVO";
export type StatusAcessoContabil = "CONVITE_ENVIADO" | "AGUARDANDO_PRIMEIRO_ACESSO" | "ATIVO" | "BLOQUEADO" | "INATIVO";

export interface EscritorioContabil {
  id: string;
  tenantId: string | null;

  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual?: string;
  inscricaoMunicipal?: string;
  dataFundacao?: string | null;

  telefoneComercial: string;
  whatsapp: string;
  emailPrincipal: string;

  cep?: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;

  responsavelNome: string;
  responsavelCpf: string;
  responsavelCrc: string;
  responsavelTelefone: string;
  responsavelWhatsapp: string;
  responsavelEmail: string;

  possuiAcesso: boolean;
  emailAcesso?: string;
  login?: string;
  perfilAcesso?: string | null;
  statusAcesso: StatusAcessoContabil;
  senhaTemporaria?: string | null;

  permissoes: PermissoesState;
  status: StatusEscritorio;
  criadoEm: string;
}

// dataFundacao (date column do Postgres) já vem como "YYYY-MM-DD", mas normaliza
// por segurança caso algum dia venha como timestamp completo. senhaGerada (nome
// real da API) é mapeado pra senhaTemporaria — nome que o Formulario.tsx já lê.
function normalizarEscritorio(raw: any): EscritorioContabil {
  return {
    ...raw,
    dataFundacao: raw.dataFundacao ? String(raw.dataFundacao).slice(0, 10) : raw.dataFundacao,
    senhaTemporaria: raw.senhaGerada ?? null,
  };
}

export const escritoriosContabeisService = {
  async list(tenantId?: string): Promise<EscritorioContabil[]> {
    const { data } = await api.get("/accounting/escritorios", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarEscritorio);
  },
  async get(id: string): Promise<EscritorioContabil | null> {
    try {
      const { data } = await api.get(`/accounting/escritorios/${id}`);
      return normalizarEscritorio(data.data);
    } catch {
      return null;
    }
  },
  async create(payload: Omit<EscritorioContabil, "id" | "criadoEm" | "statusAcesso" | "senhaTemporaria"> & { senhaManual?: string }, _autor = "Sistema"): Promise<EscritorioContabil> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/accounting/escritorios", body, tenantId ? { params: { tenantId } } : undefined);
    return normalizarEscritorio(data.data);
  },
  async update(id: string, payload: Partial<EscritorioContabil>, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/accounting/escritorios/${id}`, body);
    return normalizarEscritorio(data.data);
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/accounting/escritorios/${id}`);
  },
  async ativar(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/ativar`);
    return normalizarEscritorio(data.data);
  },
  async desativar(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/desativar`);
    return normalizarEscritorio(data.data);
  },
  async bloquear(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/bloquear`);
    return normalizarEscritorio(data.data);
  },
  async desbloquear(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/desbloquear`);
    return normalizarEscritorio(data.data);
  },
  async resetarSenha(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/resetar-senha`);
    return normalizarEscritorio(data.data);
  },
  async reenviarCredenciais(id: string, _autor = "Sistema"): Promise<EscritorioContabil | null> {
    const { data } = await api.post(`/accounting/escritorios/${id}/reenviar-credenciais`);
    return normalizarEscritorio(data.data);
  },
};

/* ─── GATE 7.2/7.3 · Convites e Solicitações (lado da FRANQUIA) ──────────── */

export interface ConviteContabil {
  id: string;
  cnpjNormalizado: string;
  emailConvidado: string;
  razaoSocialSugerida: string | null;
  status: "PENDENTE" | "ACEITO" | "RECUSADO" | "EXPIRADO" | "CANCELADO";
  expiraEm: string;
  aceitoEm: string | null;
  criadoEm: string;
}

export const convitesContabeisService = {
  async list(tenantId?: string): Promise<ConviteContabil[]> {
    const { data } = await api.get("/accounting/convites", tenantId ? { params: { tenantId } } : undefined);
    return (data.data ?? []) as ConviteContabil[];
  },
  async criar(
    body: { cnpj: string; emailConvidado: string; razaoSocial?: string; permissoes?: Record<string, Record<string, boolean>>; validadeDias?: number },
    tenantId?: string,
  ): Promise<{ token: string } & ConviteContabil> {
    const { data } = await api.post("/accounting/convites", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async cancelar(id: string, tenantId?: string): Promise<void> {
    await api.delete(`/accounting/convites/${id}`, tenantId ? { params: { tenantId } } : undefined);
  },
};

export interface SolicitacaoContabil {
  id: string;
  assunto: string;
  descricao: string;
  periodo: string | null;
  prioridade: string;
  status: "OPEN" | "IN_PROGRESS" | "WAITING_FRANCHISE" | "ANSWERED" | "COMPLETED" | "CANCELLED";
  criadoEm: string;
  respondidoEm: string | null;
  historico: Array<{ em: string; autorTipo: string; texto: string; statusApos: string }>;
}

export const solicitacoesContabeisService = {
  async list(tenantId?: string, status?: string): Promise<SolicitacaoContabil[]> {
    const { data } = await api.get("/accounting/solicitacoes", { params: { ...(tenantId ? { tenantId } : {}), ...(status ? { status } : {}) } });
    return (data.data ?? []) as SolicitacaoContabil[];
  },
  async responder(id: string, body: { texto: string; status?: string }, tenantId?: string): Promise<SolicitacaoContabil> {
    const { data } = await api.post(`/accounting/solicitacoes/${id}/responder`, body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
};

/* ─── Usuários Contábeis (equipe de um escritório, sem login próprio) ────── */

export type StatusUsuarioContabil = "ATIVO" | "INATIVO";

export interface UsuarioContabil {
  id: string;
  tenantId: string | null;
  escritorioId: string;
  nome: string;
  cargo?: string;
  email: string;
  telefone?: string;
  status: StatusUsuarioContabil;
  criadoEm: string;
}

export const usuariosContabeisService = {
  async list(tenantId?: string): Promise<UsuarioContabil[]> {
    const { data } = await api.get("/accounting/usuarios", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async create(payload: Omit<UsuarioContabil, "id" | "criadoEm">, _autor = "Sistema", _escritorioNome = ""): Promise<UsuarioContabil> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/accounting/usuarios", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<UsuarioContabil>, _autor = "Sistema", _escritorioNome = ""): Promise<UsuarioContabil | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/accounting/usuarios/${id}`, body);
    return data.data;
  },
  async remove(id: string, _autor = "Sistema", _escritorioNome = ""): Promise<void> {
    await api.delete(`/accounting/usuarios/${id}`);
  },
};

/* ─── Documentos Contábeis ───────────────────────────────────────────────── */

export const CATEGORIAS_DOCUMENTO = ["Notas Fiscais", "Folha de Pagamento", "Guias", "Contratos", "Impostos", "Certidões", "Balancetes", "Outros"] as const;
/** Texto livre — o usuário pode criar categorias novas além das sugeridas acima. */
export type CategoriaDocumento = string;
export type StatusDocumento = "PENDENTE" | "ENVIADO" | "PROCESSADO";
export const EXTENSOES_PERMITIDAS = [".pdf", ".xml", ".xlsx", ".csv", ".docx", ".zip"];

export interface DocumentoContabil {
  id: string;
  tenantId: string | null;
  nome: string;
  categoria: CategoriaDocumento;
  arquivo: string;
  tipoArquivo: string;
  tamanhoBytes: number;
  autor: string;
  franquiaNome: string;
  status: StatusDocumento;
  criadoEm: string;
}

export const documentosContabeisService = {
  async list(tenantId?: string): Promise<DocumentoContabil[]> {
    const { data } = await api.get("/accounting/documentos", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async upload(payload: Omit<DocumentoContabil, "id" | "criadoEm" | "status">, _autor = "Sistema"): Promise<DocumentoContabil> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/accounting/documentos", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/accounting/documentos/${id}`);
  },
};

/* ─── Obrigações Fiscais ─────────────────────────────────────────────────── */

export const NOMES_OBRIGACAO = ["DAS", "FGTS", "INSS", "Pró-Labore", "Simples Nacional", "Outra"] as const;
export type StatusObrigacao = "PENDENTE" | "PAGA" | "ATRASADA";

export interface ObrigacaoFiscal {
  id: string;
  tenantId: string | null;
  nome: string;
  competencia: string;
  vencimento: string;
  status: StatusObrigacao;
  responsavel?: string;
  criadoEm: string;
}

function normalizarObrigacao(raw: any): ObrigacaoFiscal {
  return { ...raw, vencimento: raw.vencimento ? String(raw.vencimento).slice(0, 10) : raw.vencimento };
}

export const obrigacoesFiscaisService = {
  async list(tenantId?: string): Promise<ObrigacaoFiscal[]> {
    const { data } = await api.get("/accounting/obrigacoes-fiscais", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarObrigacao);
  },
  async create(payload: Omit<ObrigacaoFiscal, "id" | "criadoEm">, _autor = "Sistema"): Promise<ObrigacaoFiscal> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/accounting/obrigacoes-fiscais", body, tenantId ? { params: { tenantId } } : undefined);
    return normalizarObrigacao(data.data);
  },
  async update(id: string, payload: Partial<ObrigacaoFiscal>, _autor = "Sistema"): Promise<ObrigacaoFiscal | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/accounting/obrigacoes-fiscais/${id}`, body);
    return normalizarObrigacao(data.data);
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/accounting/obrigacoes-fiscais/${id}`);
  },
};

/* ─── Folha de Pagamento ─────────────────────────────────────────────────── */

export type StatusFolha = "PENDENTE" | "PROCESSADA" | "PAGA";

export interface LancamentoFolha {
  id: string;
  tenantId: string | null;
  funcionarioId: string;
  funcionarioNome: string;
  competencia: string;
  salarioBase: number;
  descontoInss: number;
  descontoIrrf: number;
  outrosDescontos: number;
  valeTransporte: number;
  valeRefeicao: number;
  outrosBeneficios: number;
  valorLiquido: number;
  status: StatusFolha;
  dataPagamento?: string | null;
  observacoes?: string;
  criadoEm: string;
}

// Colunas DECIMAL/DATE do Postgres voltam como string via TypeORM — normaliza os
// campos numéricos para number e a data para "YYYY-MM-DD".
function normalizarLancamento(raw: any): LancamentoFolha {
  return {
    ...raw,
    salarioBase: Number(raw.salarioBase),
    descontoInss: Number(raw.descontoInss),
    descontoIrrf: Number(raw.descontoIrrf),
    outrosDescontos: Number(raw.outrosDescontos),
    valeTransporte: Number(raw.valeTransporte),
    valeRefeicao: Number(raw.valeRefeicao),
    outrosBeneficios: Number(raw.outrosBeneficios),
    valorLiquido: Number(raw.valorLiquido),
    dataPagamento: raw.dataPagamento ? String(raw.dataPagamento).slice(0, 10) : raw.dataPagamento,
  };
}

export const folhaPagamentoService = {
  async list(tenantId?: string): Promise<LancamentoFolha[]> {
    const { data } = await api.get("/accounting/folha-pagamento", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarLancamento);
  },
  async create(payload: Omit<LancamentoFolha, "id" | "criadoEm" | "funcionarioNome" | "valorLiquido" | "status"> & { status?: StatusFolha }, _autor = "Sistema"): Promise<LancamentoFolha> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/accounting/folha-pagamento", body, tenantId ? { params: { tenantId } } : undefined);
    return normalizarLancamento(data.data);
  },
  async update(id: string, payload: Partial<Omit<LancamentoFolha, "funcionarioNome" | "valorLiquido">>, _autor = "Sistema"): Promise<LancamentoFolha | null> {
    const { tenantId: _tenantId, ...body } = payload;
    const { data } = await api.patch(`/accounting/folha-pagamento/${id}`, body);
    return normalizarLancamento(data.data);
  },
  async remove(id: string, _autor = "Sistema"): Promise<void> {
    await api.delete(`/accounting/folha-pagamento/${id}`);
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */
// Continua local: políticas de senha/sessão/2FA e as integrações fiscais (Receita
// Federal/eSocial/Sefaz/Prefeituras) não têm infraestrutura de enforcement real
// hoje — ligar isso de verdade é um projeto à parte (fora do escopo deste módulo).

export interface ConfiguracoesContabilidade {
  forcarTrocaSenhaPrimeiroAcesso: boolean;
  autenticacaoDoisFatores: boolean;
  tempoSessaoMinutos: number;
  enviarCredenciaisPorEmail: boolean;
  alertasObrigacoes: boolean;
  documentosPendentesNotif: boolean;
  integracaoReceitaFederal: boolean;
  integracaoESocial: boolean;
  integracaoSefaz: boolean;
  integracaoPrefeituras: boolean;
}

const DEFAULT_CONFIG_CONTAB: ConfiguracoesContabilidade = {
  forcarTrocaSenhaPrimeiroAcesso: true,
  autenticacaoDoisFatores: false,
  tempoSessaoMinutos: 60,
  enviarCredenciaisPorEmail: true,
  alertasObrigacoes: true,
  documentosPendentesNotif: true,
  integracaoReceitaFederal: false,
  integracaoESocial: false,
  integracaoSefaz: false,
  integracaoPrefeituras: false,
};

// GATE 7.2 · CTB-008 — a configuração do Portal Contábil deixou de morar no
// localStorage (fonte de verdade proibida para dado de negócio). Agora persiste
// no backend via `settings` (tabela tenant-scoped, autorizada e auditada por
// PUT /settings), mesmo padrão de pagamentos/motoristas/passageiros/integrações.
const KEY_CONFIG_CONTAB = "PORTAL_CONTABIL_CONFIG";

export const configuracoesContabilidadeService = {
  async get(): Promise<ConfiguracoesContabilidade> {
    const all = await settingsService.getAll();
    const raw = all[KEY_CONFIG_CONTAB];
    if (!raw) return DEFAULT_CONFIG_CONTAB;
    try {
      return { ...DEFAULT_CONFIG_CONTAB, ...JSON.parse(raw) } as ConfiguracoesContabilidade;
    } catch {
      return DEFAULT_CONFIG_CONTAB;
    }
  },
  async update(payload: Partial<ConfiguracoesContabilidade>): Promise<ConfiguracoesContabilidade> {
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    await settingsService.update({ [KEY_CONFIG_CONTAB]: JSON.stringify(atualizado) });
    return atualizado;
  },
};

export { permissoesVazias };
export type { PermissoesState };
