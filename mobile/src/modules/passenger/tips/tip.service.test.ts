jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { validarGorjeta, reais } from './tip.service';

const cfg = { minimo: 1, maximo: 200, saldoCarteira: 25 };

describe('RN-067 / TELA-36 — gorjeta', () => {
  it('aceita valor com vírgula dentro dos limites e do saldo', () => {
    expect(validarGorjeta('12,50', cfg)).toEqual({ valor: 12.5 });
    expect(validarGorjeta('5', cfg)).toEqual({ valor: 5 });
  });

  it('recusa vazio, inválido, fora dos limites e acima do saldo', () => {
    expect(validarGorjeta('', cfg)).toHaveProperty('erro');
    expect(validarGorjeta('abc', cfg)).toEqual({ erro: 'Valor inválido.' });
    expect(validarGorjeta('0,50', cfg)).toEqual({ erro: 'A gorjeta deve ser entre R$ 1,00 e R$ 200,00.' });
    expect(validarGorjeta('201', { ...cfg, saldoCarteira: 500 })).toHaveProperty('erro');
    expect(validarGorjeta('30', cfg)).toEqual({ erro: 'Saldo da carteira insuficiente (disponível R$ 25,00).' });
  });

  it('formata reais', () => {
    expect(reais(10)).toBe('R$ 10,00');
  });
});
