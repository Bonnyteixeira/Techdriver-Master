import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RideAcceptedDto, CorridaMensagemTexto } from '../types/rideAccepted.types';
import type { EtaCorrida } from '@modules/passenger/rides/etaCorrida';

export const rideAcceptedService = {
  // null = motorista Online sem corrida aceita em andamento (estado normal, não erro).
  async getAtual(): Promise<RideAcceptedDto | null> {
    const { data } = await api.get(Endpoints.CORRIDA_ACEITA_ATUAL);
    return data.data;
  },

  // Card 02 — Mensagem Rápida. Unidirecional (motorista → passageiro): grava
  // de verdade no backend, mas o Passageiro ainda não tem app/login pra
  // receber (ver CLAUDE.md — próxima etapa).
  // RN-061 — pede ao servidor um número mascarado para ligar ao passageiro.
  async abrirLigacao(corridaId: string): Promise<{ numeroMascarado: string; expiraEm: string }> {
    const { data } = await api.post(Endpoints.CORRIDA_LIGAR(corridaId));
    return data.data;
  },

  async enviarMensagemRapida(corridaId: string, texto: CorridaMensagemTexto): Promise<void> {
    await api.patch(Endpoints.CORRIDA_MENSAGEM_RAPIDA(corridaId), { texto });
  },

  // F5-02 / F5-08 — ETA e rota real até o alvo da fase (null sem posição recente).
  async getEta(corridaId: string): Promise<EtaCorrida | null> {
    const { data } = await api.get(Endpoints.CORRIDA_ETA(corridaId));
    return data.data ?? null;
  },
};
