// Gerador fictício antigo do Mapa de Calor — o módulo Mapa de Calor em si não usa mais
// este arquivo (ver services/mapa-calor.service.ts, real, GET /corridas/heatmap).
// Mantido só porque analytics/pages/geografico ainda é 100% mock e reaproveita estes
// mesmos geradores; remover quando Analytics for ligado ao backend real.
export interface Franquia {
  id: string;
  nome: string;
  cidade: string;
  estado: string;
  lat: number;
  lng: number;
}

// Franquias com coordenadas reais aproximadas — reutiliza a rede já cadastrada no módulo Franquias
// e complementa com as cidades citadas no escopo do módulo Mapa de Calor.
export const FRANQUIAS: Franquia[] = [
  { id: 'frq-001', nome: 'TechDriver Paulista', cidade: 'São Paulo', estado: 'SP', lat: -23.5614, lng: -46.6558 },
  { id: 'frq-002', nome: 'TechDriver Manaus', cidade: 'Manaus', estado: 'AM', lat: -3.1019, lng: -60.025 },
  { id: 'frq-003', nome: 'TechDriver Vitória', cidade: 'Vitória', estado: 'ES', lat: -20.3155, lng: -40.3128 },
  { id: 'frq-004', nome: 'TechDriver Catanduva', cidade: 'Catanduva', estado: 'SP', lat: -21.1378, lng: -48.9728 },
  { id: 'frq-005', nome: 'TechDriver Araraquara', cidade: 'Araraquara', estado: 'SP', lat: -21.7945, lng: -48.1758 },
  { id: 'frq-006', nome: 'TechDriver São José do Rio Preto', cidade: 'São José do Rio Preto', estado: 'SP', lat: -20.8113, lng: -49.3758 },
  { id: 'frq-007', nome: 'TechDriver Ribeirão Preto', cidade: 'Ribeirão Preto', estado: 'SP', lat: -21.1775, lng: -47.8103 },
];

const NOMES_REGIAO = ['Centro', 'Zona Norte', 'Zona Sul', 'Distrito Industrial', 'Universidades'] as const;

// deslocamento fixo (em graus) de cada tipo de região em relação ao centro da franquia
const OFFSETS: Record<(typeof NOMES_REGIAO)[number], [number, number]> = {
  'Centro': [0, 0],
  'Zona Norte': [0.045, 0.01],
  'Zona Sul': [-0.045, -0.01],
  'Distrito Industrial': [0.015, 0.05],
  'Universidades': [-0.02, 0.035],
};

export type PeriodoFiltro = 'Hoje' | 'Ontem' | 'Últimos 7 Dias' | 'Últimos 15 Dias' | 'Últimos 30 Dias' | 'Personalizado';
export type TipoVisualizacao = 'Todas as Corridas' | 'Corridas Finalizadas' | 'Corridas Canceladas';

export const PERIODOS: PeriodoFiltro[] = ['Hoje', 'Ontem', 'Últimos 7 Dias', 'Últimos 15 Dias', 'Últimos 30 Dias', 'Personalizado'];
export const TIPOS_VISUALIZACAO: TipoVisualizacao[] = ['Todas as Corridas', 'Corridas Finalizadas', 'Corridas Canceladas'];

// multiplicador de volume por período — simula mais corridas acumuladas em janelas maiores
const PERIODO_MULTIPLICADOR: Record<PeriodoFiltro, number> = {
  'Hoje': 1,
  'Ontem': 0.9,
  'Últimos 7 Dias': 6.2,
  'Últimos 15 Dias': 12.8,
  'Últimos 30 Dias': 24.5,
  'Personalizado': 8,
};

export interface RegiaoStats {
  id: string;
  nome: string;
  franquiaId: string;
  franquiaNome: string;
  cidade: string;
  estado: string;
  lat: number;
  lng: number;
  corridas: number;
  finalizadas: number;
  canceladas: number;
  motoristasAtivos: number;
  passageirosAtivos: number;
  categorias: Record<string, number>;
  horariosPico: string[];
}

// pesos-base determinísticos por região (não aleatório a cada render — mantém o mapa estável)
const PESO_BASE: Record<(typeof NOMES_REGIAO)[number], number> = {
  'Centro': 140,
  'Zona Norte': 60,
  'Zona Sul': 75,
  'Distrito Industrial': 40,
  'Universidades': 95,
};

const CATEGORIAS_PADRAO = ['Econômico', 'Executivo', 'Premium', 'SUV', 'Moto'];

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export function buildRegioes(
  franquias: Franquia[],
  periodo: PeriodoFiltro,
  categoriaNomes: string[]
): RegiaoStats[] {
  const multiplicador = PERIODO_MULTIPLICADOR[periodo];
  const categorias = categoriaNomes.length > 0 ? categoriaNomes : CATEGORIAS_PADRAO;

  const regioes: RegiaoStats[] = [];
  for (const franquia of franquias) {
    for (const nomeRegiao of NOMES_REGIAO) {
      const [dLat, dLng] = OFFSETS[nomeRegiao];
      const seed = hashSeed(`${franquia.id}-${nomeRegiao}`);
      const variacao = 0.8 + ((seed % 40) / 100); // 0.8x a 1.2x determinístico

      const corridas = Math.round(PESO_BASE[nomeRegiao] * variacao * multiplicador);
      const canceladas = Math.round(corridas * (0.06 + ((seed % 10) / 100)));
      const finalizadas = corridas - canceladas;

      const catDist: Record<string, number> = {};
      let restante = corridas;
      categorias.forEach((cat, idx) => {
        const isLast = idx === categorias.length - 1;
        const fatia = isLast ? restante : Math.round(corridas * (0.4 / (idx + 1.5)));
        catDist[cat] = Math.max(0, fatia);
        restante -= fatia;
      });

      regioes.push({
        id: `${franquia.id}-${nomeRegiao.toLowerCase().replace(/\s+/g, '-')}`,
        nome: nomeRegiao,
        franquiaId: franquia.id,
        franquiaNome: franquia.nome,
        cidade: franquia.cidade,
        estado: franquia.estado,
        lat: franquia.lat + dLat,
        lng: franquia.lng + dLng,
        corridas,
        finalizadas,
        canceladas,
        motoristasAtivos: Math.round(corridas * 0.12),
        passageirosAtivos: Math.round(corridas * 0.35),
        categorias: catDist,
        horariosPico: ['06h às 08h', '11h às 13h', '17h às 20h'],
      });
    }
  }
  return regioes;
}

export interface HeatPoint {
  lat: number;
  lng: number;
  weight: number;
}

// gera múltiplos pontos espalhados ao redor do centro de cada região, ponderados pelo volume de corridas —
// é assim que a HeatmapLayer do Google Maps desenha o "blob" de calor (não usa 1 ponto por região).
export function buildHeatPoints(regioes: RegiaoStats[], metrica: (r: RegiaoStats) => number): HeatPoint[] {
  const points: HeatPoint[] = [];
  for (const regiao of regioes) {
    const valor = metrica(regiao);
    const amostras = Math.max(6, Math.min(60, Math.round(valor / 8)));
    const seed = hashSeed(regiao.id);
    for (let i = 0; i < amostras; i++) {
      const jitterSeed = (seed + i * 97) % 1000;
      const jitterLat = ((jitterSeed % 100) / 100 - 0.5) * 0.018;
      const jitterLng = (((jitterSeed * 7) % 100) / 100 - 0.5) * 0.018;
      points.push({ lat: regiao.lat + jitterLat, lng: regiao.lng + jitterLng, weight: 1 });
    }
  }
  return points;
}

export function topRegioes(regioes: RegiaoStats[], limit = 5): RegiaoStats[] {
  return [...regioes].sort((a, b) => b.corridas - a.corridas).slice(0, limit);
}

export function categoriaMaisUsada(regioes: RegiaoStats[]): string {
  const totals: Record<string, number> = {};
  for (const r of regioes) {
    for (const [cat, qtd] of Object.entries(r.categorias)) {
      totals[cat] = (totals[cat] ?? 0) + qtd;
    }
  }
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? '—';
}
