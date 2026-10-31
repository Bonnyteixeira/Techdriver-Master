/**
 * Tema White Label do Painel: troca a família de azuis da marca TechDriver
 * pelas cores do cliente, sem tocar nos ~1.100 usos espalhados pelos módulos.
 *
 * Como funciona: lê as regras de CSS já carregadas (Tailwind gera
 * `bg-[#0055FF]`, `hover:bg-[#1A6BFF]`, `border-[#0055FF]/60`...), encontra as
 * declarações com esses azuis e acrescenta, NO FIM, uma folha com as mesmas
 * regras usando variáveis da marca. Mesmo seletor + depois = vence; variantes
 * mais específicas (`:hover` de outra cor, `focus`) continuam vencendo como
 * antes. A transparência das variantes (`/15`, `/60`) é preservada.
 *
 * Cobre classes; cores passadas em `style` (ex.: efeitos de brilho) seguem a
 * cor da rede — são detalhes decorativos.
 */

const ID_FOLHA = "tema-marca-painel";

// Azuis da marca TechDriver → tom equivalente na paleta do cliente.
const AZUIS: { rgb: [number, number, number]; tom: string }[] = [
  { rgb: [0, 85, 255], tom: "500" },   // #0055FF primária
  { rgb: [26, 107, 255], tom: "400" }, // #1A6BFF hover
  { rgb: [0, 71, 221], tom: "600" },   // #0047DD borda
  { rgb: [60, 130, 255], tom: "300" }, // #3C82FF destaque/brilho
  { rgb: [107, 155, 255], tom: "200" },// #6B9BFF texto claro
];

const hexParaRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
};
const misturar = (a: [number, number, number], b: [number, number, number], t: number) =>
  a.map((v, i) => Math.round(v + (b[i] - v) * t)) as [number, number, number];

/** Escala da cor primária do cliente nos mesmos papéis dos azuis da rede. */
export const escalaDaMarca = (primaria: string): Record<string, [number, number, number]> => {
  const p = hexParaRgb(primaria);
  const branco: [number, number, number] = [255, 255, 255];
  const preto: [number, number, number] = [0, 0, 0];
  return { "500": p, "400": misturar(p, branco, 0.12), "600": misturar(p, preto, 0.15), "300": misturar(p, branco, 0.25), "200": misturar(p, branco, 0.42) };
};

// rgb(0 85 255 / x) | rgb(0, 85, 255) | rgba(0, 85, 255, x) | #0055ff
const padroes = AZUIS.map(({ rgb: [r, g, b], tom }) => ({
  tom,
  re: new RegExp(`rgba?\\(\\s*${r}[\\s,]+${g}[\\s,]+${b}\\s*(?:[,/]\\s*([^)]+))?\\)|#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}\\b`, "gi"),
}));

const trocarCores = (css: string) => {
  let mudou = false;
  let saida = css;
  for (const { tom, re } of padroes) {
    saida = saida.replace(re, (_m, alfa?: string) => {
      mudou = true;
      return alfa ? `rgb(var(--marca-${tom}) / ${alfa.trim()})` : `rgb(var(--marca-${tom}))`;
    });
  }
  return mudou ? saida : null;
};

/** Percorre as regras (inclusive dentro de @media/@supports) gerando o CSS substituto. */
const coletar = (regras: CSSRuleList, saida: string[]) => {
  for (const regra of Array.from(regras)) {
    if (regra instanceof CSSStyleRule) {
      const corpo = trocarCores(regra.style.cssText);
      if (corpo) saida.push(`${regra.selectorText}{${corpo}}`);
    } else if (regra instanceof CSSMediaRule) {
      const dentro: string[] = [];
      coletar(regra.cssRules, dentro);
      if (dentro.length) saida.push(`@media ${regra.conditionText}{${dentro.join("")}}`);
    } else if (regra instanceof CSSSupportsRule) {
      const dentro: string[] = [];
      coletar(regra.cssRules, dentro);
      if (dentro.length) saida.push(`@supports ${regra.conditionText}{${dentro.join("")}}`);
    }
  }
};

let observador: MutationObserver | null = null;
let primariaAtual: string | null = null;

const montarFolha = () => {
  if (!primariaAtual) return;
  const escala = escalaDaMarca(primariaAtual);
  const regras: string[] = [];
  for (const folha of Array.from(document.styleSheets)) {
    if ((folha.ownerNode as HTMLElement | null)?.id === ID_FOLHA) continue;
    let lista: CSSRuleList;
    try { lista = folha.cssRules; } catch { continue; } // folha de outra origem (ex.: Google Fonts) — não tem azul da marca
    coletar(lista, regras);
  }
  const vars = Object.entries(escala).map(([tom, rgb]) => `--marca-${tom}:${rgb.join(" ")};`).join("");
  let el = document.getElementById(ID_FOLHA) as HTMLStyleElement | null;
  if (!el) { el = document.createElement("style"); el.id = ID_FOLHA; }
  el.textContent = `:root{${vars}}${regras.join("")}`;
  document.head.appendChild(el); // sempre a última folha: mesmo seletor declarado depois vence
};

/** Aplica (ou atualiza) o tema da marca no Painel. */
export const aplicarTemaMarca = (primaria: string) => {
  primariaAtual = primaria;
  montarFolha();
  // CSS novo (HMR em dev, folha carregada depois): remonta, sem reentrar na própria folha.
  if (!observador) {
    let agendado: ReturnType<typeof setTimeout> | null = null;
    observador = new MutationObserver((muts) => {
      const relevante = muts.some((m) => Array.from(m.addedNodes).some((n) => (n instanceof HTMLStyleElement || n instanceof HTMLLinkElement) && (n as HTMLElement).id !== ID_FOLHA));
      if (!relevante) return;
      if (agendado) clearTimeout(agendado);
      agendado = setTimeout(montarFolha, 150);
    });
    observador.observe(document.head, { childList: true });
  }
};

/** Volta ao tema da rede (logout, troca para usuário sem marca própria). */
export const removerTemaMarca = () => {
  primariaAtual = null;
  observador?.disconnect();
  observador = null;
  document.getElementById(ID_FOLHA)?.remove();
};
