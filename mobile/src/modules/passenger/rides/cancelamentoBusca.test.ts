import { interpretarErroCancelamento, MOTIVOS_CANCELAMENTO_BUSCA } from './cancelamentoBusca';

describe('F4-01 — cancelar durante a busca', () => {
  it('oferece motivos, com "Outro motivo" por último', () => {
    expect(MOTIVOS_CANCELAMENTO_BUSCA.length).toBeGreaterThanOrEqual(3);
    expect(MOTIVOS_CANCELAMENTO_BUSCA[MOTIVOS_CANCELAMENTO_BUSCA.length - 1]).toBe('Outro motivo');
  });

  it('409/400 = o estado mudou no servidor (aceite ou já encerrada): não é falha a repetir', () => {
    expect(interpretarErroCancelamento({ response: { status: 409 } }).tipo).toBe('ESTADO_MUDOU');
    expect(interpretarErroCancelamento({ response: { status: 400 } }).tipo).toBe('ESTADO_MUDOU');
  });

  it('sem resposta (rede) ou 5xx: falha explícita, a corrida NÃO foi cancelada', () => {
    const rede = interpretarErroCancelamento(new Error('Network Error'));
    expect(rede.tipo).toBe('FALHA');
    expect(rede.mensagem).toMatch(/NÃO foi cancelada/);
    expect(interpretarErroCancelamento({ response: { status: 500 } }).tipo).toBe('FALHA');
  });
});
