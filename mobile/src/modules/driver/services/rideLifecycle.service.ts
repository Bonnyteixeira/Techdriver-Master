import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Ciclo operacional completo da corrida (Estados 03–10) — todos os endpoints
// aqui já existem e são reais no backend (backend/src/corridas/corridas.controller.ts).
// Nenhum é fabricado/simulado: cada chamada persiste no banco, emite
// WebSocket (RideEventsService) e devolve a Corrida atualizada.

// P0-10 / F6-03 — o app NÃO manda mais distância, duração nem taxa de espera:
// o servidor mede o trajeto real (trilha de GPS da viagem / rota real),
// a duração pelo próprio relógio e a espera pelo tempo no embarque. Só o
// pedágio é declarado pelo motorista (validado no servidor).
export interface FinalizarCorridaPayload {
  pedagios?: number;
}

export function montarPayloadFinalizar(pedagios: number | null | undefined): FinalizarCorridaPayload {
  const n = Number(pedagios);
  return Number.isFinite(n) && n > 0 ? { pedagios: Math.round(n * 100) / 100 } : {};
}

// Formato devolvido por iniciar/finalizar/status/cancelar — é a entidade
// Corrida "crua" do backend (snake_case→camelCase já resolvido pelo Nest),
// diferente do RideAcceptedDto (que é um resumo pra tela). Usado só pelos
// campos que o resumo final (RideFinishCard/RideRatingScreen) precisa exibir.
export interface CorridaRaw {
  id: string;
  status: string;
  tarifaBase: number | null;
  valorTotal: number | null;
  comissaoPlataforma: number | null;
  valorMotorista: number | null;
  pedagios: number | null;
  taxaEspera: number | null;
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  destinoEndereco: string;
  origemEndereco: string;
  pagamentoMetodo: string | null;
  // RN-064 — corrida em dinheiro: PENDENTE até o motorista confirmar.
  dinheiroStatus?: 'PENDENTE' | 'RECEBIDO' | 'NAO_PAGO' | 'REGULARIZADO' | null;
  dinheiroValorRecebido?: number | null;
  dinheiroTroco?: number | null;
}

/**
 * RN-064 / TELA-31 — troco só para EXIBIR enquanto o motorista digita; o
 * troco que vale é o calculado no servidor. null = valor menor que o total.
 */
export function trocoPrevisto(total: number | null | undefined, recebido: number | null | undefined): number | null {
  const t = Number(total) || 0;
  if (recebido == null || !Number.isFinite(Number(recebido))) return 0;
  const r = Math.round(Number(recebido) * 100) / 100;
  if (r < t) return null;
  return Math.round((r - t) * 100) / 100;
}

/** RN-064 — a corrida finalizada em dinheiro ainda espera o motorista registrar o recebimento? */
export function precisaConfirmarDinheiro(corrida: CorridaRaw | null | undefined): boolean {
  return !!corrida && corrida.pagamentoMetodo === 'DINHEIRO' && corrida.dinheiroStatus === 'PENDENTE';
}

/** Converte o texto digitado ("50,00", "50.5", "") em número; vazio = recebeu o valor exato. */
export function lerValorDigitado(texto: string): number | null {
  const limpo = texto.trim().replace(/\s/g, '').replace(',', '.');
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

export const rideLifecycleService = {
  // Estado 03 — Deslocamento até embarque.
  async aCaminho(corridaId: string): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_STATUS(corridaId), { status: 'MOTORISTA_A_CAMINHO' });
    return data.data;
  },

  // Estado 04 — Cheguei ao Local. lat/lng best-effort (nunca bloqueia o botão
  // por falta de GPS, mesmo espírito de driverAccepted).
  async chegar(corridaId: string, lat?: number | null, lng?: number | null): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_STATUS(corridaId), {
      status: 'MOTORISTA_CHEGOU', latitude: lat ?? undefined, longitude: lng ?? undefined,
    });
    return data.data;
  },

  // Estado 06 — Iniciar Corrida.
  async iniciar(corridaId: string): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_INICIAR(corridaId));
    return data.data;
  },

  // Estado 09 — Finalização.
  async finalizar(corridaId: string, payload: FinalizarCorridaPayload): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_FINALIZAR(corridaId), payload);
    return data.data;
  },

  // RN-064 / TELA-31 — "Recebi" (com o valor entregue; troco no servidor) ou
  // "Passageiro não pagou". Repetir o mesmo registro é sucesso no servidor.
  async confirmarDinheiro(corridaId: string, payload: { recebido: boolean; valorRecebido?: number }): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_DINHEIRO(corridaId), payload);
    return data.data;
  },

  // Dinâmica de paradas — sub-estado de EM_ANDAMENTO (ver corrida.entity.ts,
  // "chegadaAt"/"concluidaAt" dentro de cada item de `paradas`, não um
  // CorridaStatus novo).
  async chegarNaParada(corridaId: string, index: number): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_PARADA_CHEGAR(corridaId, index));
    return data.data;
  },

  async concluirParada(corridaId: string, index: number): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_PARADA_CONCLUIR(corridaId, index));
    return data.data;
  },

  // Estado 05 — Cancelar por ausência (passageiro não apareceu no embarque).
  async cancelarPorAusencia(corridaId: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_CANCELAR(corridaId), { motivo: 'PASSAGEIRO_AUSENTE' });
  },

  // Estado 10 — Avaliação do Passageiro pelo motorista.
  async avaliar(corridaId: string, score: number, comentario?: string, tags?: string[]): Promise<void> {
    await api.patch(Endpoints.CORRIDA_AVALIAR(corridaId), { score, comentario, ...(tags?.length ? { tags } : {}) });
  },
};
