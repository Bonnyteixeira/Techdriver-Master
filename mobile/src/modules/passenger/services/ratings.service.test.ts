// P1-07 — avaliação do motorista: sem falso "enviada" quando o POST falha.
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { classificarFalhaAvaliacao, ratingsService } from './ratings.service';

describe('P1-07 — envio da avaliação', () => {
  beforeEach(() => jest.clearAllMocks());

  it('envia rideId/target/score/comment, nunca ids de usuário', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: {} });
    await ratingsService.avaliarMotorista('c1', 4, 'ok');
    expect(api.post).toHaveBeenCalledWith('/ratings', { rideId: 'c1', target: 'DRIVER', score: 4, comment: 'ok' });
  });

  it('F7-03: envia as tags escolhidas', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: {} });
    await ratingsService.avaliarMotorista('c1', 5, undefined, ['CARRO_LIMPO']);
    expect(api.post).toHaveBeenCalledWith('/ratings', { rideId: 'c1', target: 'DRIVER', score: 5, comment: undefined, tags: ['CARRO_LIMPO'] });
  });

  it('409 (já avaliada) conta como sucesso', () => {
    expect(classificarFalhaAvaliacao({ response: { status: 409 } })).toEqual({ jaAvaliada: true });
  });

  it('400 do servidor (prazo, corrida não finalizada) mostra a mensagem real', () => {
    expect(classificarFalhaAvaliacao({ response: { status: 400, data: { message: 'O prazo de 7 dias para avaliar esta corrida terminou' } } }))
      .toEqual({ jaAvaliada: false, mensagem: 'O prazo de 7 dias para avaliar esta corrida terminou' });
  });

  it('falha de rede não é tratada como enviada', () => {
    const r = classificarFalhaAvaliacao(new Error('Network Error'));
    expect(r.jaAvaliada).toBe(false);
  });
});
