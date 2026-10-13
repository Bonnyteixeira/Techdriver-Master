// Utilitários de cor da Minha Marca: validação hex (mesma regra do backend),
// contraste WCAG e paletas sugeridas.

export const HEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

/** "#abc" → "#AABBCC"; inválido → null. */
export const normalizarHex = (v: string): string | null => {
  const s = v.trim().startsWith("#") ? v.trim() : `#${v.trim()}`;
  if (!HEX.test(s)) return null;
  const h = s.slice(1);
  return `#${(h.length === 3 ? h.split("").map((c) => c + c).join("") : h).toUpperCase()}`;
};

const canal = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** Luminância relativa (WCAG 2.x). */
export const luminancia = (hex: string) => {
  const n = normalizarHex(hex) ?? "#000000";
  const r = parseInt(n.slice(1, 3), 16), g = parseInt(n.slice(3, 5), 16), b = parseInt(n.slice(5, 7), 16);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
};

export const contraste = (a: string, b: string) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

/** Cor de texto legível (branco ou quase-preto) sobre um fundo. */
export const textoSobre = (fundo: string) => (contraste(fundo, "#FFFFFF") >= contraste(fundo, "#111111") ? "#FFFFFF" : "#111111");

export type NivelContraste = { razao: number; nivel: "AAA" | "AA" | "AA grande" | "Baixo"; ok: boolean };

/** Classificação WCAG para texto normal (AA ≥ 4,5; AAA ≥ 7; "AA grande" ≥ 3 só serve para texto grande/ícones). */
export const avaliarContraste = (frente: string, fundo: string): NivelContraste => {
  const razao = contraste(frente, fundo);
  if (razao >= 7) return { razao, nivel: "AAA", ok: true };
  if (razao >= 4.5) return { razao, nivel: "AA", ok: true };
  if (razao >= 3) return { razao, nivel: "AA grande", ok: false };
  return { razao, nivel: "Baixo", ok: false };
};

export const PALETAS_SUGERIDAS: { nome: string; primaria: string; secundaria: string; destaque: string }[] = [
  { nome: "Azul confiança", primaria: "#0055FF", secundaria: "#0B1220", destaque: "#FFB020" },
  { nome: "Verde mobilidade", primaria: "#00A86B", secundaria: "#0E1A14", destaque: "#FFD23F" },
  { nome: "Roxo premium", primaria: "#6D28D9", secundaria: "#140B24", destaque: "#F472B6" },
  { nome: "Laranja energia", primaria: "#F97316", secundaria: "#1A1008", destaque: "#2563EB" },
  { nome: "Grafite executivo", primaria: "#1F2937", secundaria: "#0A0A0A", destaque: "#D4AF37" },
];
