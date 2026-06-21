// ─── tipos ───────────────────────────────────────────────────────────────────

export type Periodo = '7d' | '30d' | '3m' | '6m' | '1a';
export type Tendencia = 'up' | 'down' | 'stable';

export interface ChartPoint  { label: string; value: number; }
export interface FranquiaRow {
  rank: number; nome: string; estado: string; regiao: string;
  receita: number; motoristas: number; corridas: number; crescimento: number;
}
export interface AlertaMock   { nivel: 'CRITICO' | 'ALTO' | 'MEDIO'; titulo: string; descricao: string; }
export interface HeatZona     { nome: string; estado: string; demanda: number; cobertura: number; }
export interface TendenciaMock{ tipo: 'up' | 'down' | 'alert'; titulo: string; descricao: string; valor?: string; }

// ─── franquias mock ───────────────────────────────────────────────────────────

export const MOCK_FRANQUIAS_LISTA = [
  'Todas as franquias', 'SP – Zona Norte', 'SP – Zona Sul', 'RJ – Centro',
  'MG – BH Centro', 'PR – Curitiba', 'RS – Porto Alegre', 'BA – Salvador',
  'PE – Recife', 'GO – Goiânia',
];

export const MOCK_CIDADES_LISTA = [
  'Todas as cidades', 'São Paulo', 'Rio de Janeiro', 'Belo Horizonte',
  'Curitiba', 'Porto Alegre', 'Salvador', 'Recife', 'Goiânia', 'Manaus',
];

// ─── visão geral KPIs ─────────────────────────────────────────────────────────

export const MOCK_VG_KPIS = {
  franquiasAtivas:    { value: '142',         sub: '+8 no mês',          trend: 'up'     as Tendencia },
  franquiasBloqueadas:{ value: '3',           sub: '2 há mais de 30d',   trend: 'down'   as Tendencia },
  motoristasCad:      { value: '18.437',      sub: '+342 esta semana',    trend: 'up'     as Tendencia },
  motoristasOnline:   { value: '3.218',       sub: '17,5% da base',      trend: 'up'     as Tendencia },
  motoristasOffline:  { value: '15.219',      sub: 'disponíveis p/ ação', trend: 'stable' as Tendencia },
  usuariosCad:        { value: '94.821',      sub: '+1.204 esta semana',  trend: 'up'     as Tendencia },
  receitaHoje:        { value: 'R$ 148.320',  sub: '+12% vs ontem',      trend: 'up'     as Tendencia },
  receitaMes:         { value: 'R$ 3.841.600',sub: '+18% vs mês ant.',   trend: 'up'     as Tendencia },
  royaltiesRecebidos: { value: 'R$ 621.440',  sub: '87 franquias pagas', trend: 'up'     as Tendencia },
  royaltiesPendentes: { value: 'R$ 88.320',   sub: '12 franquias',       trend: 'down'   as Tendencia },
  corridasHoje:       { value: '24.617',      sub: '+8% vs ontem',       trend: 'up'     as Tendencia },
  corridasAndamento:  { value: '2.841',       sub: 'em operação agora',  trend: 'stable' as Tendencia },
  corridasFinalizadas:{ value: '21.342',      sub: '86,7% do total',     trend: 'up'     as Tendencia },
  corridasCanceladas: { value: '434',         sub: '1,8% do total',      trend: 'up'     as Tendencia },
};

// ─── crescimento motoristas (6 meses) ────────────────────────────────────────

export const MOCK_CRESC_MOTORISTAS: ChartPoint[] = [
  { label: 'Jan', value: 14820 }, { label: 'Fev', value: 15640 },
  { label: 'Mar', value: 16120 }, { label: 'Abr', value: 17340 },
  { label: 'Mai', value: 17890 }, { label: 'Jun', value: 18437 },
];

export const MOCK_CRESC_USUARIOS: ChartPoint[] = [
  { label: 'Jan', value: 72300 }, { label: 'Fev', value: 76800 },
  { label: 'Mar', value: 80400 }, { label: 'Abr', value: 85200 },
  { label: 'Mai', value: 90100 }, { label: 'Jun', value: 94821 },
];

export const MOCK_RECEITA_PERIODO: ChartPoint[] = [
  { label: 'Jan', value: 2840000 }, { label: 'Fev', value: 3020000 },
  { label: 'Mar', value: 3150000 }, { label: 'Abr', value: 3380000 },
  { label: 'Mai', value: 3620000 }, { label: 'Jun', value: 3841600 },
];

export const MOCK_TOP_FRANQUIAS: ChartPoint[] = [
  { label: 'SP – Zona Norte',  value: 620000 },
  { label: 'RJ – Centro',      value: 480000 },
  { label: 'MG – BH Centro',   value: 380000 },
  { label: 'PR – Curitiba',    value: 290000 },
  { label: 'RS – P. Alegre',   value: 240000 },
];

// ─── operacional ─────────────────────────────────────────────────────────────

export const MOCK_OP_KPIS = {
  motoristasOnline:    { value: '3.218', sub: 'conectados agora'       },
  motoristasDisponiveis:{ value: '1.892',sub: '58,8% dos online'       },
  motoristasOcupados:  { value: '1.326', sub: '41,2% dos online'       },
  aprovacoesPendentes: { value: '247',   sub: 'aguardando análise'     },
  documentosPendentes: { value: '83',    sub: '29 vencidos hoje'       },
};

export const MOCK_CORRIDAS_POR_HORA: ChartPoint[] = [
  { label: '00h', value: 120 }, { label: '01h', value: 85  }, { label: '02h', value: 62  },
  { label: '03h', value: 44  }, { label: '04h', value: 38  }, { label: '05h', value: 58  },
  { label: '06h', value: 210 }, { label: '07h', value: 480 }, { label: '08h', value: 720 },
  { label: '09h', value: 580 }, { label: '10h', value: 490 }, { label: '11h', value: 540 },
  { label: '12h', value: 680 }, { label: '13h', value: 590 }, { label: '14h', value: 510 },
  { label: '15h', value: 540 }, { label: '16h', value: 620 }, { label: '17h', value: 890 },
  { label: '18h', value: 1040},{ label: '19h', value: 920 }, { label: '20h', value: 760 },
  { label: '21h', value: 580 }, { label: '22h', value: 390 }, { label: '23h', value: 240 },
];

export const MOCK_TAXA_ACEITACAO  = 87.4;
export const MOCK_TAXA_CANCELAMENTO = 12.6;

export const MOCK_ALERTAS_OP: AlertaMock[] = [
  { nivel: 'CRITICO', titulo: 'SP – Zona Norte com queda de 40% na frota',       descricao: '45 motoristas desconectaram nas últimas 2h.' },
  { nivel: 'ALTO',    titulo: 'RJ – Centro: 8 documentos vencidos',              descricao: 'CNH ou CRLV expirados sem renovação iniciada.' },
  { nivel: 'ALTO',    titulo: '3 franquias com royalties há 30+ dias em aberto', descricao: 'Cobrança automática falhou. Revisão manual necessária.' },
  { nivel: 'MEDIO',   titulo: '83 motoristas com aprovação pendente > 48h',      descricao: 'Backlog impacta a capacidade de oferta da plataforma.' },
  { nivel: 'MEDIO',   titulo: 'Taxa de cancelamento acima de 15% em Curitiba',   descricao: 'Média das últimas 4h: 18,2%. Verifique a demanda local.' },
];

// ─── financeiro ──────────────────────────────────────────────────────────────

export const MOCK_FIN_KPIS = {
  receitaTotal:       { value: 'R$ 3.841.600', sub: 'acumulado no mês'        },
  receitaHoje:        { value: 'R$ 148.320',   sub: '+12,4% vs ontem'         },
  receitaMensal:      { value: 'R$ 3.841.600', sub: 'meta: R$ 4M (+4,7%)'    },
  royaltiesRecebidos: { value: 'R$ 621.440',   sub: '87,5% das franquias'     },
  royaltiesAberto:    { value: 'R$ 88.320',    sub: '12,5% em aberto'         },
};

export const MOCK_RECEITA_FRANQUIA: ChartPoint[] = [
  { label: 'SP – N.',     value: 620000 },
  { label: 'RJ – C.',     value: 480000 },
  { label: 'MG – BH',    value: 380000 },
  { label: 'PR – Ctb',   value: 290000 },
  { label: 'RS – POA',   value: 240000 },
  { label: 'BA – SSA',   value: 190000 },
  { label: 'PE – Rec',   value: 160000 },
  { label: 'GO – Gyn',   value: 140000 },
];

export const MOCK_RECEITA_CIDADE: ChartPoint[] = [
  { label: 'São Paulo',    value: 840000 },
  { label: 'Rio Janeiro',  value: 520000 },
  { label: 'B. Horizonte', value: 390000 },
  { label: 'Curitiba',     value: 300000 },
  { label: 'Porto Alegre', value: 250000 },
  { label: 'Salvador',     value: 200000 },
];

export const MOCK_CRESC_FINANCEIRO: ChartPoint[] = [
  { label: 'Jan', value: 2840000 }, { label: 'Fev', value: 3020000 },
  { label: 'Mar', value: 3150000 }, { label: 'Abr', value: 3380000 },
  { label: 'Mai', value: 3620000 }, { label: 'Jun', value: 3841600 },
];

export const MOCK_EVOLUCAO_ROYALTIES: ChartPoint[] = [
  { label: 'Jan', value: 420000 }, { label: 'Fev', value: 460000 },
  { label: 'Mar', value: 510000 }, { label: 'Abr', value: 550000 },
  { label: 'Mai', value: 590000 }, { label: 'Jun', value: 621440 },
];

export const MOCK_RANKING_FINANCEIRO: FranquiaRow[] = [
  { rank: 1, nome: 'SP – Zona Norte',   estado: 'SP', regiao: 'Sudeste', receita: 620000, motoristas: 840, corridas: 48200, crescimento: 14.2 },
  { rank: 2, nome: 'RJ – Centro',       estado: 'RJ', regiao: 'Sudeste', receita: 480000, motoristas: 620, corridas: 37600, crescimento: 11.8 },
  { rank: 3, nome: 'MG – BH Centro',    estado: 'MG', regiao: 'Sudeste', receita: 380000, motoristas: 490, corridas: 29800, crescimento: 16.4 },
  { rank: 4, nome: 'PR – Curitiba',     estado: 'PR', regiao: 'Sul',     receita: 290000, motoristas: 380, corridas: 22400, crescimento: 19.1 },
  { rank: 5, nome: 'RS – Porto Alegre', estado: 'RS', regiao: 'Sul',     receita: 240000, motoristas: 310, corridas: 18600, crescimento: 12.3 },
  { rank: 6, nome: 'BA – Salvador',     estado: 'BA', regiao: 'Nordeste',receita: 190000, motoristas: 250, corridas: 14800, crescimento: 22.6 },
  { rank: 7, nome: 'PE – Recife',       estado: 'PE', regiao: 'Nordeste',receita: 160000, motoristas: 210, corridas: 12400, crescimento: 24.8 },
  { rank: 8, nome: 'GO – Goiânia',      estado: 'GO', regiao: 'Centro-Oeste', receita: 140000, motoristas: 180, corridas: 10800, crescimento: 28.4 },
];

// ─── expansão ────────────────────────────────────────────────────────────────

export const MOCK_EXP_KPIS = {
  franquiasAtivas:       { value: '142', sub: '+8 vs mês anterior' },
  franquiasImplantacao:  { value: '17',  sub: '6 com previsão 30d' },
  franquiasSuspensas:    { value: '3',   sub: 'aguardando regularização' },
};

export const MOCK_CRESC_REDE: ChartPoint[] = [
  { label: 'Jan', value: 112 }, { label: 'Fev', value: 118 }, { label: 'Mar', value: 124 },
  { label: 'Abr', value: 129 }, { label: 'Mai', value: 135 }, { label: 'Jun', value: 142 },
];

export const MOCK_FRANQUIAS_ESTADO: ChartPoint[] = [
  { label: 'SP', value: 38 }, { label: 'RJ', value: 22 }, { label: 'MG', value: 18 },
  { label: 'PR', value: 12 }, { label: 'RS', value: 10 }, { label: 'BA', value: 9  },
  { label: 'PE', value: 7  }, { label: 'GO', value: 6  }, { label: 'SC', value: 5  },
  { label: 'Outros', value: 15 },
];

export const MOCK_FRANQUIAS_REGIAO: ChartPoint[] = [
  { label: 'Sudeste',      value: 78 },
  { label: 'Sul',          value: 27 },
  { label: 'Nordeste',     value: 22 },
  { label: 'Centro-Oeste', value: 11 },
  { label: 'Norte',        value: 4  },
];

export const MOCK_RANK_MOTORISTAS: FranquiaRow[] = [
  { rank: 1, nome: 'SP – Zona Norte',   estado: 'SP', regiao: 'Sudeste', receita: 620000, motoristas: 840, corridas: 48200, crescimento: 14.2 },
  { rank: 2, nome: 'RJ – Centro',       estado: 'RJ', regiao: 'Sudeste', receita: 480000, motoristas: 620, corridas: 37600, crescimento: 11.8 },
  { rank: 3, nome: 'MG – BH Centro',    estado: 'MG', regiao: 'Sudeste', receita: 380000, motoristas: 490, corridas: 29800, crescimento: 16.4 },
  { rank: 4, nome: 'PR – Curitiba',     estado: 'PR', regiao: 'Sul',     receita: 290000, motoristas: 380, corridas: 22400, crescimento: 19.1 },
  { rank: 5, nome: 'RS – Porto Alegre', estado: 'RS', regiao: 'Sul',     receita: 240000, motoristas: 310, corridas: 18600, crescimento: 12.3 },
];

export const MOCK_RANK_CRESCIMENTO: FranquiaRow[] = [
  { rank: 1, nome: 'GO – Goiânia',      estado: 'GO', regiao: 'Centro-Oeste', receita: 140000, motoristas: 180, corridas: 10800, crescimento: 28.4 },
  { rank: 2, nome: 'PE – Recife',       estado: 'PE', regiao: 'Nordeste',     receita: 160000, motoristas: 210, corridas: 12400, crescimento: 24.8 },
  { rank: 3, nome: 'BA – Salvador',     estado: 'BA', regiao: 'Nordeste',     receita: 190000, motoristas: 250, corridas: 14800, crescimento: 22.6 },
  { rank: 4, nome: 'PR – Curitiba',     estado: 'PR', regiao: 'Sul',          receita: 290000, motoristas: 380, corridas: 22400, crescimento: 19.1 },
  { rank: 5, nome: 'MG – BH Centro',   estado: 'MG', regiao: 'Sudeste',      receita: 380000, motoristas: 490, corridas: 29800, crescimento: 16.4 },
];

// ─── inteligência ─────────────────────────────────────────────────────────────

export const MOCK_INT_INDICADORES = {
  crescimentoPlataforma: { value: '+21,4%',  sub: 'vs mesmo período ano anterior', cor: 'text-emerald-400' },
  retencaoMotoristas:    { value: '78,3%',   sub: 'taxa de retenção 6 meses',       cor: 'text-sky-400'     },
  taxaAtividade:         { value: '17,5%',   sub: 'motoristas online / cadastrados', cor: 'text-violet-400' },
  tempoMedioCorrida:     { value: '14,2 min',sub: 'média global da plataforma',     cor: 'text-amber-400'   },
  receitaPorMotorista:   { value: 'R$ 208',  sub: 'receita média por motorista/dia', cor: 'text-rose-400'  },
};

export const MOCK_HEATMAP: HeatZona[] = [
  { nome: 'SP – Centro',    estado: 'SP', demanda: 95, cobertura: 82 },
  { nome: 'SP – Zona Norte',estado: 'SP', demanda: 88, cobertura: 74 },
  { nome: 'SP – ABC',       estado: 'SP', demanda: 72, cobertura: 68 },
  { nome: 'RJ – Zona Sul',  estado: 'RJ', demanda: 84, cobertura: 78 },
  { nome: 'RJ – Centro',    estado: 'RJ', demanda: 76, cobertura: 65 },
  { nome: 'BH – Centro',    estado: 'MG', demanda: 68, cobertura: 71 },
  { nome: 'Curitiba Centro',estado: 'PR', demanda: 62, cobertura: 59 },
  { nome: 'Porto Alegre',   estado: 'RS', demanda: 58, cobertura: 62 },
  { nome: 'Salvador',       estado: 'BA', demanda: 74, cobertura: 48 },
  { nome: 'Recife',         estado: 'PE', demanda: 70, cobertura: 44 },
  { nome: 'Goiânia',        estado: 'GO', demanda: 55, cobertura: 40 },
  { nome: 'Manaus',         estado: 'AM', demanda: 48, cobertura: 32 },
];

export const MOCK_TENDENCIAS: TendenciaMock[] = [
  { tipo: 'up',    titulo: 'Crescimento no Nordeste acelerou',    descricao: '+24% de corridas nas últimas 4 semanas em PE e BA.', valor: '+24%'     },
  { tipo: 'up',    titulo: 'Retenção de motoristas em alta',      descricao: 'Taxa saiu de 72% para 78% no trimestre.',           valor: '+6pp'      },
  { tipo: 'up',    titulo: 'Ticket médio crescendo',              descricao: 'Corridas premium +18% de adoção. TMK: R$ 32,40.',    valor: 'R$ 32,40' },
  { tipo: 'down',  titulo: 'Cobertura abaixo do ideal no Norte',  descricao: 'Manaus e Belém com menos de 35% de cobertura.',      valor: '32%'       },
  { tipo: 'down',  titulo: 'Taxa de cancelamento acima da meta',  descricao: 'Curitiba: 18,2% – meta é 8%. Investigar causas.',    valor: '18,2%'     },
  { tipo: 'alert', titulo: 'Concentração de receita em 3 estados',descricao: 'SP+RJ+MG respondem por 61% da receita total.',      valor: '61%'       },
  { tipo: 'alert', titulo: 'Sazonalidade em julho detectada',     descricao: 'Histórico indica queda de 12% no volume de corridas.', valor: '-12%'   },
];
