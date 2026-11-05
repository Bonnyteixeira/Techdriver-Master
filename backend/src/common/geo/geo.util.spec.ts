import {
  haversineKm, coordenadaValida, pontoEmPoligono, pontoEmCirculo, pontoEmCerca,
  validarPoligono, areaKm2, retanguloDasCercas,
} from './geo.util';

// Quadrado ~1km de lado em torno da Sé (SP).
const QUADRADO = [
  { lat: -23.556, lng: -46.640 },
  { lat: -23.556, lng: -46.630 },
  { lat: -23.546, lng: -46.630 },
  { lat: -23.546, lng: -46.640 },
];
const DENTRO = { lat: -23.551, lng: -46.635 };
const FORA = { lat: -23.700, lng: -46.700 };

describe('geo.util — haversine', () => {
  it('mede ~111km por grau de latitude no equador', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.19, 1);
  });
  it('distância zero para o mesmo ponto', () => {
    expect(haversineKm(DENTRO, DENTRO)).toBe(0);
  });
});

describe('geo.util — coordenadaValida', () => {
  it.each([
    [{ lat: -23.5, lng: -46.6 }, true],
    [{ lat: 90, lng: 180 }, true],
    [{ lat: -90, lng: -180 }, true],
    [{ lat: 91, lng: 0 }, false],
    [{ lat: 0, lng: 181 }, false],
    [{ lat: NaN, lng: 0 }, false],
    [{ lat: Infinity, lng: 0 }, false],
    [null, false],
    [undefined, false],
  ])('%j → %s', (p, esperado) => {
    expect(coordenadaValida(p as any)).toBe(esperado);
  });
});

describe('geo.util — pontoEmPoligono (ray-casting)', () => {
  it('ponto interno → dentro', () => {
    expect(pontoEmPoligono(DENTRO, QUADRADO)).toBe(true);
  });
  it('ponto externo → fora', () => {
    expect(pontoEmPoligono(FORA, QUADRADO)).toBe(false);
  });
  it('vértice do polígono → dentro (borda inclusiva, determinístico)', () => {
    expect(pontoEmPoligono(QUADRADO[0], QUADRADO)).toBe(true);
  });
  it('ponto exatamente sobre uma aresta → dentro', () => {
    expect(pontoEmPoligono({ lat: -23.556, lng: -46.635 }, QUADRADO)).toBe(true);
  });
  it('polígono com < 3 vértices → sempre fora', () => {
    expect(pontoEmPoligono(DENTRO, [QUADRADO[0], QUADRADO[1]])).toBe(false);
  });
  it('coordenada inválida → fora', () => {
    expect(pontoEmPoligono({ lat: 999, lng: 0 }, QUADRADO)).toBe(false);
  });
  it('aresta com um vértice inválido é ignorada, sem quebrar a contagem de cruzamentos', () => {
    const comArestaRuim = [
      QUADRADO[0], { lat: NaN, lng: -46.63 }, QUADRADO[1], QUADRADO[2], QUADRADO[3],
    ];
    // o ponto central ainda é resolvido pelas arestas válidas
    expect(pontoEmPoligono(DENTRO, comArestaRuim)).toBe(true);
  });
  it('polígono côncavo (L) — ponto no "vazio" do L fica fora', () => {
    const L = [
      { lat: 0, lng: 0 }, { lat: 0, lng: 4 }, { lat: 2, lng: 4 },
      { lat: 2, lng: 2 }, { lat: 4, lng: 2 }, { lat: 4, lng: 0 },
    ];
    expect(pontoEmPoligono({ lat: 3, lng: 3 }, L)).toBe(false);
    expect(pontoEmPoligono({ lat: 1, lng: 1 }, L)).toBe(true);
  });
  it('não tem falso positivo/negativo numa varredura de grade', () => {
    // referência: quadrado unitário [1,3]×[1,3]
    const q = [{ lat: 1, lng: 1 }, { lat: 1, lng: 3 }, { lat: 3, lng: 3 }, { lat: 3, lng: 1 }];
    for (let lat = 0; lat <= 4; lat += 0.25) {
      for (let lng = 0; lng <= 4; lng += 0.25) {
        const esperado = lat >= 1 && lat <= 3 && lng >= 1 && lng <= 3;
        expect(pontoEmPoligono({ lat, lng }, q)).toBe(esperado);
      }
    }
  });
});

describe('geo.util — pontoEmCirculo', () => {
  const centro = { lat: -23.55, lng: -46.63 };
  it('centro está dentro', () => {
    expect(pontoEmCirculo(centro, centro, 500)).toBe(true);
  });
  it('ponto a ~450m com raio 500m → dentro', () => {
    expect(pontoEmCirculo({ lat: -23.554, lng: -46.63 }, centro, 500)).toBe(true);
  });
  it('ponto a ~450m com raio 300m → fora', () => {
    expect(pontoEmCirculo({ lat: -23.554, lng: -46.63 }, centro, 300)).toBe(false);
  });
  it('raio 0 ou negativo → fora', () => {
    expect(pontoEmCirculo(centro, centro, 0)).toBe(false);
    expect(pontoEmCirculo(centro, centro, -10)).toBe(false);
  });
});

describe('geo.util — pontoEmCerca', () => {
  it('CIDADE_INTEIRA cobre qualquer ponto', () => {
    expect(pontoEmCerca(FORA, { tipoDesenho: 'POLIGONO', tipoCobertura: 'CIDADE_INTEIRA' })).toBe(true);
  });
  it('CIRCULO usa ponto-em-círculo', () => {
    expect(pontoEmCerca({ lat: -23.55, lng: -46.63 }, {
      tipoDesenho: 'CIRCULO', circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 100,
    })).toBe(true);
  });
  it('POLIGONO usa ray-casting', () => {
    expect(pontoEmCerca(DENTRO, { tipoDesenho: 'POLIGONO', poligono: QUADRADO })).toBe(true);
    expect(pontoEmCerca(FORA, { tipoDesenho: 'POLIGONO', poligono: QUADRADO })).toBe(false);
  });
  it('coordenada nula → fora', () => {
    expect(pontoEmCerca(null, { tipoDesenho: 'POLIGONO', poligono: QUADRADO })).toBe(false);
  });
  it('CIRCULO sem circuloCentro → fora (não inventa cobertura)', () => {
    expect(pontoEmCerca({ lat: -23.55, lng: -46.63 }, { tipoDesenho: 'CIRCULO', circuloCentro: null })).toBe(false);
  });
  it('POLIGONO sem poligono → fora', () => {
    expect(pontoEmCerca(DENTRO, { tipoDesenho: 'POLIGONO' })).toBe(false);
  });
  it('CIRCULO com raioMetros vindo como string → convertido', () => {
    expect(pontoEmCerca({ lat: -23.55, lng: -46.63 }, {
      tipoDesenho: 'CIRCULO', circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: '250' as any,
    })).toBe(true);
  });
});

describe('geo.util — validarPoligono', () => {
  it('quadrado válido → ok', () => {
    expect(validarPoligono(QUADRADO)).toEqual({ valido: true });
  });
  it('menos de 3 vértices → inválido', () => {
    expect(validarPoligono([QUADRADO[0], QUADRADO[1]]).valido).toBe(false);
  });
  it('vértices colineares (degenerado) → inválido', () => {
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 2 },
    ]).valido).toBe(false);
  });
  it('vértice fora da faixa → inválido', () => {
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 200, lng: 1 },
    ]).valido).toBe(false);
  });
  it('polígono auto-intersectante (gravata-borboleta) → inválido', () => {
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 2, lng: 2 }, { lat: 0, lng: 2 }, { lat: 2, lng: 0 },
    ]).valido).toBe(false);
  });
  it('bowtie horizontal e bowtie vertical → ambos inválidos (cobre os 4 combos de sinal do cruzamento)', () => {
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 0, lng: 4 }, { lat: 2, lng: 0 }, { lat: 2, lng: 4 },
    ]).valido).toBe(false);
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 4, lng: 0 }, { lat: 0, lng: 2 }, { lat: 4, lng: 2 },
    ]).valido).toBe(false);
  });
  it('triângulo com toque de vértice em outra aresta (não é cruzamento próprio) → válido', () => {
    // vértice do meio encosta na base mas não a atravessa — toque ≠ auto-intersecção
    expect(validarPoligono([
      { lat: 0, lng: 0 }, { lat: 0, lng: 4 }, { lat: 4, lng: 2 },
    ]).valido).toBe(true);
  });
  it('círculo aproximado por 1000 vértices → válido (não é falso positivo de auto-intersecção)', () => {
    const p = Array.from({ length: 1000 }, (_, i) => {
      const a = (2 * Math.PI * i) / 1000;
      return { lat: +(-23.551 + 0.004 * Math.sin(a)).toFixed(6), lng: +(-46.635 + 0.004 * Math.cos(a)).toFixed(6) };
    });
    expect(validarPoligono(p)).toEqual({ valido: true });
  });
  it('círculo de 2.000 vértices (teto do DTO) → válido', () => {
    const p = Array.from({ length: 2_000 }, (_, i) => {
      const a = (2 * Math.PI * i) / 2_000;
      return { lat: -23.551 + 0.02 * Math.sin(a), lng: -46.635 + 0.02 * Math.cos(a) };
    });
    expect(validarPoligono(p)).toEqual({ valido: true });
  });
  it('polígono acima de POLIGONO_MAX_VERTICES (10.000) → rejeitado como detalhamento excessivo, sem varrer O(n²)', () => {
    const p = Array.from({ length: 10_000 }, (_, i) => {
      const a = (2 * Math.PI * i) / 10_000;
      return { lat: -23.551 + 0.02 * Math.sin(a), lng: -46.635 + 0.02 * Math.cos(a) };
    });
    const t0 = Date.now();
    const v = validarPoligono(p);
    expect(v.valido).toBe(false);
    expect(v.motivo).toMatch(/detalhamento excessivo/i);
    expect(Date.now() - t0).toBeLessThan(500); // rejeição é O(1) no comprimento
  });
  it('polígono grande REALMENTE auto-intersectante → inválido (bbox não mascara o cruzamento)', () => {
    // zig-zag que volta e cruza a própria trilha
    const p = [
      { lat: 0, lng: 0 }, { lat: 0, lng: 10 }, { lat: 1, lng: 10 }, { lat: 1, lng: -1 },
      { lat: 2, lng: -1 }, { lat: 2, lng: 5 }, { lat: -1, lng: 5 },
    ];
    expect(validarPoligono(p).valido).toBe(false);
  });
  it('arestas distantes (bbox sem overlap) → puladas, polígono simples continua válido', () => {
    // "U" alongado: a base e o topo têm bounding boxes que não se tocam
    const u = [
      { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 9, lng: 1 }, { lat: 9, lng: 2 },
      { lat: 0, lng: 2 }, { lat: 0, lng: 3 }, { lat: 10, lng: 3 }, { lat: 10, lng: 0 },
    ];
    expect(validarPoligono(u)).toEqual({ valido: true });
  });
  it('vértice inválido no meio de um anel grande → rejeitado antes da varredura O(n²)', () => {
    const p = [
      { lat: 0, lng: 0 }, { lat: 0, lng: 5 }, { lat: 5, lng: 5 },
      { lat: Number.POSITIVE_INFINITY, lng: 2 }, { lat: 5, lng: 0 },
    ];
    const v = validarPoligono(p);
    expect(v.valido).toBe(false);
    expect(v.motivo).toMatch(/coordenada inválida/i);
  });
});

describe('geo.util — areaKm2', () => {
  it('~1km² para um quadrado de ~0,01°', () => {
    // ~1,1km × ~1,0km ≈ 1,1 km² na latitude de SP
    const a = areaKm2(QUADRADO);
    expect(a).toBeGreaterThan(0.9);
    expect(a).toBeLessThan(1.4);
  });
  it('0 para polígono inválido', () => {
    expect(areaKm2([QUADRADO[0]])).toBe(0);
  });
});

// COMP-F1-03 — retângulo da área de atendimento (busca de endereço do app).
describe('retanguloDasCercas (COMP-F1-03)', () => {
  it('envolve polígonos e círculos', () => {
    const r = retanguloDasCercas([
      { tipoDesenho: 'POLIGONO', poligono: [{ lat: -21.2, lng: -47.9 }, { lat: -21.1, lng: -47.9 }, { lat: -21.1, lng: -47.8 }] },
      { tipoDesenho: 'CIRCULO', circuloCentro: { lat: -21.0, lng: -47.7 }, circuloRaioMetros: 1113.2 },
    ])!;
    expect(r.sul).toBeCloseTo(-21.2, 5);
    expect(r.oeste).toBeCloseTo(-47.9, 5);
    expect(r.norte).toBeCloseTo(-20.99, 3); // centro + ~0,01° (1,1 km)
    expect(r.leste).toBeGreaterThan(-47.7);
  });

  it('margem em km amplia o retângulo', () => {
    const base = retanguloDasCercas([{ tipoDesenho: 'POLIGONO', poligono: [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }] }])!;
    const comMargem = retanguloDasCercas([{ tipoDesenho: 'POLIGONO', poligono: [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }] }], 11.132)!;
    expect(base.sul).toBe(0);
    expect(comMargem.sul).toBeCloseTo(-0.1, 4);
    expect(comMargem.norte).toBeCloseTo(1.1, 4);
  });

  it('sem cerca, sem geometria válida ou com CIDADE_INTEIRA → null (não restringe)', () => {
    expect(retanguloDasCercas([])).toBeNull();
    expect(retanguloDasCercas([{ tipoDesenho: 'POLIGONO', poligono: [] }])).toBeNull();
    expect(retanguloDasCercas([{ tipoDesenho: 'POLIGONO', tipoCobertura: 'CIDADE_INTEIRA', poligono: [] }])).toBeNull();
  });
});
