// Dados auxiliares do módulo Passageiros sem suporte no backend ainda
// (fila de aprovação de cadastro, disciplina, avaliações recebidas de
// motoristas, cupons vinculados, histórico de atividades e configurações).
// Mesmo padrão local/localStorage já usado em Cercas Geográficas e Motoristas.

export type StatusAprovacao = "PENDENTE" | "APROVADO" | "REPROVADO";

export interface AprovacaoPassageiro {
  passageiroId: string;
  status: StatusAprovacao;
  motivoReprovacao?: string;
  decididoEm?: string;
}

export type TipoAcaoDisciplinar = "ADVERTENCIA" | "SUSPENSAO" | "BLOQUEIO_PERMANENTE";

export interface AcaoDisciplinar {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  tipo: TipoAcaoDisciplinar;
  motivo: string;
  observacoes: string;
  dataInicial: string;
  dataFinal: string | null;
  criadoEm: string;
}

export interface AvaliacaoRecebida {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  motoristaNome: string;
  nota: 1 | 2 | 3 | 4 | 5;
  comentario: string;
  data: string;
}

export type StatusCupomVinculado = "DISPONIVEL" | "UTILIZADO" | "EXPIRADO";

export interface CupomVinculado {
  id: string;
  passageiroId: string;
  cupomId: string;
  codigo: string;
  tipo: "PERCENTUAL" | "VALOR_FIXO";
  valor: number;
  validade: string | null;
  status: StatusCupomVinculado;
  dataUtilizacao: string | null;
  vinculadoEm: string;
}

export type TipoAtividade =
  | "CADASTRO" | "ALTERACAO_CADASTRAL" | "TROCA_SENHA"
  | "BLOQUEIO" | "SUSPENSAO" | "USO_CUPOM" | "AVALIACAO_RECEBIDA";

export interface AtividadePassageiro {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  tipo: TipoAtividade;
  descricao: string;
  data: string;
}

export interface ConfiguracoesModuloPassageiros {
  permitirAutoCadastro: boolean;
  permitirCadastroManual: boolean;
  exigirAprovacaoManual: boolean;
  exigirMfa: boolean;
  exigirValidacaoTelefone: boolean;
  exigirValidacaoEmail: boolean;
  permitirBloqueioManual: boolean;
  permitirSuspensaoTemporaria: boolean;
  enviarNotificacoesAutomaticas: boolean;
}

const KEYS = {
  aprovacoes: "techdriver-passageiros-aprovacoes",
  disciplina: "techdriver-passageiros-disciplina",
  avaliacoes: "techdriver-passageiros-avaliacoes",
  cupons: "techdriver-passageiros-cupons-vinculados",
  atividades: "techdriver-passageiros-atividades",
  configuracoes: "techdriver-passageiros-configuracoes",
};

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

/* ─── Aprovações (Tela 04) ──────────────────────────────────────────────── */

export const aprovacoesPassageirosService = {
  async list(): Promise<AprovacaoPassageiro[]> {
    await delay();
    return readList<AprovacaoPassageiro>(KEYS.aprovacoes);
  },
  async decidir(passageiroId: string, status: "APROVADO" | "REPROVADO", motivoReprovacao?: string): Promise<AprovacaoPassageiro> {
    await delay();
    const all = readList<AprovacaoPassageiro>(KEYS.aprovacoes);
    const idx = all.findIndex((a) => a.passageiroId === passageiroId);
    const registro: AprovacaoPassageiro = { passageiroId, status, motivoReprovacao, decididoEm: new Date().toISOString() };
    if (idx >= 0) all[idx] = registro; else all.push(registro);
    writeList(KEYS.aprovacoes, all);
    return registro;
  },
};

/* ─── Bloqueios e Suspensões (Tela 07) ──────────────────────────────────── */

export const disciplinaPassageirosService = {
  async list(): Promise<AcaoDisciplinar[]> {
    await delay();
    return [...readList<AcaoDisciplinar>(KEYS.disciplina)].sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<AcaoDisciplinar, "id" | "criadoEm">): Promise<AcaoDisciplinar> {
    await delay();
    const nova: AcaoDisciplinar = { ...payload, id: genId("disciplina"), criadoEm: new Date().toISOString() };
    const all = readList<AcaoDisciplinar>(KEYS.disciplina);
    all.unshift(nova);
    writeList(KEYS.disciplina, all);
    return nova;
  },
};

/* ─── Avaliações recebidas (Tela 05) ────────────────────────────────────── */

const NOMES_MOTORISTAS = ["Carlos Eduardo", "Marcos Vinícius", "José Roberto", "Antônio Ferreira", "Paulo Henrique", "Ricardo Gomes"];
const COMENTARIOS = [
  "Passageiro pontual e educado.",
  "Sem problemas durante a corrida.",
  "Atrasou um pouco no embarque.",
  "Ótimo passageiro, recomendo.",
  "",
  "Comportamento adequado.",
];

function gerarAvaliacoesMock(passageiroId: string, passageiroNome: string, quantidade: number): AvaliacaoRecebida[] {
  const hoje = Date.now();
  return Array.from({ length: quantidade }).map((_, i) => ({
    id: genId("avaliacao"),
    passageiroId,
    passageiroNome,
    motoristaNome: NOMES_MOTORISTAS[i % NOMES_MOTORISTAS.length],
    nota: ([5, 5, 4, 5, 3, 4, 5, 2][i % 8] as 1 | 2 | 3 | 4 | 5),
    comentario: COMENTARIOS[i % COMENTARIOS.length],
    data: new Date(hoje - i * 36e5 * 23).toISOString(),
  }));
}

export const avaliacoesPassageirosService = {
  async list(): Promise<AvaliacaoRecebida[]> {
    await delay();
    return [...readList<AvaliacaoRecebida>(KEYS.avaliacoes)].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  seedParaPassageiro(passageiroId: string, passageiroNome: string): void {
    const all = readList<AvaliacaoRecebida>(KEYS.avaliacoes);
    if (all.some((a) => a.passageiroId === passageiroId)) return;
    writeList(KEYS.avaliacoes, [...all, ...gerarAvaliacoesMock(passageiroId, passageiroNome, 5)]);
  },
};

/* ─── Cupons Vinculados (Tela 06) ───────────────────────────────────────── */

export const cuponsVinculadosService = {
  async listPorPassageiro(passageiroId: string): Promise<CupomVinculado[]> {
    await delay();
    return readList<CupomVinculado>(KEYS.cupons).filter((c) => c.passageiroId === passageiroId);
  },
  async listAll(): Promise<CupomVinculado[]> {
    await delay();
    return readList<CupomVinculado>(KEYS.cupons);
  },
  async vincular(payload: Omit<CupomVinculado, "id" | "vinculadoEm">): Promise<CupomVinculado> {
    await delay();
    const novo: CupomVinculado = { ...payload, id: genId("cupom-vinc"), vinculadoEm: new Date().toISOString() };
    const all = readList<CupomVinculado>(KEYS.cupons);
    all.unshift(novo);
    writeList(KEYS.cupons, all);
    return novo;
  },
  async remover(id: string): Promise<void> {
    await delay();
    writeList(KEYS.cupons, readList<CupomVinculado>(KEYS.cupons).filter((c) => c.id !== id));
  },
};

/* ─── Histórico de Atividades (Tela 08) ─────────────────────────────────── */

export const atividadesPassageirosService = {
  async list(): Promise<AtividadePassageiro[]> {
    await delay();
    return [...readList<AtividadePassageiro>(KEYS.atividades)].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  async registrar(payload: Omit<AtividadePassageiro, "id" | "data">): Promise<AtividadePassageiro> {
    const nova: AtividadePassageiro = { ...payload, id: genId("atividade"), data: new Date().toISOString() };
    const all = readList<AtividadePassageiro>(KEYS.atividades);
    all.unshift(nova);
    writeList(KEYS.atividades, all);
    return nova;
  },
};

/* ─── Configurações (Tela 09) ───────────────────────────────────────────── */

const DEFAULT_CONFIG: ConfiguracoesModuloPassageiros = {
  permitirAutoCadastro: true,
  permitirCadastroManual: true,
  exigirAprovacaoManual: false,
  exigirMfa: false,
  exigirValidacaoTelefone: true,
  exigirValidacaoEmail: true,
  permitirBloqueioManual: true,
  permitirSuspensaoTemporaria: true,
  enviarNotificacoesAutomaticas: true,
};

export const configuracoesPassageirosService = {
  async get(): Promise<ConfiguracoesModuloPassageiros> {
    await delay();
    const raw = localStorage.getItem(KEYS.configuracoes);
    if (!raw) {
      localStorage.setItem(KEYS.configuracoes, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModuloPassageiros; } catch { return DEFAULT_CONFIG; }
  },
  async update(payload: Partial<ConfiguracoesModuloPassageiros>): Promise<ConfiguracoesModuloPassageiros> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEYS.configuracoes, JSON.stringify(atualizado));
    return atualizado;
  },
};

/* ─── Origem do cadastro / última corrida (overlay local ilustrativo) ───── */

export function origemCadastroMock(passageiroId: string): "Aplicativo" | "Cadastro Manual" | "Importação" {
  let h = 0;
  for (let i = 0; i < passageiroId.length; i++) h = (h * 31 + passageiroId.charCodeAt(i)) >>> 0;
  const opcoes: ("Aplicativo" | "Cadastro Manual" | "Importação")[] = ["Aplicativo", "Aplicativo", "Cadastro Manual", "Importação"];
  return opcoes[h % opcoes.length];
}

export function ultimaCorridaMock(passageiroId: string, totalRides: number): string | null {
  if (totalRides === 0) return null;
  let h = 0;
  for (let i = 0; i < passageiroId.length; i++) h = (h * 31 + passageiroId.charCodeAt(i)) >>> 0;
  const diasAtras = h % 30;
  const data = new Date();
  data.setDate(data.getDate() - diasAtras);
  return data.toISOString();
}
