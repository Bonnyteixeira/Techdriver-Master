import { distanciaDaTrilha, trilhaUtilizavel, tetoDistanciaKm, PontoTrilha } from './medicao-trajeto';
import { trajetoDentroDaCotacao, dinamicaDaCotacao, taxaEsperaServidor, pedagioValidado } from './valor-final';

const t0 = Date.UTC(2026, 10, 5, 12, 0, 0);
const p = (lat: number, lng: number, seg: number): PontoTrilha => ({ lat, lng, em: new Date(t0 + seg * 1000) });

describe('P0-10 — medição do trajeto no servidor (medicao-trajeto)', () => {
  it('soma os trechos da trilha (≈ 200 m por ping)', () => {
    const r = distanciaDaTrilha([p(-23.55, -46.63, 0), p(-23.5482, -46.63, 30), p(-23.5464, -46.63, 60)]);
    expect(r.distanciaKm).toBeCloseTo(0.4, 1);
    expect(r.pontosUsados).toBe(3);
  });

  it('descarta salto de GPS (velocidade implausível) sem perder o ponto seguinte', () => {
    const r = distanciaDaTrilha([
      p(-23.55, -46.63, 0),
      p(-23.10, -46.63, 30), // 50 km em 30 s
      p(-23.5482, -46.63, 60),
    ]);
    expect(r.descartados).toBe(1);
    expect(r.distanciaKm).toBeCloseTo(0.2, 1);
  });

  it('ruído parado (deslocamentos < 15 m) não acumula distância', () => {
    const pontos = Array.from({ length: 50 }, (_, i) => p(-23.55 + (i % 2 ? 0.00005 : 0), -46.63, i * 10));
    expect(distanciaDaTrilha(pontos).distanciaKm).toBe(0);
  });

  it('lacuna longa sem ping vale linha reta × fator de rota (1,3)', () => {
    const r = distanciaDaTrilha([p(-23.55, -46.63, 0), p(-23.541, -46.63, 600)]); // ~1 km em 10 min
    expect(r.lacunas).toBe(1);
    expect(r.distanciaKm).toBeCloseTo(1.0 * 1.3, 1);
  });

  it('pontos fora de ordem e coordenadas inválidas são tratados', () => {
    const r = distanciaDaTrilha([p(-23.5464, -46.63, 60), p(0, 0, 10), p(-23.55, -46.63, 0), p(-23.5482, -46.63, 30)]);
    expect(r.pontosUsados).toBe(3);
    expect(r.distanciaKm).toBeCloseTo(0.4, 1);
  });

  it('trilha só vale com pings suficientes cobrindo metade da viagem', () => {
    expect(trilhaUtilizavel({ distanciaKm: 3, pontosUsados: 2, descartados: 0, lacunas: 0, coberturaSeg: 900 }, 20)).toBe(false);
    expect(trilhaUtilizavel({ distanciaKm: 3, pontosUsados: 10, descartados: 0, lacunas: 0, coberturaSeg: 300 }, 20)).toBe(false);
    expect(trilhaUtilizavel({ distanciaKm: 3, pontosUsados: 10, descartados: 0, lacunas: 0, coberturaSeg: 700 }, 20)).toBe(true);
  });

  it('teto da distância: 2,5× a planejada, piso 5 km, teto absoluto 300 km', () => {
    expect(tetoDistanciaKm(6)).toBe(15);
    expect(tetoDistanciaKm(1)).toBe(5);
    expect(tetoDistanciaKm(500)).toBe(300);
    expect(tetoDistanciaKm(0)).toBe(300);
  });
});

describe('P0-10 — cotado × final (valor-final)', () => {
  it('dentro da tolerância: ±max(15%, 1 km) na distância e até +50% +10 min no tempo', () => {
    expect(trajetoDentroDaCotacao({ distanciaKm: 6, tempoMin: 18 }, { distanciaKm: 6.8, duracaoMinutos: 30 })).toBe(true);
    expect(trajetoDentroDaCotacao({ distanciaKm: 6, tempoMin: 18 }, { distanciaKm: 7.2, duracaoMinutos: 18 })).toBe(false);
    expect(trajetoDentroDaCotacao({ distanciaKm: 6, tempoMin: 18 }, { distanciaKm: 4.8, duracaoMinutos: 18 })).toBe(false);
    expect(trajetoDentroDaCotacao({ distanciaKm: 6, tempoMin: 18 }, { distanciaKm: 6, duracaoMinutos: 38 })).toBe(false);
    expect(trajetoDentroDaCotacao({ distanciaKm: 2, tempoMin: 6 }, { distanciaKm: 2.9, duracaoMinutos: 6 })).toBe(true);
  });

  it('dinâmica da cotação: colunas gravadas; cotação antiga deriva de taxas ÷ base', () => {
    expect(dinamicaDaCotacao({ acrescimoPercentual: 25, acrescimoFixo: 2 })).toEqual({ percentual: 25, fixo: 2 });
    expect(dinamicaDaCotacao({ acrescimoPercentual: null, acrescimoFixo: null, tarifaBase: 40, taxasAdicionais: 8 })).toEqual({ percentual: 20, fixo: 0 });
    expect(dinamicaDaCotacao({ tarifaBase: 0, taxasAdicionais: 0 })).toEqual({ percentual: 0, fixo: 0 });
  });
});

describe('F6-02 — espera e pedágio validados no servidor', () => {
  const embarque = new Date(t0);
  it('espera: minutos além do gratuito × preço/min, com teto', () => {
    expect(taxaEsperaServidor({ inicioEspera: new Date(t0 - 12 * 60_000), embarque, gratuitoMin: 5, precoMinuto: 0.5 })).toEqual({ minutosCobrados: 7, valor: 3.5 });
    expect(taxaEsperaServidor({ inicioEspera: new Date(t0 - 4 * 60_000), embarque, gratuitoMin: 5, precoMinuto: 0.5 }).valor).toBe(0);
    expect(taxaEsperaServidor({ inicioEspera: new Date(t0 - 300 * 60_000), embarque, gratuitoMin: 5, precoMinuto: 10 }).valor).toBe(200);
    expect(taxaEsperaServidor({ inicioEspera: null, embarque, gratuitoMin: 5, precoMinuto: 1 }).valor).toBe(0);
    expect(taxaEsperaServidor({ inicioEspera: new Date(t0 - 12 * 60_000), embarque, gratuitoMin: 5, precoMinuto: 0 }).valor).toBe(0);
  });

  it('pedágio: positivo, 2 casas, até o teto da franquia', () => {
    expect(pedagioValidado(12.345, 100)).toEqual({ valor: 12.35, limitado: false });
    expect(pedagioValidado(150, 100)).toEqual({ valor: 100, limitado: true });
    expect(pedagioValidado('abc', 100)).toEqual({ valor: 0, limitado: false });
    expect(pedagioValidado(-5, 100)).toEqual({ valor: 0, limitado: true });
    expect(pedagioValidado(10, 0)).toEqual({ valor: 0, limitado: true });
  });
});
