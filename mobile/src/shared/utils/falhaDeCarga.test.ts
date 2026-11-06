import { mensagemDeFalhaDeCarga, mensagemDoServidor } from './falhaDeCarga';

describe('T-02 — erro de carga separado de vazio', () => {
  it('sem rede, sem acesso e erro do servidor têm mensagens próprias', () => {
    expect(mensagemDeFalhaDeCarga(new Error('Network Error'), 'o extrato')).toMatch(/^Sem conexão.*o extrato/);
    expect(mensagemDeFalhaDeCarga({ response: { status: 403 } }, 'o extrato')).toMatch(/não tem acesso/);
    expect(mensagemDeFalhaDeCarga({ response: { status: 500 } }, 'o extrato')).toMatch(/Tente de novo/);
  });

  it('mensagem do servidor (string ou lista do class-validator) ou a padrão', () => {
    expect(mensagemDoServidor({ response: { data: { message: 'Parada 0 ainda não foi concluída' } } }, 'x')).toBe('Parada 0 ainda não foi concluída');
    expect(mensagemDoServidor({ response: { data: { message: ['pedagios must be a number'] } } }, 'x')).toBe('pedagios must be a number');
    expect(mensagemDoServidor(new Error('boom'), 'padrão')).toBe('padrão');
  });
});
