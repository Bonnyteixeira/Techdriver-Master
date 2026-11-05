import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Ciclo operacional completo da corrida (Estados 03–10) — todos os endpoints
// aqui já existem e são reais no backend (backend/src/corridas/corridas.controller.ts).
// Nenhum é fabricado/simulado: cada chamada persiste no banco, emite
// WebSocket (RideEventsService) e devolve a Corrida atualizada.

export interface FinalizarCorridaPayload {
  distanciaKm: number;
  duracaoMinutos: number;
  pedagios?: number;
  // RN-058 — a taxa de espera não é mais enviada: o servidor a fecha no embarque.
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

  // Estado 06 — Iniciar Corrida. P0-20: PIN/código de embarque digitados pelo
  // motorista (o que o passageiro mostrar) quando a corrida os exige.
  async iniciar(corridaId: string, embarque: { pin?: string; codigoEmbarque?: string } = {}): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_INICIAR(corridaId), embarque);
    return data.data;
  },

  // Estado 09 — Finalização.
  async finalizar(corridaId: string, payload: FinalizarCorridaPayload): Promise<CorridaRaw> {
    const { data } = await api.patch(Endpoints.CORRIDA_FINALIZAR(corridaId), payload);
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

  // TELA-24 / RN-056 — desistência do motorista antes do embarque: o servidor
  // devolve a corrida à busca (sem ele) e o motivo escolhido vai em descricao.
  async cancelarComoMotorista(corridaId: string, descricao: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_CANCELAR(corridaId), { motivo: 'MOTORISTA_CANCELOU', descricao });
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
