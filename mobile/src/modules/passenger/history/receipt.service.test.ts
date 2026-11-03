import { api } from '@core/api/axios';
import { receiptService, reciboParaHtml, fmtValorRecibo, ReciboCorrida } from './receipt.service';

jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

const recibo: ReciboCorrida = {
  rideId: 'r1', codigo: 'A1B2C3D4', emitidoEm: '2026-11-01T12:00:00Z', iniciadoAt: null, finalizadoAt: '2026-11-01T12:00:00Z',
  origemEndereco: '<script>x</script>', destinoEndereco: 'Rua B', paradas: [], distanciaKm: 8.4, duracaoMinutos: 21,
  categoriaNome: 'Econômico', passageiroNome: 'Ana', motoristaNome: 'Carlos', veiculo: null, pagamentoMetodo: 'PIX',
  pagamentoStatus: 'PAGO', cupomCodigo: 'X',
  itens: [{ codigo: 'TARIFA_BASE', descricao: 'Tarifa da viagem', valor: 20 }, { codigo: 'DESCONTO_CUPOM', descricao: 'Cupom X', valor: -3 }],
  total: 17,
};

describe('P1-08 — recibo do servidor no app', () => {
  it('busca o recibo em GET /corridas/:id/recibo', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: recibo } });
    await expect(receiptService.obter('r1')).resolves.toEqual(recibo);
    expect(api.get).toHaveBeenCalledWith('/corridas/r1/recibo');
  });

  it('reenvio por e-mail devolve o destino mascarado', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { enviadoPara: 'an*@exemplo.com' } } });
    await expect(receiptService.enviarPorEmail('r1')).resolves.toBe('an*@exemplo.com');
    expect(api.post).toHaveBeenCalledWith('/corridas/r1/recibo/email');
  });

  it('PDF lista a composição do servidor e escapa texto livre', () => {
    const html = reciboParaHtml(recibo);
    expect(html).toContain('Tarifa da viagem');
    expect(html).toContain(fmtValorRecibo(-3));
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
