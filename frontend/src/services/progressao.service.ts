import api from './api';

// Progressão de motoristas — espelha backend/src/progressao (progressao.tipos.ts).

export interface CriteriosDesempenho {
  minCorridas: number;
  notaMin: number;
  aceitacaoMin: number;
  cancelamentoMax: number;
  diasMin: number;
}
export interface PerfilRequisitos extends CriteriosDesempenho { id: string; nome: string; descricao?: string }
export interface RegrasAvaliacao {
  janelaAvaliacoes: number;
  janelaDias: number;
  carenciaCorridas: number;
  minAmostraTaxas: number;
  minAvaliacoesNota: number;
}
export interface BeneficiosNivel { prioridadeDespacho: number; descontoComissaoPp: number; vantagens: string[] }
export interface NivelFidelidade {
  codigo: string; nome: string; cor: string; pontosMin: number;
  aceitacaoMin: number; cancelamentoMax: number; notaMin: number; beneficios: BeneficiosNivel;
}
export interface ConfigNiveis { ativo: boolean; cicloMeses: number; pontosPorCorrida: number; toleranciaPrioridadeKm: number; lista: NivelFidelidade[] }
export interface PoliticaProgressao { ativo: boolean; avaliacao: RegrasAvaliacao; perfis: PerfilRequisitos[]; niveis: ConfigNiveis }
export type SecaoPolitica = 'ativo' | 'avaliacao' | 'perfis' | 'niveis';

export interface RespostaPolitica {
  escopo: 'MATRIZ' | 'FRANQUIA';
  padrao: PoliticaProgressao;
  personalizado: Partial<PoliticaProgressao> | null;
  efetiva: PoliticaProgressao;
  secoesPersonalizadas: SecaoPolitica[];
}

export interface RequisitosVeiculo { anoMinimo?: number | null; modelosAceitos?: string[]; coresAceitas?: string[]; carroceriasAceitas?: string[] }

export interface RequisitoCategoria {
  categoriaId: string; nome: string; vehicleType?: string;
  entrada: boolean; perfilId: string | null; personalizado: CriteriosDesempenho | null;
  veiculo: RequisitosVeiculo | null; ordem: number;
  criteriosEfetivos: CriteriosDesempenho | null;
  motoristas: { ativos: number; emAviso: number; removidos: number };
}

export type StatusCategoria = 'ATIVA' | 'AVISO' | 'REMOVIDA';
export type OrigemCategoria = 'ENTRADA' | 'PROMOCAO' | 'LEGADO' | 'MANUAL';

export interface MetricasMotorista {
  corridasConcluidas: number; nota: number | null; avaliacoes: number;
  aceitacaoPct: number | null; ofertasRespondidas: number;
  cancelamentoPct: number | null; corridasAceitas: number;
  diasPlataforma: number; pontosCiclo: number;
}

export interface ItemCriterio {
  criterio: 'CORRIDAS' | 'DIAS' | 'NOTA' | 'ACEITACAO' | 'CANCELAMENTO';
  rotulo: string; exigido: number; atual: number | null; ok: boolean; semAmostra: boolean; soAcesso: boolean;
}

export interface CategoriaDoMotorista {
  categoriaId: string; nome: string; vehicleType?: string; ordem: number;
  entrada: boolean; automatica: boolean;
  status: StatusCategoria | null; origem: OrigemCategoria | null;
  fixada: boolean; recebendo: boolean; liberada: boolean; recebeCorridas: boolean;
  veiculoCompativel: boolean; motivosVeiculo: string[];
  criterios: ItemCriterio[]; elegivel: boolean;
  aviso: { desde: string; motivo: string | null; corridasFeitas: number; corridasRestantes: number } | null;
  concedidaEm: string | null; removidaEm: string | null;
}

export interface DetalheProgressao {
  motorista: { id: string; nome: string; status: string; tenantId: string };
  progressaoAtiva: boolean;
  metricas: MetricasMotorista;
  calculadoEm: string | null;
  regras: RegrasAvaliacao;
  categorias: CategoriaDoMotorista[];
  nivel: null | {
    atual: NivelFidelidade; indice: number; pontosCiclo: number; pontosPorCorrida: number; conquistadoNoCiclo: string;
    proximo: { codigo: string; nome: string; cor: string; pontosMin: number; faltam: number } | null;
    garantidoAte: string | null; ciclo: { inicio: string; fim: string };
    beneficiosAtivos: boolean; motivoPausa: string | null; niveis: NivelFidelidade[];
  };
  eventos: Array<{ id: string; tipo: string; descricao: string; categoriaId: string | null; nivel: string | null; createdAt: string; manual: boolean }>;
}

export interface ResumoProgressao {
  progressaoAtiva: boolean; niveisAtivos: boolean; motoristasAtivos: number; ultimaAvaliacao: string | null;
  categoriaEntradaConfigurada: boolean;
  categorias: Array<{ categoriaId: string; nome: string; entrada: boolean; automatica: boolean; ativos: number; emAviso: number; removidos: number; ordem: number }>;
  niveis: Array<{ codigo: string; nome: string; cor: string; motoristas: number; comBeneficio: number }>;
  avisos: Array<{ motoristaId: string; motorista: string; categoriaId: string; categoria: string; desde: string; motivo: string | null; corridasFeitas: number; corridasRestantes: number }>;
  eventos: Array<{ id: string; tipo: string; descricao: string; createdAt: string; motoristaId: string; motorista: string }>;
}

export interface MotoristaProgressaoLinha {
  motoristaId: string; nome: string; nivel: NivelFidelidade | null; beneficiosAtivos: boolean;
  metricas: MetricasMotorista | null; calculadoEm: string | null;
  categorias: Array<{ categoriaId: string; nome: string; status: StatusCategoria; origem: OrigemCategoria; fixada: boolean; recebendo: boolean }>;
}

const q = (tenantId?: string) => (tenantId ? { params: { tenantId } } : {});

export const progressaoService = {
  politicaPadrao: () => api.get<RespostaPolitica>('/progressao/politica-padrao').then((r) => r.data),
  salvarPoliticaPadrao: (secoes: Partial<Record<SecaoPolitica, unknown>>) =>
    api.put<RespostaPolitica>('/progressao/politica-padrao', secoes).then((r) => r.data),
  politica: (tenantId?: string) => api.get<RespostaPolitica>('/progressao/politica', q(tenantId)).then((r) => r.data),
  /** Seção com valor `null` = voltar a herdar o padrão da Matriz. */
  salvarPolitica: (tenantId: string | undefined, secoes: Partial<Record<SecaoPolitica, unknown>>) =>
    api.put<RespostaPolitica>('/progressao/politica', secoes, q(tenantId)).then((r) => r.data),

  categorias: (tenantId?: string) => api.get<RequisitoCategoria[]>('/progressao/categorias', q(tenantId)).then((r) => r.data),
  salvarCategoria: (tenantId: string | undefined, categoriaId: string, dto: {
    entrada: boolean; perfilId?: string | null; personalizado?: CriteriosDesempenho | null; veiculo?: RequisitosVeiculo | null; ordem?: number;
  }) => api.put<RequisitoCategoria>(`/progressao/categorias/${categoriaId}`, dto, q(tenantId)).then((r) => r.data),

  resumo: (tenantId?: string) => api.get<ResumoProgressao>('/progressao/resumo', q(tenantId)).then((r) => r.data),
  motoristas: (tenantId: string | undefined, filtro: { busca?: string; categoriaId?: string; status?: string; nivel?: string } = {}) =>
    api.get<MotoristaProgressaoLinha[]>('/progressao/motoristas', { params: { tenantId, ...filtro } }).then((r) => r.data),
  detalhe: (motoristaId: string) => api.get<DetalheProgressao>(`/progressao/motoristas/${motoristaId}`).then((r) => r.data),
  reavaliarMotorista: (motoristaId: string) => api.post<DetalheProgressao>(`/progressao/motoristas/${motoristaId}/reavaliar`).then((r) => r.data),
  conceder: (motoristaId: string, categoriaId: string, motivo?: string) =>
    api.post<DetalheProgressao>(`/progressao/motoristas/${motoristaId}/categorias/${categoriaId}`, { motivo }).then((r) => r.data),
  remover: (motoristaId: string, categoriaId: string, motivo?: string) =>
    api.delete<DetalheProgressao>(`/progressao/motoristas/${motoristaId}/categorias/${categoriaId}`, { data: { motivo } }).then((r) => r.data),
  voltarAutomatico: (motoristaId: string, categoriaId: string) =>
    api.post<DetalheProgressao>(`/progressao/motoristas/${motoristaId}/categorias/${categoriaId}/automatico`).then((r) => r.data),
  reavaliarTenant: (tenantId?: string) =>
    api.post<{ avaliados: number; eventos: number }>('/progressao/reavaliar', null, q(tenantId)).then((r) => r.data),
};

export const ROTULO_STATUS: Record<StatusCategoria, string> = { ATIVA: 'Liberada', AVISO: 'Em aviso', REMOVIDA: 'Removida' };
export const ROTULO_ORIGEM: Record<OrigemCategoria, string> = { ENTRADA: 'Entrada', PROMOCAO: 'Promoção', LEGADO: 'Já atendia', MANUAL: 'Manual' };

export const fmtCriterio = (c: { criterio: ItemCriterio['criterio']; valor: number | null }) => {
  if (c.valor == null) return '—';
  if (c.criterio === 'NOTA') return c.valor.toFixed(2);
  if (c.criterio === 'ACEITACAO' || c.criterio === 'CANCELAMENTO') return `${c.valor}%`;
  return String(c.valor);
};

export const msgErroApi = (e: unknown, fallback: string): string => {
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(' ') : m ?? fallback;
};
