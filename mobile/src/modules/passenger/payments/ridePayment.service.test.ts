// Etapa 2 — regras de tela do pagamento da corrida (o app só reflete o servidor).
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import {
  ridePaymentService, opcaoDisponivel, cartoesDoMetodo, cartaoInicial, novaChaveIdempotencia,
  destinoAposSolicitar, etapaPagamento, estadoPix, segundosRestantes, mmss,
} from './ridePayment.service';

const cards = [
  { id: 'c1', brand: 'visa', last4: '1111', holderName: null, expMonth: 1, expYear: 2030, isPrincipal: false, tipo: 'CREDITO' as const },
  { id: 'c2', brand: 'master', last4: '2222', holderName: null, expMonth: 1, expYear: 2030, isPrincipal: true, tipo: 'CREDITO' as const },
  { id: 'c3', brand: 'elo', last4: '3333', holderName: null, expMonth: 1, expYear: 2030, isPrincipal: false, tipo: 'DEBITO' as const },
];

describe('RN-045 / CAP-02 — formas de pagamento vindas do servidor', () => {
  const config = {
    metodos: [
      { metodo: 'PIX' as const, disponivel: true },
      { metodo: 'DINHEIRO' as const, disponivel: false, motivo: 'Forma de pagamento não aceita nesta cidade.' },
    ],
    cartao: null, pix: null,
  };
  it('método recusado pela cidade aparece indisponível com o motivo do servidor', () => {
    expect(opcaoDisponivel(config, 'DINHEIRO')).toEqual({ disponivel: false, motivo: 'Forma de pagamento não aceita nesta cidade.' });
    expect(opcaoDisponivel(config, 'PIX')).toEqual({ disponivel: true, motivo: undefined });
  });
  it('método que o servidor nem listou fica indisponível', () => {
    expect(opcaoDisponivel(config, 'CARTAO_CREDITO').disponivel).toBe(false);
  });
});

describe('TELA-16 / F3-02 — escolha do cartão', () => {
  it('só cartões do tipo do método (crédito × débito)', () => {
    expect(cartoesDoMetodo(cards, 'CARTAO_CREDITO').map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(cartoesDoMetodo(cards, 'CARTAO_DEBITO').map((c) => c.id)).toEqual(['c3']);
  });
  it('pré-seleciona o principal compatível', () => {
    expect(cartaoInicial(cards, 'CARTAO_CREDITO')).toBe('c2');
    expect(cartaoInicial(cards, 'CARTAO_DEBITO')).toBe('c3');
    expect(cartaoInicial(cards, 'PIX')).toBeNull();
  });
});

describe('RN-051 / T-04 — Idempotency-Key por tentativa', () => {
  it('formato aceito pelo servidor e diferente a cada tentativa', () => {
    const a = novaChaveIdempotencia();
    const b = novaChaveIdempotencia();
    expect(a).toMatch(/^[A-Za-z0-9_.:-]{8,200}$/);
    expect(a).not.toBe(b);
  });
});

describe('P0-04 / TELA-20 — recusa leva à tela de falha', () => {
  it('RECUSADO → FALHA; o resto → BUSCA', () => {
    expect(destinoAposSolicitar({ status: 'RECUSADO' })).toBe('FALHA');
    expect(destinoAposSolicitar({ status: 'AUTORIZADO' })).toBe('BUSCA');
    expect(destinoAposSolicitar(null)).toBe('BUSCA');
  });
  it('nova tentativa vai para a MESMA corrida (F3-13)', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: {} } });
    await ridePaymentService.novaTentativa('corr-1', 'CARTAO_CREDITO', 'c2');
    expect(api.post).toHaveBeenCalledWith('/corridas/corr-1/pagamento/nova-tentativa', { metodo: 'CARTAO_CREDITO', cartaoId: 'c2' });
  });
});

describe('F3-16 — etapa "Pagamento validado" com o status real', () => {
  it('cartão só aparece validado quando autorizado/aprovado', () => {
    expect(etapaPagamento('CARTAO_CREDITO', 'AUTORIZADO')).toEqual({ concluida: true, label: 'Pagamento validado' });
    expect(etapaPagamento('CARTAO_CREDITO', 'PROCESSANDO')).toEqual({ concluida: false, label: 'Validando pagamento…' });
    expect(etapaPagamento('CARTAO_CREDITO', 'RECUSADO')).toEqual({ concluida: false, label: 'Pagamento recusado' });
  });
  it('Pix é pós-pago e dinheiro é na entrega (não "validado" falso)', () => {
    expect(etapaPagamento('PIX', 'PENDENTE').label).toBe('Pix no fim da corrida');
    expect(etapaPagamento('DINHEIRO', null).label).toBe('Pagamento em dinheiro na entrega');
  });
});

describe('TELA-18 / TELA-19 — Pix pós-pago com a validade do servidor', () => {
  const agora = new Date('2026-11-05T12:00:00Z').getTime();
  it('estados', () => {
    expect(estadoPix(null)).toBe('GERANDO');
    expect(estadoPix({ status: 'PENDENTE', pixPayload: '000201', pixExpiraEm: '2026-11-05T12:10:00Z' }, agora)).toBe('PAGAR');
    expect(estadoPix({ status: 'PENDENTE', pixPayload: '000201', pixExpiraEm: '2026-11-05T11:59:00Z' }, agora)).toBe('EXPIRADO');
    expect(estadoPix({ status: 'EXPIRADO', pixPayload: null, pixExpiraEm: null }, agora)).toBe('EXPIRADO');
    expect(estadoPix({ status: 'APROVADO', pixPayload: null, pixExpiraEm: null }, agora)).toBe('PAGO');
  });
  it('contagem regressiva pelo pix_expira_em do servidor', () => {
    expect(segundosRestantes('2026-11-05T12:02:05Z', agora)).toBe(125);
    expect(segundosRestantes('2026-11-05T11:00:00Z', agora)).toBe(0);
    expect(mmss(125)).toBe('02:05');
  });
});
