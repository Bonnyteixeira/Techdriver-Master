// MEN-05/MEN-10/MEN-11 · DIA-01 — Meu Plano e Pagamentos (o app só reflete o servidor).
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() } }));

import { api } from '@core/api/axios';
import { planoService, separarParcelas, rotuloParcela, estadoDiaria, dataBR, ParcelaDto, DiariaDto } from './plano.service';

const parcela = (extra: Partial<ParcelaDto>): ParcelaDto => ({
  id: 'p', ciclo: 1, numero: 1, totalParcelas: 3, meio: 'BOLETO', valor: 100, custoBoleto: 0, valorTotal: 100,
  vencimento: '2026-11-10', status: 'PENDENTE', paidAt: null, boletoUrl: null, boletoLinhaDigitavel: null,
  pixPayload: null, pixQrCode: null, pendencia: null, ...extra,
});

describe('MEN-10 — parcelas da mensalidade', () => {
  it('abertas (pendentes e vencidas) por vencimento; pagas/canceladas no histórico', () => {
    const r = separarParcelas([
      parcela({ id: 'a', vencimento: '2026-11-20' }),
      parcela({ id: 'b', status: 'ATRASADA', vencimento: '2026-11-01' }),
      parcela({ id: 'c', status: 'PAGA' }),
    ]);
    expect(r.abertas.map((p) => p.id)).toEqual(['b', 'a']);
    expect(r.historico.map((p) => p.id)).toEqual(['c']);
  });
  it('rótulo da parcela com x/n e status', () => {
    expect(rotuloParcela({ status: 'ATRASADA', numero: 2, totalParcelas: 3 })).toBe('Parcela 2/3 · vencida');
    expect(rotuloParcela({ status: 'PENDENTE', numero: 1, totalParcelas: 1 })).toBe('Mensalidade · em aberto');
  });
  it('gera o boleto da PRÓPRIA parcela pelo endpoint do motorista', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: {} } });
    await planoService.gerarCobrancaParcela('parc-1');
    expect(api.post).toHaveBeenCalledWith('/motoristas/me/mensalidade/parcelas/parc-1/cobranca');
  });
  it('data no formato brasileiro', () => expect(dataBR('2026-11-05')).toBe('05/11/2026'));
});

describe('MEN-11 — troca de modalidade', () => {
  it('envia só planId (+ meio e parcelas quando houver mensalidade) — nunca valor', async () => {
    (api.patch as jest.Mock).mockResolvedValue({ data: { data: {} } });
    await planoService.trocarModalidade('plan-1', 'BOLETO', 2);
    expect(api.patch).toHaveBeenCalledWith('/motoristas/me/plano', { planId: 'plan-1', meio: 'BOLETO', parcelas: 2 });
  });
});

describe('DIA-01 — Pix da diária', () => {
  const base: DiariaDto = {
    referenceDate: '2026-11-05', exigeDiaria: true, valor: 45, status: 'PENDENTE', pagamentoStatus: null,
    liberacaoAutomatica: true, pixPayload: null, pixQrCode: null, pixExpiraEm: null,
  };
  it('estados', () => {
    expect(estadoDiaria({ ...base, exigeDiaria: false })).toBe('NAO_SE_APLICA');
    expect(estadoDiaria(base)).toBe('GERAR');
    expect(estadoDiaria({ ...base, pixPayload: '000201' })).toBe('PAGAR');
    expect(estadoDiaria({ ...base, pagamentoStatus: 'APROVADO' })).toBe('AGUARDANDO_LIBERACAO');
    expect(estadoDiaria({ ...base, status: 'PAGA' })).toBe('PAGA');
  });
  it('gera o Pix pelo servidor (valor do plano, nunca do app)', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: base } });
    await planoService.gerarPixDiaria();
    expect(api.post).toHaveBeenCalledWith('/motoristas/me/diaria/pix');
  });
});
