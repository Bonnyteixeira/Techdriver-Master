import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Progressão do motorista ("Minha evolução"). Tudo vem calculado do servidor
// (GET /progressao/me) — categorias liberadas, critérios de cada categoria,
// aviso com a carência restante e o nível de fidelidade. O app só exibe e
// liga/desliga o recebimento de uma categoria (PATCH /progressao/me/categorias/:id).

export type StatusCategoria = 'ATIVA' | 'AVISO' | 'REMOVIDA';
export type OrigemCategoria = 'ENTRADA' | 'PROMOCAO' | 'LEGADO' | 'MANUAL';
export type Criterio = 'CORRIDAS' | 'DIAS' | 'NOTA' | 'ACEITACAO' | 'CANCELAMENTO';

export interface ItemCriterio {
  criterio: Criterio;
  rotulo: string;
  exigido: number;
  atual: number | null;
  ok: boolean;
  semAmostra: boolean;
  soAcesso: boolean;
}

export interface CategoriaProgressao {
  categoriaId: string;
  nome: string;
  vehicleType?: string;
  ordem: number;
  entrada: boolean;
  automatica: boolean;
  status: StatusCategoria | null;
  origem: OrigemCategoria | null;
  fixada: boolean;
  recebendo: boolean;
  liberada: boolean;
  recebeCorridas: boolean;
  veiculoCompativel: boolean;
  motivosVeiculo: string[];
  criterios: ItemCriterio[];
  elegivel: boolean;
  aviso: { desde: string; motivo: string | null; corridasFeitas: number; corridasRestantes: number } | null;
}

export interface NivelFidelidade {
  codigo: string;
  nome: string;
  cor: string;
  pontosMin: number;
  aceitacaoMin: number;
  cancelamentoMax: number;
  notaMin: number;
  beneficios: { prioridadeDespacho: number; descontoComissaoPp: number; vantagens: string[] };
}

export interface MinhaEvolucao {
  progressaoAtiva: boolean;
  metricas: {
    corridasConcluidas: number; nota: number | null; avaliacoes: number;
    aceitacaoPct: number | null; ofertasRespondidas: number;
    cancelamentoPct: number | null; corridasAceitas: number;
    diasPlataforma: number; pontosCiclo: number;
  };
  calculadoEm: string | null;
  regras: { janelaAvaliacoes: number; janelaDias: number; carenciaCorridas: number; minAmostraTaxas: number; minAvaliacoesNota: number };
  categorias: CategoriaProgressao[];
  nivel: null | {
    atual: NivelFidelidade;
    indice: number;
    pontosCiclo: number;
    pontosPorCorrida: number;
    proximo: { codigo: string; nome: string; cor: string; pontosMin: number; faltam: number } | null;
    garantidoAte: string | null;
    ciclo: { inicio: string; fim: string };
    beneficiosAtivos: boolean;
    motivoPausa: string | null;
    niveis: NivelFidelidade[];
  };
  eventos: Array<{ id: string; tipo: string; descricao: string; createdAt: string }>;
}

const desembrulhar = <T,>(data: any): T => (data?.data ?? data) as T;

export const progressionService = {
  async obter(): Promise<MinhaEvolucao> {
    const { data } = await api.get(Endpoints.PROGRESSAO_ME);
    return desembrulhar<MinhaEvolucao>(data);
  },
  async alterarRecebimento(categoriaId: string, recebendo: boolean): Promise<MinhaEvolucao> {
    const { data } = await api.patch(Endpoints.PROGRESSAO_ME_CATEGORIA(categoriaId), { recebendo });
    return desembrulhar<MinhaEvolucao>(data);
  },
};

export function formatarCriterio(criterio: Criterio, valor: number | null): string {
  if (valor == null) return '—';
  if (criterio === 'NOTA') return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (criterio === 'ACEITACAO' || criterio === 'CANCELAMENTO') return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  return valor.toLocaleString('pt-BR');
}

/** 0–1: quanto do critério já foi cumprido (cancelamento: quanto menor, melhor). */
export function progressoCriterio(i: ItemCriterio): number {
  if (i.ok) return 1;
  if (i.atual == null || i.exigido <= 0) return 0;
  if (i.criterio === 'CANCELAMENTO') return Math.max(0, Math.min(1, i.exigido / i.atual));
  return Math.max(0, Math.min(1, i.atual / i.exigido));
}

export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString('pt-BR');
}
