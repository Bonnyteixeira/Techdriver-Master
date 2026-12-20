// ─────────────────────────────────────────────────────────────────────────────
//  Progressão de motoristas — tipos e política padrão da rede.
//
//  Duas coisas independentes (mesma separação dos apps de mobilidade líderes):
//   1. CATEGORIAS — o que o motorista pode atender. Todo motorista novo entra
//      na(s) categoria(s) de ENTRADA; as melhores são liberadas AUTOMATICAMENTE
//      quando ele cumpre os requisitos (corridas, nota, aceitação,
//      cancelamento, tempo de plataforma) e o veículo atende a categoria.
//      Quem deixa de cumprir os requisitos de manutenção recebe um AVISO e uma
//      CARÊNCIA de N corridas para recuperar; só então perde a categoria.
//   2. NÍVEIS — programa de fidelidade por pontos num ciclo (trimestral por
//      padrão). O nível conquistado vale até o fim do ciclo SEGUINTE; os
//      benefícios ficam pausados se a aceitação/cancelamento sair da faixa.
//
//  A Matriz define o PADRÃO da rede (linha com tenant_id NULL); cada franquia
//  pode personalizar seções inteiras (avaliação, perfis, níveis) — o que não
//  for personalizado continua herdando o padrão vivo da Matriz.
// ─────────────────────────────────────────────────────────────────────────────

/** Critérios de desempenho de um perfil de requisitos (ou de um nível). */
export interface CriteriosDesempenho {
  /** Corridas concluídas no total (acesso). */
  minCorridas: number;
  /** Nota média mínima (0 = sem exigência). Vale para acesso e manutenção. */
  notaMin: number;
  /** Taxa de aceitação mínima em % (0 = sem exigência). Acesso e manutenção. */
  aceitacaoMin: number;
  /** Taxa de cancelamento máxima em % (100 = sem limite). Acesso e manutenção. */
  cancelamentoMax: number;
  /** Dias mínimos desde o cadastro (acesso). */
  diasMin: number;
}

export interface PerfilRequisitos extends CriteriosDesempenho {
  /** Identificador estável (referenciado pelos requisitos da categoria). */
  id: string;
  nome: string;
  descricao?: string;
}

export interface RegrasAvaliacao {
  /** Avaliações consideradas na nota (as N mais recentes). */
  janelaAvaliacoes: number;
  /** Janela, em dias, da taxa de aceitação e da taxa de cancelamento. */
  janelaDias: number;
  /** Corridas concluídas que o motorista tem para recuperar depois do aviso. */
  carenciaCorridas: number;
  /** Abaixo disto (ofertas respondidas / corridas aceitas na janela) a taxa não é cobrada. */
  minAmostraTaxas: number;
  /** Abaixo disto (avaliações recebidas) a nota não é cobrada. */
  minAvaliacoesNota: number;
}

export interface BeneficiosNivel {
  /** Peso de prioridade no despacho (0 = nenhuma). Maior vence entre motoristas a distâncias equivalentes. */
  prioridadeDespacho: number;
  /** Pontos percentuais descontados da comissão por corrida (ex.: 2 → 20% vira 18%). */
  descontoComissaoPp: number;
  /** Vantagens descritivas (parcerias, atendimento prioritário…). */
  vantagens: string[];
}

export interface NivelFidelidade {
  codigo: string;
  nome: string;
  cor: string;
  pontosMin: number;
  /** Para MANTER os benefícios ativos (não o status). */
  aceitacaoMin: number;
  cancelamentoMax: number;
  notaMin: number;
  beneficios: BeneficiosNivel;
}

export interface ConfigNiveis {
  ativo: boolean;
  /** Duração do ciclo em meses (1, 2, 3, 4, 6 ou 12 — divisores de 12). */
  cicloMeses: number;
  pontosPorCorrida: number;
  /** Distância (km) dentro da qual a prioridade de nível desempata no despacho. */
  toleranciaPrioridadeKm: number;
  /** Do menor para o maior. O primeiro é o nível base (pontosMin 0). */
  lista: NivelFidelidade[];
}

export interface PoliticaProgressao {
  ativo: boolean;
  avaliacao: RegrasAvaliacao;
  perfis: PerfilRequisitos[];
  niveis: ConfigNiveis;
}

/** O que a franquia grava: cada seção ausente herda o padrão da Matriz. */
export type PoliticaFranquia = Partial<PoliticaProgressao>;

export const SECOES_POLITICA = ['ativo', 'avaliacao', 'perfis', 'niveis'] as const;
export type SecaoPolitica = typeof SECOES_POLITICA[number];

/** Requisitos de veículo de uma categoria (vazio = qualquer veículo do tipo). */
export interface RequisitosVeiculo {
  anoMinimo?: number | null;
  /** "Marca Modelo" aceitos (comparação sem acento/caixa; contém). Vazio = todos. */
  modelosAceitos?: string[];
  coresAceitas?: string[];
  carroceriasAceitas?: string[];
}

export const POLITICA_PADRAO: PoliticaProgressao = {
  ativo: true,
  avaliacao: {
    janelaAvaliacoes: 500,
    janelaDias: 30,
    carenciaCorridas: 80,
    minAmostraTaxas: 10,
    minAvaliacoesNota: 5,
  },
  perfis: [
    { id: 'ENTRADA', nome: 'Entrada', descricao: 'Liberado a todo motorista aprovado.', minCorridas: 0, notaMin: 0, aceitacaoMin: 0, cancelamentoMax: 100, diasMin: 0 },
    { id: 'CONFORTO', nome: 'Conforto', descricao: 'Motoristas experientes e bem avaliados.', minCorridas: 100, notaMin: 4.8, aceitacaoMin: 0, cancelamentoMax: 10, diasMin: 0 },
    { id: 'PREMIUM', nome: 'Premium', descricao: 'Topo de qualidade — veículo e atendimento executivos.', minCorridas: 100, notaMin: 4.85, aceitacaoMin: 0, cancelamentoMax: 10, diasMin: 0 },
  ],
  niveis: {
    ativo: true,
    cicloMeses: 3,
    pontosPorCorrida: 1,
    toleranciaPrioridadeKm: 1,
    lista: [
      { codigo: 'BRONZE', nome: 'Bronze', cor: '#B87333', pontosMin: 0, aceitacaoMin: 0, cancelamentoMax: 100, notaMin: 0, beneficios: { prioridadeDespacho: 0, descontoComissaoPp: 0, vantagens: [] } },
      { codigo: 'PRATA', nome: 'Prata', cor: '#A8B3BD', pontosMin: 300, aceitacaoMin: 60, cancelamentoMax: 10, notaMin: 4.7, beneficios: { prioridadeDespacho: 0, descontoComissaoPp: 0, vantagens: [] } },
      { codigo: 'OURO', nome: 'Ouro', cor: '#E5B53A', pontosMin: 800, aceitacaoMin: 60, cancelamentoMax: 10, notaMin: 4.75, beneficios: { prioridadeDespacho: 1, descontoComissaoPp: 0, vantagens: [] } },
      { codigo: 'DIAMANTE', nome: 'Diamante', cor: '#5EC8F2', pontosMin: 1300, aceitacaoMin: 60, cancelamentoMax: 10, notaMin: 4.8, beneficios: { prioridadeDespacho: 2, descontoComissaoPp: 0, vantagens: [] } },
    ],
  },
};

export enum StatusCategoriaMotorista {
  ATIVA = 'ATIVA',
  AVISO = 'AVISO',
  REMOVIDA = 'REMOVIDA',
}

export enum OrigemCategoriaMotorista {
  ENTRADA = 'ENTRADA',
  PROMOCAO = 'PROMOCAO',
  LEGADO = 'LEGADO',
  MANUAL = 'MANUAL',
}

export enum TipoEventoProgressao {
  ENTRADA = 'ENTRADA',
  PROMOVIDO = 'PROMOVIDO',
  AVISO = 'AVISO',
  RECUPERADO = 'RECUPERADO',
  REBAIXADO = 'REBAIXADO',
  CONCEDIDO_MANUAL = 'CONCEDIDO_MANUAL',
  REMOVIDO_MANUAL = 'REMOVIDO_MANUAL',
  NIVEL_SUBIU = 'NIVEL_SUBIU',
  NIVEL_CAIU = 'NIVEL_CAIU',
}

/** Métricas consolidadas de um motorista (snapshot do motor). */
export interface MetricasMotorista {
  corridasConcluidas: number;
  nota: number | null;
  avaliacoes: number;
  /** null = amostra insuficiente na janela. */
  aceitacaoPct: number | null;
  ofertasRespondidas: number;
  cancelamentoPct: number | null;
  corridasAceitas: number;
  diasPlataforma: number;
  pontosCiclo: number;
}
