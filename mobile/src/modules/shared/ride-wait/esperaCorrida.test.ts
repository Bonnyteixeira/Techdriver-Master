import { situacaoEspera, textoEsperaPassageiro } from './esperaCorrida';

describe('RN-058 — contador e taxa de espera (mesma conta do servidor)', () => {
  const inicio = '2026-11-05T10:00:00.000Z';
  const t = (min: number) => new Date(inicio).getTime() + min * 60_000;
  const regra = { toleranciaMin: 5, valorPorMinuto: 0.5, maxMinutos: 0, taxaEspera: null };

  it('dentro da tolerância não acumula e mostra quanto falta', () => {
    const sit = situacaoEspera(inicio, t(3), regra);
    expect(sit).toMatchObject({ minutosCobrados: 0, valor: 0, restanteGratisMs: 2 * 60_000 });
    expect(textoEsperaPassageiro(sit, regra)).toBe('O motorista está aguardando há 03:00. Sem taxa de espera por mais 02:00; depois, R$ 0,50 por minuto.');
  });

  it('depois dela cobra minutos inteiros, respeitando o teto da categoria', () => {
    expect(situacaoEspera(inicio, t(12.5), regra)).toMatchObject({ minutosCobrados: 7, valor: 3.5 });
    expect(situacaoEspera(inicio, t(12.5), { ...regra, maxMinutos: 4 })).toMatchObject({ minutosCobrados: 4, valor: 2 });
    expect(textoEsperaPassageiro(situacaoEspera(inicio, t(12.5), regra), regra)).toMatch(/Taxa de espera até agora: R\$ 3,50/);
  });

  it('categoria sem valor por minuto: só o tempo', () => {
    const r = { ...regra, valorPorMinuto: 0 };
    expect(textoEsperaPassageiro(situacaoEspera(inicio, t(20), r), r)).toBe('O motorista está aguardando há 20:00.');
  });
});
