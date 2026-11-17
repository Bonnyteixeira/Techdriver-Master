import { normalizarCarteira, normalizarTransacoes, numerarCampos } from './decimaisDaApi';

describe('decimais da API chegam como texto — normalização na entrada', () => {
  it('o defeito real: comparar saldos em texto é alfabético ("190.00" > "90.00" é falso)', () => {
    expect('190.00' > '90.00').toBe(false);
    const antes = normalizarCarteira({ wallet: { balance: '90.00' } }).wallet!.balance;
    const depois = normalizarCarteira({ wallet: { balance: '190.00' } }).wallet!.balance;
    expect(depois > antes).toBe(true);
  });

  it('carteira: balance e balanceBlocked viram número; o resto fica intacto', () => {
    expect(normalizarCarteira({ wallet: { id: 'w1', balance: '-2.48', balanceBlocked: '0.00', pixKey: null }, totalRecebido: 10 }))
      .toEqual({ wallet: { id: 'w1', balance: -2.48, balanceBlocked: 0, pixKey: null }, totalRecebido: 10 });
  });

  it('transações: amount/balanceAfter viram número', () => {
    expect(normalizarTransacoes([{ id: 't', amount: '2.48', balanceAfter: '-2.48', type: 'COMISSAO' }]))
      .toEqual([{ id: 't', amount: 2.48, balanceAfter: -2.48, type: 'COMISSAO' }]);
  });

  it('não inventa número: vazio, texto não numérico, null e ausência ficam como estão', () => {
    expect(numerarCampos({ a: '', b: 'abc', c: null }, ['a', 'b', 'c', 'd'])).toEqual({ a: '', b: 'abc', c: null });
    expect(normalizarCarteira(null)).toBeNull();
    expect(normalizarTransacoes(undefined)).toBeUndefined();
  });
});
