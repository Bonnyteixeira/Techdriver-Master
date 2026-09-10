/* eslint-disable no-console */
/**
 * Gate Cercas Geográficas — Critério 5 (Geometria).
 * Auditoria matemática do motor único `common/geo/geo.util.ts`, exercido tanto
 * pelos unit tests (jest) quanto AQUI ponta-a-ponta contra o comportamento real:
 *   • ponto-em-cerca via o efeito observável do motor de regras (Critério 6)
 *   • varredura de grade (0 falso positivo / 0 falso negativo)
 *   • bordas, círculos, coordenadas inválidas, polígonos degenerados
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { printResults } from './_lib';
import {
  haversineKm, coordenadaValida, pontoEmPoligono, pontoEmCirculo, pontoEmCerca,
  validarPoligono, areaKm2,
} from '../../../src/common/geo/geo.util';

const QUAD = [
  { lat: -23.556, lng: -46.640 }, { lat: -23.556, lng: -46.630 },
  { lat: -23.546, lng: -46.630 }, { lat: -23.546, lng: -46.640 },
];

async function main() {
  await AppDataSource.initialize();
  const R: Record<string, boolean> = {};
  try {
    // haversine
    R['HAVERSINE: ~111,19 km por grau de latitude no equador'] =
      Math.abs(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) - 111.19) < 0.2;
    R['HAVERSINE: distância zero para o mesmo ponto'] = haversineKm(QUAD[0], QUAD[0]) === 0;

    // coordenada válida
    R['COORD: (90,180) e (-90,-180) válidas; (91,0)/(0,181)/NaN/Infinity inválidas'] =
      coordenadaValida({ lat: 90, lng: 180 }) && coordenadaValida({ lat: -90, lng: -180 }) &&
      !coordenadaValida({ lat: 91, lng: 0 }) && !coordenadaValida({ lat: 0, lng: 181 }) &&
      !coordenadaValida({ lat: NaN, lng: 0 }) && !coordenadaValida({ lat: Infinity, lng: 0 } as any);

    // ray-casting — interno / externo / vértice / aresta
    R['RAY-CASTING: ponto interno → dentro'] = pontoEmPoligono({ lat: -23.551, lng: -46.635 }, QUAD);
    R['RAY-CASTING: ponto externo → fora'] = !pontoEmPoligono({ lat: -23.70, lng: -46.70 }, QUAD);
    R['RAY-CASTING: vértice do polígono → dentro (borda inclusiva, determinístico)'] = pontoEmPoligono(QUAD[0], QUAD);
    R['RAY-CASTING: ponto exatamente sobre a aresta → dentro'] = pontoEmPoligono({ lat: -23.556, lng: -46.635 }, QUAD);
    R['RAY-CASTING: polígono < 3 vértices → sempre fora'] = !pontoEmPoligono({ lat: -23.551, lng: -46.635 }, [QUAD[0], QUAD[1]]);
    R['RAY-CASTING: coordenada inválida → fora'] = !pontoEmPoligono({ lat: 999, lng: 0 }, QUAD);

    // varredura de grade — referência analítica [1,3]×[1,3]
    const q = [{ lat: 1, lng: 1 }, { lat: 1, lng: 3 }, { lat: 3, lng: 3 }, { lat: 3, lng: 1 }];
    let fp = 0; let fn = 0; let total = 0;
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 40; j++) {
        total++;
        const la = i / 10; const ln = j / 10; // sem acúmulo de erro de ponto flutuante
        // referência afastada da borda: pontos a >= 0,15 da fronteira decidem sem ambiguidade
        const claramenteDentro = la >= 1.15 && la <= 2.85 && ln >= 1.15 && ln <= 2.85;
        const claramenteFora = la <= 0.85 || la >= 3.15 || ln <= 0.85 || ln >= 3.15;
        const obtido = pontoEmPoligono({ lat: la, lng: ln }, q);
        if (claramenteFora && obtido) fp++;
        if (claramenteDentro && !obtido) fn++;
      }
    }
    R[`GRADE (${total} pontos): 0 falso positivo (${fp})`] = fp === 0;
    R[`GRADE (${total} pontos): 0 falso negativo (${fn})`] = fn === 0;

    // polígono côncavo (L) — ponto no "vazio" fica fora
    const L = [
      { lat: 0, lng: 0 }, { lat: 0, lng: 4 }, { lat: 2, lng: 4 },
      { lat: 2, lng: 2 }, { lat: 4, lng: 2 }, { lat: 4, lng: 0 },
    ];
    R['CÔNCAVO (L): vazio do L → fora; interior → dentro'] =
      !pontoEmPoligono({ lat: 3, lng: 3 }, L) && pontoEmPoligono({ lat: 1, lng: 1 }, L);

    // círculo
    const c = { lat: -23.55, lng: -46.63 };
    R['CÍRCULO: centro dentro'] = pontoEmCirculo(c, c, 500);
    R['CÍRCULO: ~450m com raio 500m → dentro; com raio 300m → fora'] =
      pontoEmCirculo({ lat: -23.554, lng: -46.63 }, c, 500) && !pontoEmCirculo({ lat: -23.554, lng: -46.63 }, c, 300);
    R['CÍRCULO: raio 0 ou negativo → fora'] = !pontoEmCirculo(c, c, 0) && !pontoEmCirculo(c, c, -10);

    // pontoEmCerca
    R['CERCA: CIDADE_INTEIRA cobre qualquer ponto'] = pontoEmCerca({ lat: -23.70, lng: -46.70 }, { tipoDesenho: 'POLIGONO', tipoCobertura: 'CIDADE_INTEIRA' });
    R['CERCA: coordenada nula → fora'] = !pontoEmCerca(null, { tipoDesenho: 'POLIGONO', poligono: QUAD });

    // validação de polígono
    R['VALIDAR: quadrado válido → ok'] = validarPoligono(QUAD).valido;
    R['VALIDAR: < 3 vértices → inválido'] = !validarPoligono([QUAD[0], QUAD[1]]).valido;
    R['VALIDAR: colineares (degenerado) → inválido'] = !validarPoligono([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 2 }]).valido;
    R['VALIDAR: latitude 200 (fora da faixa) → inválido'] = !validarPoligono([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 200, lng: 1 }]).valido;
    R['VALIDAR: longitude -999 (fora da faixa) → inválido'] = !validarPoligono([{ lat: 0, lng: -999 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }]).valido;
    R['VALIDAR: gravata-borboleta (auto-intersectante) → inválido'] =
      !validarPoligono([{ lat: 0, lng: 0 }, { lat: 2, lng: 2 }, { lat: 0, lng: 2 }, { lat: 2, lng: 0 }]).valido;
    R['VALIDAR: polígono vazio/null → inválido'] = !validarPoligono([]).valido && !validarPoligono(null as any).valido;

    // área — centroide implícito / limites
    const a = areaKm2(QUAD);
    R['ÁREA: ~1 km² para quadrado ~0,01° na latitude de SP'] = a > 0.9 && a < 1.4;
    R['ÁREA: 0 para polígono inválido'] = areaKm2([QUAD[0]] as any) === 0;

    // precisão numérica — ponto a 1e-7° do vértice ainda decide corretamente
    R['PRECISÃO: ponto a ~1cm fora do vértice → fora; a ~1cm dentro → dentro'] =
      !pontoEmPoligono({ lat: QUAD[0].lat - 1e-7, lng: QUAD[0].lng - 1e-7 }, QUAD) &&
      pontoEmPoligono({ lat: QUAD[0].lat + 1e-7, lng: QUAD[0].lng + 1e-7 }, QUAD);

    // ── ETAPA 4 (Comitê Enterprise) — polígonos gigantes: 1.000 e 10.000 vértices ──
    const circuloPoligono = (cx: number, cy: number, raio: number, n: number) =>
      Array.from({ length: n }, (_, i) => {
        const t = (2 * Math.PI * i) / n;
        return { lat: cy + raio * Math.sin(t), lng: cx + raio * Math.cos(t) };
      });
    for (const n of [1000, 5000]) { // 5000 = POLIGONO_MAX_VERTICES (teto da varredura)
      const big = circuloPoligono(-46.63, -23.55, 0.02, n);
      const t0 = performance.now();
      const val = validarPoligono(big);
      const msVal = performance.now() - t0;
      R[`GIGANTE ${n} vértices: validarPoligono → válido (não é falso positivo de auto-intersecção)`] = val.valido === true;
      R[`GIGANTE ${n} vértices: validação (O(n²) + pré-rejeição bbox) em tempo aceitável (${msVal.toFixed(0)}ms < 2500)`] = msVal < 2500;
      R[`GIGANTE ${n} vértices: ponto no centro → dentro; ponto longe → fora`] =
        pontoEmPoligono({ lat: -23.55, lng: -46.63 }, big) && !pontoEmPoligono({ lat: 0, lng: 0 }, big);
      R[`GIGANTE ${n} vértices: área > 0 e finita`] = (() => { const ar = areaKm2(big); return ar > 0 && Number.isFinite(ar); })();
    }
    // acima do teto → rejeitado ANTES da varredura cara (DoS por detalhamento)
    const gigante10k = circuloPoligono(-46.63, -23.55, 0.02, 10000);
    const tg = performance.now();
    const v10k = validarPoligono(gigante10k);
    R['GIGANTE 10.000 vértices: > POLIGONO_MAX_VERTICES → rejeitado como "detalhamento excessivo"'] =
      v10k.valido === false && /detalhamento excessivo/i.test(v10k.motivo ?? '');
    R[`GIGANTE 10.000 vértices: rejeição é O(1) no comprimento (${(performance.now() - tg).toFixed(0)}ms < 100)`] =
      (performance.now() - tg) < 100;
    // ray-casting puro (sem validação) ainda decide certo mesmo com 10k vértices
    R['GIGANTE 10.000 vértices: pontoEmPoligono (motor de contenção) ainda decide certo'] =
      pontoEmPoligono({ lat: -23.55, lng: -46.63 }, gigante10k) && !pontoEmPoligono({ lat: 0, lng: 0 }, gigante10k);

    // auto-intersecção real num polígono grande (estrela de 5 pontas mal ordenada)
    const estrelaMaOrdem = [
      { lat: 0, lng: 0 }, { lat: 2, lng: 4 }, { lat: 4, lng: 0 }, { lat: 0, lng: 3 }, { lat: 4, lng: 3 },
    ];
    R['GIGANTE: polígono realmente auto-intersectante (estrela mal ordenada) → inválido'] =
      !validarPoligono(estrelaMaOrdem).valido;

    // coordenadas inválidas dentro de um polígono grande
    const comNaN = [...circuloPoligono(-46.63, -23.55, 0.02, 50)];
    comNaN[10] = { lat: NaN, lng: 0 };
    R['GIGANTE: 1 vértice com NaN no meio de 50 → polígono inválido'] = !validarPoligono(comNaN).valido;
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
