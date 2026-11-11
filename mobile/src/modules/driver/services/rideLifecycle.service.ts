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
  // RN-058 — a taxa de espera não é mais enviada: o servidor a fecha no embarque.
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

// TELA-32 / F6-07 — resumo da corrida montado pelo servidor só do que o
// fechamento gravou: as linhas somam o total; total − comissão = ganho.
export interface ResumoMotorista {
  corridaId: string;
  finalizadoAt: string | null;
  itens: { codigo: string; descricao: string; valor: number }[];
  total: number;
  cupom: { codigo: string | null; desconto: number; absorvidoPor: 'FRANQUIA' } | null;
  comissao: { valor: number; percentual: number | null; modelo: string | null };
  ganhoMotorista: number;
  pagamento: {
    metodo: string | null;
    dinheiro: { status: string | null; recebidoEmMaos: number; valorEntregue: number | null; troco: number | null; devidoAFranquia: number } | null;
  };
  trajeto: { distanciaKm: number | null; duracaoMinutos: number | null; fonteDistancia: string | null; criterioValorFinal: string | null; valorCotado: number | null };
}

/**
 * F6-01 — 409 de finalizar() numa corrida que JÁ fechou (a resposta do 1º
 * envio se perdeu, toque duplo): é sucesso — o app reabre o resumo.
 */
export function finalizarJaConcluido(err: unknown): boolean {
  const r = (err as { response?: { status?: number; data?: { code?: string; message?: unknown } } })?.response;
  if (r?.status !== 409) return false;
  return r.data?.code === 'CORRIDA_JA_FINALIZADA' || /já.{0,8}finaliz/i.test(String(r.data?.message ?? ''));
}

/**
 * F6-01 — depois do 409 do retry não há a Corrida da resposta perdida: os
 * campos que o recibo/recebimento usam vêm do resumo do servidor.
 */
export function corridaDoResumo(r: ResumoMotorista, ride: { origemEndereco: string; destinoEndereco: string }): CorridaRaw {
  const item = (codigo: string) => r.itens.find((i) => i.codigo === codigo)?.valor ?? null;
  return {
    id: r.corridaId, status: 'FINALIZADA',
    tarifaBase: item('TARIFA_BASE'), valorTotal: r.total, comissaoPlataforma: r.comissao.valor, valorMotorista: r.ganhoMotorista,
    pedagios: item('PEDAGIOS'), taxaEspera: item('TAXA_ESPERA'),
    distanciaKm: r.trajeto.distanciaKm, duracaoMinutos: r.trajeto.duracaoMinutos,
    origemEndereco: ride.origemEndereco, destinoEndereco: ride.destinoEndereco,
    pagamentoMetodo: r.pagamento.metodo,
    dinheiroStatus: (r.pagamento.dinheiro?.status as CorridaRaw['dinheiroStatus']) ?? null,
    dinheiroValorRecebido: r.pagamento.dinheiro?.valorEntregue ?? null,
    dinheiroTroco: r.pagamento.dinheiro?.troco ?? null,
  };
}

const MODELO_LABEL: Record<string, string> = {
  COMMISSION: 'Comissão', HYBRID: 'Híbrido', DAILY_FEE: 'Diária', MONTHLY_SUBSCRIPTION: 'Assinatura', DEFAULT: 'Regra da franquia',
};
const MOTIVO_LABEL: Record<string, string> = {
  DIARIA_NAO_PAGA: 'diária não paga', ASSINATURA_EM_ATRASO: 'assinatura em atraso', SEM_PLANO: 'sem plano',
};

/** Rótulo do modelo de cobrança aplicado ("Comissão 20%", "Diária 0%", "Regra da franquia 20% (diária não paga)"). */
export function rotuloModelo(c: ResumoMotorista['comissao']): string {
  const [tipo, motivo] = (c.modelo ?? '').split(':');
  const base = MODELO_LABEL[tipo] ?? 'Comissão';
  const pct = c.percentual != null ? ` ${String(c.percentual).replace('.', ',')}%` : '';
  return `${base}${pct}${motivo && MOTIVO_LABEL[motivo] ? ` (${MOTIVO_LABEL[motivo]})` : ''}`;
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

  // TELA-32 / F6-01 — resumo reabrível (depois do 409 do retry, ou pelo histórico).
  async resumoMotorista(corridaId: string): Promise<ResumoMotorista> {
    const { data } = await api.get(Endpoints.CORRIDA_RESUMO_MOTORISTA(corridaId));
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
