import api from "./api";

export type CorridaStatus =
  | "SOLICITADA"
  // EST-07 — pré-autorização do cartão em curso (antes da busca).
  | "AGUARDANDO_PAGAMENTO"
  | "BUSCANDO_MOTORISTA"
  | "MOTORISTA_ACEITO"
  | "MOTORISTA_A_CAMINHO"
  | "MOTORISTA_CHEGOU"
  | "EM_ANDAMENTO"
  | "FINALIZADA"
  | "CANCELADA";

export type PagamentoMetodo = "PIX" | "CARTAO_CREDITO" | "CARTAO_DEBITO" | "CARTEIRA_DIGITAL" | "DINHEIRO";
export type PagamentoStatusCorrida = "PENDENTE" | "APROVADO" | "RECUSADO" | "ESTORNADO";

export type CancelamentoMotivo =
  | "PASSAGEIRO_CANCELOU"
  | "MOTORISTA_CANCELOU"
  | "TEMPO_ESGOTADO"
  | "PROBLEMA_TECNICO"
  | "MOTORISTA_NAO_ENCONTRADO"
  | "PASSAGEIRO_AUSENTE";

export interface Corrida {
  id: string;
  tenantId: string;
  passageiroId: string;
  motoristaId: string | null;
  veiculoId: string | null;
  status: CorridaStatus;

  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;

  distanciaKm: number | null;
  duracaoMinutos: number | null;

  tarifaBase: number | null;
  tarifaDinamicaMultiplicador: number;
  valorTotal: number | null;
  comissaoPlataforma: number | null;
  valorMotorista: number | null;
  pagamentoMetodo: PagamentoMetodo | null;
  pagamentoStatus: PagamentoStatusCorrida;

  ratingPassageiro: number | null;
  ratingMotorista: number | null;
  comentarioPassageiro: string | null;

  cancelamentoMotivo: CancelamentoMotivo | null;
  cancelamentoDescricao: string | null;

  aceitoAt: string | null;
  iniciadoAt: string | null;
  finalizadoAt: string | null;
  canceladoAt: string | null;

  createdAt: string;
  updatedAt: string;

  // Nomes já resolvidos pela listagem do painel (GET /corridas) — null quando
  // não há (ex.: corrida ainda sem motorista).
  passageiroNome?: string | null;
  motoristaNome?: string | null;
  categoriaNome?: string | null;

  // Campos do registro completo (GET /corridas/:id) — usados na página de detalhes.
  categoriaId?: string | null;
  paradas?: { endereco: string; lat: number; lng: number; chegadaAt?: string | null }[] | null;
  observacaoPassageiro?: string | null;
  cupomCodigo?: string | null;
  descontoCupom?: number | null;
  tarifaDinamicaValorFixo?: number | null;
  taxaEspera?: number | null;
  pedagios?: number | null;
  multaCancelamentoValor?: number | null;
  multaCancelamentoMotivo?: string | null;
  metodoDespacho?: string | null;
  dispatchWave?: number | null;
  raioAtualKm?: number | null;
  arrivedAt?: string | null;
  waitingStartedAt?: string | null;
  aprovacaoOperacionalStatus?: "NAO_REQUERIDA" | "PENDENTE" | "APROVADA" | "REJEITADA";
  aprovacaoOperacionalMotivo?: string | null;
}

/** Resumo do período no histórico de um motorista (GET /corridas?motoristaId=…). */
export interface ResumoPeriodoCorridas {
  finalizadas: number;
  canceladas: number;
  ganhos: number;
  km: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listarCorridas(params?: {
  tenantId?: string;
  passageiroId?: string;
  motoristaId?: string;
  status?: CorridaStatus;
  page?: number;
  limit?: number;
  /** Instantes ISO — período pela data da solicitação. */
  dataInicial?: string;
  dataFinal?: string;
  /** Código, nome do passageiro ou do motorista (no servidor). */
  busca?: string;
  /** Trecho de endereço de origem ou destino (no servidor). */
  endereco?: string;
  categoriaId?: string;
}): Promise<PaginatedResponse<Corrida> & { resumo?: ResumoPeriodoCorridas }> {
  const { data } = await api.get("/corridas", { params });
  return data as PaginatedResponse<Corrida> & { resumo?: ResumoPeriodoCorridas };
}

/** Ponto da trilha de GPS da corrida (tracking_locations). */
export interface PontoTrilha {
  latitude: number;
  longitude: number;
  speed?: number | null;
  recordedAt: string;
}

/** Trajeto real percorrido (GET /tracking/:rideId/history) — vazio se a corrida não tiver trilha. */
export async function trilhaDaCorrida(id: string, limite = 2000): Promise<PontoTrilha[]> {
  const { data } = await api.get(`/tracking/${id}/history`, { params: { limit: limite } });
  return ((data.data ?? []) as PontoTrilha[]).map((p) => ({ ...p, latitude: Number(p.latitude), longitude: Number(p.longitude) }));
}

export async function buscarCorrida(id: string): Promise<Corrida> {
  const { data } = await api.get(`/corridas/${id}`);
  return data.data as Corrida;
}

export interface CorridasStats {
  total: number;
  emAndamento: number;
  finalizadas: number;
  canceladas: number;
  receitaTotal: number;
  // GATE IA & INSIGHTS v2 — agregações reais em SQL (sem cap de linhas), ver
  // CorridasService.getStats no backend. Opcionais só porque outros
  // consumidores mais antigos de /corridas/stats não os leem.
  demandaPorHora?: { label: string; value: number }[];
  demandaPorEndereco?: { label: string; value: number }[];
  corridasPorDia?: { label: string; value: number }[];
  tempoMedioAceiteMin?: number | null;
}

export async function estatisticasCorridas(tenantId?: string): Promise<CorridasStats> {
  const { data } = await api.get("/corridas/stats", { params: { tenantId } });
  return data.data as CorridasStats;
}

export async function motoristasRanking(tenantId?: string): Promise<{ nome: string; taxa: number }[]> {
  const { data } = await api.get("/corridas/motoristas-ranking", { params: { tenantId } });
  return data.data as { nome: string; taxa: number }[];
}

export interface TendenciaOperacional {
  janelaDias: 30 | 90 | 180;
  serie: { data: string; valor: number }[];
  totalAtual: number;
  totalAnterior: number;
  variacaoVolumePct: number | null;
  taxaCancelamentoAtual: number;
  variacaoCancelamentoPP: number | null;
}

export async function tendenciaOperacional(tenantId: string | undefined, dias: 30 | 90 | 180): Promise<TendenciaOperacional> {
  const { data } = await api.get("/corridas/tendencia", { params: { tenantId, dias } });
  return data.data as TendenciaOperacional;
}

export async function cancelarCorrida(id: string, motivo: CancelamentoMotivo, descricao?: string): Promise<Corrida> {
  const { data } = await api.patch(`/corridas/${id}/cancelar`, { motivo, descricao });
  return data.data as Corrida;
}

export async function criarCorrida(payload: {
  tenantId: string;
  passageiroId: string;
  origemEndereco: string;
  origemLat?: number;
  origemLng?: number;
  destinoEndereco: string;
  destinoLat?: number;
  destinoLng?: number;
  pagamentoMetodo?: PagamentoMetodo;
}): Promise<Corrida> {
  const { data } = await api.post("/corridas", payload);
  return data.data as Corrida;
}

export async function aceitarCorrida(id: string, motoristaId: string, veiculoId: string): Promise<Corrida> {
  const { data } = await api.patch(`/corridas/${id}/aceitar`, { motoristaId, veiculoId });
  return data.data as Corrida;
}

export interface EstimativaCorrida {
  distanciaKm: number;
  tempoMin: number;
  categoria: { id: string; name: string; iconUrl: string | null } | null;
  tarifaBase: number;
  totalServicos: number;
  taxasAdicionais: number;
  acrescimoPercentual: number;
  acrescimoFixo: number;
  total: number;
  descontoCupom: number;
  cupomMensagem: string | null;
}

// Fonte ÚNICA de tarifa (PricingEngine). A Central de Atendimento consome isto —
// nunca recalcula tarifa/adicional dinâmico no cliente (auditoria A-A1).
export async function estimarCorrida(payload: {
  tenantId: string;
  origemLat: number;
  origemLng: number;
  destinoLat: number;
  destinoLng: number;
  categoriaId?: string;
  serviceOptionIds?: string[];
}): Promise<EstimativaCorrida> {
  const { data } = await api.post("/corridas/estimar", payload);
  return data.data as EstimativaCorrida;
}

// Linha do tempo real do ciclo operacional (backend/src/ride-events) —
// consumida por VisualizarCorridaModal. `event` usa os mesmos 8 nomes
// emitidos via WebSocket (ride:<id>): RIDE_ACCEPTED, DRIVER_EN_ROUTE,
// DRIVER_ARRIVED, WAITING_PASSENGER, RIDE_STARTED, RIDE_IN_PROGRESS,
// RIDE_FINISHING, RIDE_COMPLETED.
export interface RideEvent {
  id: string;
  rideId: string;
  tenantId: string;
  event: string;
  latitude: number | null;
  longitude: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export async function listarEventosCorrida(id: string): Promise<RideEvent[]> {
  const { data } = await api.get(`/corridas/${id}/eventos`);
  return data.data as RideEvent[];
}

export interface ResumoGanhosMotorista {
  period: "today" | "week" | "month" | "custom";
  /** Período efetivamente calculado (custom: o informado). */
  intervalo?: { desde: string; ate: string | null };
  total: number;
  corridas: number;
  ticketMedio: number;
  km: number;
  taxaCancelamento: number;
  porCategoria: { categoriaId: string; nome: string; total: number; corridas: number; pct: number }[];
  porServico: { servicoId: string; nome: string; total: number; corridas: number }[];
  comparativoSemana: { atual: number; anterior: number };
  series: { label: string; value: number }[];
}

/** `period: "custom"` exige `intervalo` (instantes ISO calculados no fuso de quem consulta). */
export async function buscarGanhosMotorista(
  motoristaId: string,
  period: ResumoGanhosMotorista["period"] = "week",
  intervalo?: { dataInicial: string; dataFinal: string },
): Promise<ResumoGanhosMotorista> {
  const { data } = await api.get(`/corridas/motorista/${motoristaId}/ganhos`, { params: { period, ...(period === "custom" ? intervalo : {}) } });
  return data.data as ResumoGanhosMotorista;
}

// Hardening P-03: PATCH /corridas/:id é administrativo (papéis Matriz/Franquia,
// escopo de tenant) e só corrige metadados de exibição. Dinheiro, status de
// pagamento, motorista/veículo e avaliações têm cada um o seu fluxo guardado
// (finalizar / dispatch / POST /ratings) — nunca por esta rota.
export async function atualizarCorrida(id: string, payload: Partial<{
  distanciaKm: number; duracaoMinutos: number;
}>): Promise<Corrida> {
  const { data } = await api.patch(`/corridas/${id}`, payload);
  return data.data as Corrida;
}
