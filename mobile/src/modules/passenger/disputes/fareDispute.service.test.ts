import { api } from '@core/api/axios';
import { fareDisputeService, parseValorContestado } from './fareDispute.service';

jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

describe('P1-09 — contestação de valor no app', () => {
  it('abre a contestação na rota da corrida', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { id: 'd1' } } });
    await fareDisputeService.abrir('c1', { motivo: 'PEDAGIO', descricao: 'Pedágio cobrado sem passar', valorContestado: 7.5 });
    expect(api.post).toHaveBeenCalledWith('/contestacoes/corrida/c1', { motivo: 'PEDAGIO', descricao: 'Pedágio cobrado sem passar', valorContestado: 7.5 });
  });

  it('consulta a contestação existente (null quando não há)', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: null } });
    await expect(fareDisputeService.daCorrida('c1')).resolves.toBeNull();
    expect(api.get).toHaveBeenCalledWith('/contestacoes/corrida/c1');
  });

  it('valor digitado: vírgula decimal, vazio = sem valor, lixo = NaN', () => {
    expect(parseValorContestado('12,50')).toBe(12.5);
    expect(parseValorContestado('1.234,5')).toBe(1234.5);
    expect(parseValorContestado('  ')).toBeUndefined();
    expect(parseValorContestado('abc')).toBeNaN();
  });
});
