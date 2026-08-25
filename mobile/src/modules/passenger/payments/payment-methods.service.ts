import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import {
  PaymentMethodsOverviewDto, PassengerPixKeyDto, PassengerCardDto, PixKeyType, RidePaymentMethod, PassengerCardTipo,
} from './payment.types';

// Tela Forma de Pagamento — self-service sobre os métodos que o passageiro
// já cadastrou (onboarding ou aqui mesmo). Cada método aqui bate 1:1 num
// endpoint real de backend/src/passenger-payment-methods (auditado antes de
// escrever qualquer coisa, ver plano da feature) — nunca um serviço
// paralelo ao que o Wizard de Pagamento já usa.
export const paymentMethodsService = {
  async getOverview(): Promise<PaymentMethodsOverviewDto> {
    const { data } = await api.get(Endpoints.PASSENGER_PAYMENT_METHODS);
    return data.data;
  },

  async setAceitaDinheiro(aceitaDinheiro: boolean): Promise<void> {
    await api.patch(Endpoints.PASSENGER_CASH_PREFERENCE, { aceitaDinheiro });
  },

  async setMetodoPadrao(metodo: RidePaymentMethod): Promise<void> {
    await api.patch(Endpoints.PASSENGER_DEFAULT_PAYMENT_METHOD, { metodo });
  },

  // ─── Chaves Pix (reembolso/estorno — nunca usadas pra cobrar uma corrida,
  // o pagamento via Pix é sempre uma cobrança dinâmica) ────────────────────
  async listPixKeys(): Promise<PassengerPixKeyDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_PIX_KEYS);
    return data.data;
  },

  async createPixKey(input: { keyType: PixKeyType; keyValue: string }): Promise<PassengerPixKeyDto> {
    const { data } = await api.post(Endpoints.PASSENGER_PIX_KEYS, input);
    return data.data;
  },

  async updatePixKey(id: string, input: { keyType: PixKeyType; keyValue: string }): Promise<PassengerPixKeyDto> {
    const { data } = await api.patch(Endpoints.PASSENGER_PIX_KEY_BY_ID(id), input);
    return data.data;
  },

  async deletePixKey(id: string): Promise<void> {
    await api.delete(Endpoints.PASSENGER_PIX_KEY_BY_ID(id));
  },

  async definirPixPrincipal(id: string): Promise<PassengerPixKeyDto> {
    const { data } = await api.patch(Endpoints.PASSENGER_PIX_KEY_PRINCIPAL(id));
    return data.data;
  },

  // ─── Cartões tokenizados (nunca número/CVV completos — só o que o
  // gateway devolve depois da tokenização) ──────────────────────────────────
  async listCards(): Promise<PassengerCardDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_CARDS);
    return data.data;
  },

  async tokenizeCard(payload: {
    holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string; holderDocument: string; tipo: PassengerCardTipo;
  }): Promise<PassengerCardDto> {
    const { data } = await api.post(Endpoints.PASSENGER_CARDS, payload);
    return data.data;
  },

  async deleteCard(id: string): Promise<void> {
    await api.delete(Endpoints.PASSENGER_CARD_BY_ID(id));
  },

  async definirCartaoPrincipal(id: string): Promise<PassengerCardDto> {
    const { data } = await api.patch(Endpoints.PASSENGER_CARD_PRINCIPAL(id));
    return data.data;
  },
};
