// Tela Forma de Pagamento — espelha backend/src/passenger-payment-methods
// (self-service sobre PassengerPixKey/PassengerCardToken/Passageiro), não o
// wizard de onboarding — os métodos aqui já existem, cadastrados lá ou
// nesta própria tela.

export type PixKeyType = 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM';

// Mesmos 5 valores de backend/src/corridas/entities/corrida.entity.ts
// (Corrida.PagamentoMetodo) — nunca duplicar a lista à parte.
export type RidePaymentMethod = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'CARTEIRA_DIGITAL' | 'DINHEIRO';

export interface PassengerPixKeyDto {
  id: string;
  keyType: PixKeyType;
  keyValue: string;
  isPrincipal: boolean;
  createdAt: string;
}

export type PassengerCardTipo = 'CREDITO' | 'DEBITO';

// Nunca inclui o token do gateway (gatewayToken) — o backend já remove essa
// coluna de toda resposta, nunca sai do servidor.
export interface PassengerCardDto {
  id: string;
  brand: string | null;
  last4: string | null;
  holderName: string | null;
  expMonth: number | null;
  expYear: number | null;
  isPrincipal: boolean;
  tipo: PassengerCardTipo;
}

export interface PaymentMethodsOverviewDto {
  aceitaDinheiro: boolean;
  metodoPagamentoPadrao: RidePaymentMethod | null;
  pixKeys: PassengerPixKeyDto[];
  cards: PassengerCardDto[];
}
