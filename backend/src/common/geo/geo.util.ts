// Gate Cercas Geográficas — geometria enterprise, única e testada.
//
// Antes, o algoritmo de ponto-em-cerca vivia INLINE e DUPLICADO em
// dynamic-fares.service.ts (Achado 7 do Gate Tarifas Dinâmicas). Este módulo
// centraliza: haversine, ray-casting robusto, ponto-em-círculo, ponto-em-cerca,
// validação de coordenada e validação de polígono (degenerado / auto-intersecção
// / fora de faixa). Sem PostGIS — tudo em JS puro, O(vértices).

export interface Ponto {
  lat: number;
  lng: number;
}

const R_TERRA_KM = 6371.0088; // raio médio (IUGG)

/** Distância em km entre dois pontos (haversine). */
export function haversineKm(a: Ponto, b: Ponto): number {
  const dLat = deg2rad(b.lat - a.lat);
  const dLng = deg2rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(deg2rad(a.lat)) * Math.cos(deg2rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

function deg2rad(d: number): number {
  return (d * Math.PI) / 180;
}

/** Coordenada geográfica válida: finita, lat ∈ [-90,90], lng ∈ [-180,180]. */
export function coordenadaValida(p: Ponto | null | undefined): p is Ponto {
  return (
    !!p &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lng >= -180 &&
    p.lng <= 180
  );
}

/**
 * Ray-casting (even-odd). Um ponto EXATAMENTE sobre uma aresta ou vértice é
 * tratado como DENTRO (determinístico — nunca "às vezes dentro, às vezes fora"
 * dependendo da ordem dos vértices). Fecha o anel automaticamente (último→primeiro).
 * Polígono com < 3 vértices → sempre `false` (não é área).
 */
export function pontoEmPoligono(p: Ponto, poligono: Ponto[]): boolean {
  if (!poligono || poligono.length < 3 || !coordenadaValida(p)) return false;

  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i];
    const b = poligono[j];
    if (!coordenadaValida(a) || !coordenadaValida(b)) continue;

    // Ponto sobre a aresta a-b → dentro (borda inclusiva, determinístico).
    if (pontoNaAresta(p, a, b)) return true;

    const intersecta =
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng;
    if (intersecta) dentro = !dentro;
  }
  return dentro;
}

/** Ponto colinear com o segmento a-b E dentro do bounding box do segmento. */
function pontoNaAresta(p: Ponto, a: Ponto, b: Ponto): boolean {
  const cross = (p.lat - a.lat) * (b.lng - a.lng) - (p.lng - a.lng) * (b.lat - a.lat);
  if (Math.abs(cross) > 1e-9) return false;
  const dot = (p.lng - a.lng) * (b.lng - a.lng) + (p.lat - a.lat) * (b.lat - a.lat);
  if (dot < 0) return false;
  const lenSq = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2;
  return dot <= lenSq;
}

/** Ponto dentro de um círculo geodésico (centro + raio em metros). Borda inclusiva. */
export function pontoEmCirculo(p: Ponto, centro: Ponto, raioMetros: number): boolean {
  if (!coordenadaValida(p) || !coordenadaValida(centro) || !(raioMetros > 0)) return false;
  return haversineKm(p, centro) * 1000 <= raioMetros + 1e-6;
}

// Contrato mínimo de uma cerca para os testes de contenção (evita importar a
// entidade TypeORM inteira aqui — quebra de dependência circular).
export interface CercaGeometrica {
  tipoDesenho: 'POLIGONO' | 'CIRCULO' | string;
  tipoCobertura?: 'CIDADE_INTEIRA' | 'PERSONALIZADA' | string;
  poligono?: Ponto[] | null;
  circuloCentro?: Ponto | null;
  circuloRaioMetros?: number | string | null;
}

/**
 * Ponto dentro da cerca.
 *  • CIDADE_INTEIRA → cobre qualquer ponto (o operador escolheu escopo municipal;
 *    a checagem de cidade é responsabilidade do chamador).
 *  • CIRCULO → ponto-em-círculo.
 *  • POLIGONO (default) → ray-casting.
 * Coordenada inválida ou geometria ausente → `false` (nunca inventa cobertura).
 */
export function pontoEmCerca(p: Ponto | null | undefined, cerca: CercaGeometrica): boolean {
  if (!coordenadaValida(p)) return false;
  if (cerca.tipoCobertura === 'CIDADE_INTEIRA') return true;
  if (cerca.tipoDesenho === 'CIRCULO') {
    return cerca.circuloCentro
      ? pontoEmCirculo(p, cerca.circuloCentro, Number(cerca.circuloRaioMetros || 0))
      : false;
  }
  return pontoEmPoligono(p, cerca.poligono || []);
}

export interface ValidacaoPoligono {
  valido: boolean;
  motivo?: string;
}

// Teto de vértices da checagem de auto-intersecção (O(n²) mesmo com a
// pré-rejeição por bounding box). O DTO já limita a 2 000 (@ArrayMaxSize) — este
// teto de 5 000 é a rede de segurança do motor para qualquer chamador direto:
// acima disso um anel é "detalhamento excessivo" (importação de GeoJSON bruto,
// traçado de GPS não simplificado) e é rejeitado antes da varredura cara.
export const POLIGONO_MAX_VERTICES = 5000;

/**
 * Valida um anel de polígono para PERSISTÊNCIA:
 *  • 3 ≤ vértices ≤ POLIGONO_MAX_VERTICES
 *  • toda coordenada finita e dentro da faixa
 *  • não-degenerado (área > 0 — nem todos colineares / coincidentes)
 *  • sem auto-intersecção (arestas não-adjacentes não se cruzam)
 */
export function validarPoligono(poligono: Ponto[] | null | undefined): ValidacaoPoligono {
  if (!Array.isArray(poligono) || poligono.length < 3) {
    return { valido: false, motivo: 'Polígono precisa de pelo menos 3 vértices.' };
  }
  if (poligono.length > POLIGONO_MAX_VERTICES) {
    return { valido: false, motivo: `Polígono com detalhamento excessivo (máximo ${POLIGONO_MAX_VERTICES} vértices).` };
  }
  for (const v of poligono) {
    if (!coordenadaValida(v)) {
      return { valido: false, motivo: 'Vértice com coordenada inválida (lat ∈ [-90,90], lng ∈ [-180,180]).' };
    }
  }
  if (Math.abs(areaAssinada(poligono)) < 1e-12) {
    return { valido: false, motivo: 'Polígono degenerado (área nula — vértices colineares ou coincidentes).' };
  }
  if (temAutoIntersecao(poligono)) {
    return { valido: false, motivo: 'Polígono auto-intersectante (as arestas se cruzam).' };
  }
  return { valido: true };
}

/** Área assinada (shoelace) em graus² — sinal indica orientação. */
export function areaAssinada(poligono: Ponto[]): number {
  let soma = 0;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    soma += (poligono[j].lng + poligono[i].lng) * (poligono[j].lat - poligono[i].lat);
  }
  return soma / 2;
}

/** Área geodésica aproximada em km² (esférica). */
export function areaKm2(poligono: Ponto[] | null | undefined): number {
  if (!Array.isArray(poligono) || poligono.length < 3) return 0;
  let total = 0;
  const n = poligono.length;
  for (let i = 0; i < n; i++) {
    const p1 = poligono[i];
    const p2 = poligono[(i + 1) % n];
    total += deg2rad(p2.lng - p1.lng) * (2 + Math.sin(deg2rad(p1.lat)) + Math.sin(deg2rad(p2.lat)));
  }
  return Math.abs((total * R_TERRA_KM * R_TERRA_KM) / 2);
}

// Só detecta CRUZAMENTO PRÓPRIO de arestas não-adjacentes (gravata-borboleta).
// Toque de extremidade / quase-colinearidade NÃO é auto-intersecção — em
// polígonos densos (1000 vértices de um traçado de mapa) isso seria só ruído
// numérico e reprovaria um polígono perfeitamente válido.
function temAutoIntersecao(poligono: Ponto[]): boolean {
  const n = poligono.length;
  // escala típica das coordenadas → epsilon relativo para o produto vetorial
  let minLat = Infinity; let maxLat = -Infinity; let minLng = Infinity; let maxLng = -Infinity;
  for (const p of poligono) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const span = Math.max(maxLat - minLat, maxLng - minLng, 1e-9);
  const eps = span * span * 1e-9;
  for (let i = 0; i < n; i++) {
    const a1 = poligono[i];
    const a2 = poligono[(i + 1) % n];
    // Comitê Enterprise — ETAPA 4: pré-rejeição por bounding box da aresta A.
    // Sem isto o teste é O(n²) puro (10k vértices ≈ 100M pares); um polígono
    // simples (traçado de mapa, círculo denso) tem arestas distantes cujas
    // caixas nunca se tocam → o par é descartado em 4 comparações. Cai para
    // ~O(n·k) no caso comum. A validação roda em todo create/update.
    const aMinLat = a1.lat < a2.lat ? a1.lat : a2.lat;
    const aMaxLat = a1.lat > a2.lat ? a1.lat : a2.lat;
    const aMinLng = a1.lng < a2.lng ? a1.lng : a2.lng;
    const aMaxLng = a1.lng > a2.lng ? a1.lng : a2.lng;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // aresta que fecha o anel é adjacente à 1ª
      const b1 = poligono[j];
      const b2 = poligono[(j + 1) % n];
      if (Math.min(b1.lat, b2.lat) > aMaxLat || Math.max(b1.lat, b2.lat) < aMinLat ||
          Math.min(b1.lng, b2.lng) > aMaxLng || Math.max(b1.lng, b2.lng) < aMinLng) continue;
      if (cruzamentoProprio(a1, a2, b1, b2, eps)) return true;
    }
  }
  return false;
}

function cross(o: Ponto, a: Ponto, b: Ponto): number {
  return (a.lng - o.lng) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lng - o.lng);
}

function cruzamentoProprio(p1: Ponto, q1: Ponto, p2: Ponto, q2: Ponto, eps: number): boolean {
  const d1 = cross(p1, q1, p2);
  const d2 = cross(p1, q1, q2);
  const d3 = cross(p2, q2, p1);
  const d4 = cross(p2, q2, q1);
  // sinais estritamente opostos nos dois testes → as arestas se atravessam
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
         ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}

export interface Retangulo {
  sul: number;
  oeste: number;
  norte: number;
  leste: number;
}

/**
 * COMP-F1-03 — retângulo que envolve as cercas (polígonos e círculos), com
 * margem em km. `null` quando não há geometria utilizável ou alguma cerca é
 * CIDADE_INTEIRA (sem desenho — não há retângulo honesto a calcular).
 */
export function retanguloDasCercas(cercas: CercaGeometrica[], margemKm = 0): Retangulo | null {
  if (!cercas.length || cercas.some((c) => c.tipoCobertura === 'CIDADE_INTEIRA')) return null;
  const pts: Ponto[] = [];
  for (const c of cercas) {
    if (c.tipoDesenho === 'CIRCULO') {
      if (!coordenadaValida(c.circuloCentro)) continue;
      const raioKm = Number(c.circuloRaioMetros || 0) / 1000;
      const dLat = raioKm / 111.32;
      const dLng = raioKm / (111.32 * Math.max(0.01, Math.cos(deg2rad(c.circuloCentro.lat))));
      pts.push({ lat: c.circuloCentro.lat - dLat, lng: c.circuloCentro.lng - dLng });
      pts.push({ lat: c.circuloCentro.lat + dLat, lng: c.circuloCentro.lng + dLng });
    } else {
      for (const p of c.poligono ?? []) if (coordenadaValida(p)) pts.push(p);
    }
  }
  if (!pts.length) return null;
  const sul = Math.min(...pts.map((p) => p.lat));
  const norte = Math.max(...pts.map((p) => p.lat));
  const oeste = Math.min(...pts.map((p) => p.lng));
  const leste = Math.max(...pts.map((p) => p.lng));
  const mLat = margemKm / 111.32;
  const mLng = margemKm / (111.32 * Math.max(0.01, Math.cos(deg2rad((sul + norte) / 2))));
  return {
    sul: Math.max(-90, sul - mLat), norte: Math.min(90, norte + mLat),
    oeste: Math.max(-180, oeste - mLng), leste: Math.min(180, leste + mLng),
  };
}
