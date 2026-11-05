// F3-15 — a prévia do cupom leva a categoria escolhida para o servidor conferir.
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { rideRequestService } from './ride-request.service';

describe('F3-15 — validação do cupom na prévia', () => {
  beforeEach(() => jest.clearAllMocks());

  it('envia a categoria escolhida junto com o código e o valor', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { valido: false, desconto: 0, mensagem: 'Cupom não é válido para a categoria desta corrida' } } });
    const r = await rideRequestService.validateCoupon('DESC10', 'p1', 42.5, 'cat-1');
    expect(api.post).toHaveBeenCalledWith('/cupons/validar', { codigo: 'DESC10', passageiroId: 'p1', valorCorrida: 42.5, categoriaId: 'cat-1' });
    expect(r.valido).toBe(false);
  });
});
