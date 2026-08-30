import { timingSafeEqual } from 'crypto';

// Certificação de produção (Financeiro — Fase 12, webhooks): comparação de
// segredo/assinatura em tempo constante. `===` sobre uma string vaza, em
// teoria, quanto do prefixo bateu através do tempo de execução — já era
// evitado em Stripe/Pagar.me (timingSafeEqual inline), mas Asaas/Efí/
// Mercado Pago/PagBank ainda comparavam com `===` puro. Extraído aqui como
// helper único reaproveitado pelos 6 adapters, em vez de cada um reimplementar
// o mesmo par length-check + timingSafeEqual.
export function constantTimeEqual(received: string | undefined | null, expected: string | undefined | null): boolean {
  if (!received || !expected) return false;
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
