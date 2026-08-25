import { RidePaymentMethod } from '../payments/payment.types';

export interface ResolvedDefaultMethod {
  metodo: RidePaymentMethod;
  cardId?: string;
}

// Só o mínimo que a regra precisa (id + isPrincipal) — deixa quem chama
// passar tanto o PassengerCardDto completo (Tela Forma de Pagamento) quanto
// a lista enxuta que RideRequestScreen já carrega (ride-request.service.ts).
export interface CardForDefaultResolution {
  id: string;
  isPrincipal: boolean;
}

// Única fonte da regra "qual método usar por padrão" — usada tanto pela
// Tela Forma de Pagamento (pra exibir o que está valendo agora) quanto por
// RideRequestScreen (pra pré-selecionar de verdade na solicitação de
// corrida). Nunca duplicar esta lógica em outro lugar.
//
// Prioridade:
//  1) Carteira automática — se ligada e o saldo cobrir (ou não houver valor
//     estimado ainda, ex.: preview antes de escolher destino), vence
//     qualquer método padrão escolhido (é a promessa do switch "usar saldo
//     automaticamente").
//  2) Método padrão explícito (Tela Forma de Pagamento) — só se ainda
//     disponível: CARTAO_* precisa de um cartão principal salvo; DINHEIRO
//     precisa de aceitaDinheiro ligado.
//  3) Heurístico antigo (nunca deixa o passageiro sem nada pré-selecionado):
//     Dinheiro (se aceito) → cartão principal (se houver) → Pix.
export function resolveDefaultPaymentMethod(params: {
  metodoPagamentoPadrao: RidePaymentMethod | null;
  cards: CardForDefaultResolution[];
  aceitaDinheiro: boolean;
  usarCarteiraAutomaticamente: boolean;
  walletBalance: number;
  estimatedFare?: number;
}): ResolvedDefaultMethod {
  const { metodoPagamentoPadrao, cards, aceitaDinheiro, usarCarteiraAutomaticamente, walletBalance, estimatedFare } = params;
  const principalCard = cards.find((c) => c.isPrincipal) ?? cards[0] ?? null;

  const carteiraCobre = walletBalance > 0 && (estimatedFare === undefined || walletBalance >= estimatedFare);
  if (usarCarteiraAutomaticamente && carteiraCobre) {
    return { metodo: 'CARTEIRA_DIGITAL' };
  }

  if (metodoPagamentoPadrao === 'CARTAO_CREDITO' || metodoPagamentoPadrao === 'CARTAO_DEBITO') {
    if (principalCard) return { metodo: metodoPagamentoPadrao, cardId: principalCard.id };
  } else if (metodoPagamentoPadrao === 'DINHEIRO') {
    if (aceitaDinheiro) return { metodo: 'DINHEIRO' };
  } else if (metodoPagamentoPadrao === 'PIX' || metodoPagamentoPadrao === 'CARTEIRA_DIGITAL') {
    return { metodo: metodoPagamentoPadrao };
  }

  if (aceitaDinheiro) return { metodo: 'DINHEIRO' };
  if (principalCard) return { metodo: 'CARTAO_CREDITO', cardId: principalCard.id };
  return { metodo: 'PIX' };
}
