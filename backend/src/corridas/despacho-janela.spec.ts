import { janelaBuscaSeg, ondaDevida, particionarConvocados, raioDaOnda, segundosRestantesOferta, totalExpansoes } from './despacho-janela';

// P0-08 / RN-053 — regras puras da janela de busca e do timer por oferta.
describe('despacho-janela', () => {
  // Padrão da Central de Despacho: 3 km, +1 km a cada 10 s, até 10 km, 15 s de aceite.
  const padrao = { expandirAutomatico: true, raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10, tempoAceiteSeg: 15 };

  it('a janela cabe TODAS as expansões + um tempo de aceite (antes: só tempoAceiteSeg, no máximo 1 expansão)', () => {
    expect(totalExpansoes(padrao)).toBe(7);
    expect(janelaBuscaSeg(padrao)).toBe(7 * 10 + 15);
  });

  it('sem expansão automática a janela é o próprio tempo de aceite', () => {
    expect(janelaBuscaSeg({ ...padrao, expandirAutomatico: false })).toBe(15);
    expect(totalExpansoes({ ...padrao, raioInicialKm: 10 })).toBe(0);
    expect(totalExpansoes({ ...padrao, incrementoKm: 0 })).toBe(0);
  });

  it('incremento que não divide a faixa ainda chega ao teto (arredonda pra cima)', () => {
    expect(totalExpansoes({ ...padrao, raioInicialKm: 2, incrementoKm: 3 })).toBe(3); // 2→5→8→10
    expect(raioDaOnda({ ...padrao, raioInicialKm: 2, incrementoKm: 3 }, 3)).toBe(10);
  });

  it('onda devida cresce com o tempo e para no total de expansões', () => {
    expect(ondaDevida(padrao, 0)).toBe(0);
    expect(ondaDevida(padrao, 9.9)).toBe(0);
    expect(ondaDevida(padrao, 10)).toBe(1);
    expect(ondaDevida(padrao, 500)).toBe(7);
    expect(raioDaOnda(padrao, 7)).toBe(10);
  });

  it('timer da oferta conta do envio ao motorista e nunca passa do fim da janela', () => {
    const base = { agoraEpoch: 1000, inicioEpoch: 950, tempoAceiteSeg: 15, janelaSeg: 85 };
    expect(segundosRestantesOferta({ ...base, ofertas: { d1: 995 }, motoristaId: 'd1' })).toBe(10);
    // oferta enviada no fim da janela: limitada a inicio+janela (1035)
    expect(segundosRestantesOferta({ ...base, agoraEpoch: 1030, ofertas: { d1: 1030 }, motoristaId: 'd1' })).toBe(5);
    // sem carimbo (corrida legada): conta do início do despacho
    expect(segundosRestantesOferta({ ...base, ofertas: null, motoristaId: 'd1' })).toBe(-35);
  });

  it('particiona convocados em oferta ativa × vencida', () => {
    expect(particionarConvocados({
      convocados: ['d1', 'd2'], ofertas: { d1: 990, d2: 980 }, agoraEpoch: 1000, inicioEpoch: 980, tempoAceiteSeg: 15, janelaSeg: 85,
    })).toEqual({ ativos: ['d1'], vencidos: ['d2'] });
  });
});
