// Motor de inteligência do módulo IA & Insights. Não há chat nem chamada a um
// LLM aqui — regras determinísticas cruzam dados reais já existentes na
// plataforma (corridas, motoristas, passageiros, financeiro, jurídico...) e
// produzem cards prontos de leitura (Insight/Alerta/Oportunidade), mesmo
// padrão de "inteligência derivada de dados" já usado em Controladoria/DRE.

export type Categoria = "OPERACIONAL" | "FINANCEIRO" | "JURIDICO" | "COMERCIAL" | "MOTORISTAS" | "PASSAGEIROS";

export type Prioridade = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";

export interface Insight {
  id: string;
  categoria: Categoria;
  prioridade: Prioridade;
  titulo: string;
  descricao?: string;
  geradoEm: string;
  tenantNome?: string;
}

export interface Alerta {
  id: string;
  categoria: Categoria;
  nivel: Prioridade;
  titulo: string;
  descricao: string;
  geradoEm: string;
  tenantNome?: string;
}

// GATE IA & INSIGHTS (§15) — "Receita" e "Passageiros" existiam aqui sem
// nenhuma regra em engine/rules.ts que os gerasse: apareciam na tela sempre
// zerados, sem nenhuma forma de um dia terem conteúdo. Caso A da auditoria —
// não é escopo pendente disfarçado, é categoria que nunca deveria ter sido
// exposta. Só os 3 grupos com regra real (analisarOperacional/Comercial/
// Motoristas) ficam no tipo; um 4º grupo só entra aqui no dia em que uma
// regra real em rules.ts o alimentar.
export type GrupoOportunidade = "Expansão" | "Operação" | "Motoristas";

export interface Oportunidade {
  id: string;
  grupo: GrupoOportunidade;
  titulo: string;
  recomendacao: string;
  geradoEm: string;
  tenantNome?: string;
}

export interface Serie {
  label: string;
  value: number;
}

/* ─── Estatísticas agregadas por domínio (calculadas em engine/hooks.ts) ─── */

export interface OperacionalStats {
  totalCorridas: number;
  finalizadas: number;
  canceladas: number;
  taxaCancelamento: number;
  receitaTotal: number;
  enderecoTopo: Serie | null;
  horaPico: Serie | null;
  tempoMedioAceiteMin: number | null;
  demandaPorHora: Serie[];
  demandaPorEndereco: Serie[];
  corridasPorDia: Serie[];
  demandaPorCategoriaFrota: Serie[];
}

export interface FinanceiroStats {
  receitaMes: number;
  despesaMes: number;
  receitaMesAnterior: number;
  despesaMesAnterior: number;
  lucroOperacional: number;
  lucroOperacionalAnterior: number;
  margemLiquida: number;
  margemLiquidaAnterior: number;
  fluxoCaixa: number;
}

export interface FranquiaComercial {
  tenantId: string;
  nome: string;
  receitaMes: number;
  receitaMesAnterior: number;
  variacaoPct: number;
}

export interface ComercialStats {
  franquias: FranquiaComercial[];
  cidadesInativas: Serie[];
}

export interface MotoristaAlerta {
  nome: string;
  detalhe: string;
}

export interface MotoristasStats {
  total: number;
  ativos: number;
  inativos: number;
  documentacaoVencendo: MotoristaAlerta[];
  melhoresAvaliacoes: { nome: string; rating: number }[];
  maiorCancelamento: { nome: string; taxa: number }[];
}

export interface PassageirosStats {
  total: number;
  ativos: number;
  inativos: number;
  novos: number;
  recorrentes: number;
  taxaRetencao: number;
  concentracaoPorCidade: Serie[];
  horariosPreferenciais: Serie[];
}

export interface JuridicoPendencia {
  origem: "Contrato" | "Licença" | "Autorização";
  titulo: string;
  vencimento: string;
  status: "VENCENDO" | "VENCIDO";
  tenantNome?: string;
}

export interface JuridicoStats {
  licencasAtivas: number;
  licencasVencendo: number;
  contratosVencendo: number;
  pendencias: JuridicoPendencia[];
  franquiasIrregulares: Serie[];
}

/* ─── Score de Saúde da Franquia (engine/health-score.ts) ────────────────── */

export type ClassificacaoSaude = "Excelente" | "Bom" | "Atenção" | "Crítico";

export interface DimensaoSaude {
  nome: "Financeiro" | "Operacional" | "Jurídico" | "Motoristas" | "Passageiros";
  peso: number;
  pontuacao: number;
  motivo: string;
}

export interface ScoreSaude {
  total: number;
  classificacao: ClassificacaoSaude;
  dimensoes: DimensaoSaude[];
}

/* ─── Tendências temporais (engine/tendencias.ts) ────────────────────────── */

export type DirecaoTendencia = "CRESCIMENTO" | "QUEDA" | "ESTAVEL";
export type RiscoTendencia = "OPERACIONAL" | "FINANCEIRO" | null;

export interface PontoSerieTemporal {
  data: string; // AAAA-MM-DD
  valor: number;
}

export interface Tendencia {
  indicador: string;
  janelaDias: 30 | 90 | 180;
  serie: PontoSerieTemporal[];
  variacaoPct: number | null;
  direcao: DirecaoTendencia;
  risco: RiscoTendencia;
  comentario: string;
}
