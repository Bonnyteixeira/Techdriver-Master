import { mesclarMensagens, podeEnviar } from './chatCorrida';

jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

const m = (id: string, createdAt: string, autorPapel: 'PASSAGEIRO' | 'MOTORISTA' = 'PASSAGEIRO') => ({ id, corridaId: 'c1', autorPapel, texto: id, createdAt });

describe('F5-05 — chat da corrida', () => {
  it('a mesma mensagem pelo POST e pelo WS aparece uma vez, em ordem', () => {
    const lista = mesclarMensagens([m('b', '2026-11-05T10:01:00Z')], [m('a', '2026-11-05T10:00:00Z'), m('b', '2026-11-05T10:01:00Z')]);
    expect(lista.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('não envia vazio nem acima de 500 caracteres', () => {
    expect(podeEnviar('  ')).toBe(false);
    expect(podeEnviar('Estou no portão')).toBe(true);
    expect(podeEnviar('x'.repeat(501))).toBe(false);
  });
});
