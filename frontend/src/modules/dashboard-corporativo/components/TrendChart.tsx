import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { BarDatum } from "../../financeiro/components/MiniBarChart";

/**
 * Gráfico de tendência (área + linha) em SVG puro — o projeto não usa biblioteca
 * de gráficos. Substitui as barras horizontais do MiniBarChart na "Evolução da
 * Rede": a série ali é temporal e cumulativa, e barras horizontais empilhadas por
 * data escondem exatamente o que a seção existe para mostrar (a curva de
 * crescimento). Área + linha é a forma correta para variação no tempo.
 *
 * Cada card exibe UMA série, nomeada pelo próprio título — a cor não é o único
 * portador da identidade (nenhuma legenda por cor é necessária, e a leitura não
 * depende de distinguir azul de roxo). As cores seguem as já usadas nos
 * StatCards para as mesmas entidades, mantendo consistência de entidade no painel.
 */

const SURFACE = "#171717"; // neutral-900 — fundo do card, usado nos anéis dos marcadores

/** Largura real do container (o SVG precisa de px, não de %, para posicionar rótulos). */
function useLarguraElemento<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setLargura(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setLargura(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, largura] as const;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Catmull-Rom com pontos de controle travados entre os vizinhos: curva suave sem
 * overshoot (uma série cumulativa nunca deve "descer" visualmente entre dois
 * pontos iguais só por causa da suavização).
 */
function suavizar(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const loY = Math.min(p1.y, p2.y);
    const hiY = Math.max(p1.y, p2.y);
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6, loY, hiY);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6, loY, hiY);
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

const PAD = { top: 14, right: 10, bottom: 20, left: 10 };

export const TrendAreaChart: React.FC<{
  data: BarDatum[];
  color: string;
  altura?: number;
  formatValue?: (v: number) => string;
  emptyLabel?: string;
  ariaLabel?: string;
}> = ({ data, color, altura = 150, formatValue = (v) => v.toLocaleString("pt-BR"), emptyLabel = "Sem dados para o período selecionado.", ariaLabel }) => {
  const [wrapRef, largura] = useLarguraElemento<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const reduzMovimento = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // id único por instância — vários cards renderizam o próprio <linearGradient>
  // e não podem colidir. `useId` traz ":" , inválido dentro de url(#...).
  const gradId = `grad-${useId().replace(/:/g, "")}`;

  const geo = useMemo(() => {
    if (data.length === 0 || largura <= 0) return null;
    const w = largura;
    const h = altura;
    const plotW = Math.max(1, w - PAD.left - PAD.right);
    const plotH = Math.max(1, h - PAD.top - PAD.bottom);

    const valores = data.map((d) => d.value);
    const bruto = { min: Math.min(...valores), max: Math.max(...valores) };
    const span = bruto.max - bruto.min;
    // Folga vertical para a curva não encostar nas bordas; série constante recebe
    // um domínio artificial para não virar uma linha colada no topo.
    const dom = span === 0
      ? { min: bruto.min - Math.max(1, Math.abs(bruto.min) * 0.1), max: bruto.max + Math.max(1, Math.abs(bruto.max) * 0.1) }
      : { min: bruto.min - span * 0.18, max: bruto.max + span * 0.18 };
    const domSpan = dom.max - dom.min || 1;

    const x = (i: number) => PAD.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const y = (v: number) => PAD.top + plotH - ((v - dom.min) / domSpan) * plotH;

    const pts = data.map((d, i) => ({ x: x(i), y: y(d.value), value: d.value, label: d.label }));
    const linha = suavizar(pts);
    const base = PAD.top + plotH;
    const area = `${linha} L ${pts[pts.length - 1].x.toFixed(2)} ${base} L ${pts[0].x.toFixed(2)} ${base} Z`;

    // Grade: 3 níveis recessivos sobre o domínio bruto (valores reais, não os folgados).
    const grade = [0, 0.5, 1].map((t) => ({ v: bruto.min + span * t, y: y(bruto.min + span * t) }));

    // Rótulos do eixo X: todos quando cabem, senão primeiro / meio / último.
    const cabeTodos = data.length * 44 <= plotW;
    const idxLabels = cabeTodos
      ? data.map((_, i) => i)
      : Array.from(new Set([0, Math.floor((data.length - 1) / 2), data.length - 1]));

    return { w, h, plotH, pts, linha, area, base, grade, idxLabels, plotW };
  }, [data, largura, altura]);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed border-neutral-800 bg-neutral-950/40" style={{ height: altura }}>
        <p className="px-3 text-center text-xs text-neutral-500">{emptyLabel}</p>
      </div>
    );
  }

  const ativo = hover != null && geo ? geo.pts[hover] : null;

  const aoMover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!geo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = e.clientX - rect.left;
    const passo = data.length === 1 ? geo.plotW : geo.plotW / (data.length - 1);
    const idx = clamp(Math.round((rel - PAD.left) / passo), 0, data.length - 1);
    setHover(idx);
  };

  return (
    <div
      ref={wrapRef}
      className="relative touch-pan-y select-none"
      style={{ height: altura }}
      onPointerMove={aoMover}
      onPointerLeave={() => setHover(null)}
    >
      {geo && (
        <svg
          width={geo.w}
          height={geo.h}
          role="img"
          aria-label={ariaLabel ?? `Evolução de ${data[0].label} a ${data[data.length - 1].label}`}
          className="overflow-visible"
        >
          <defs>
            {/* preenchimento da área — mais denso no topo, some na base */}
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.55" />
              <stop offset="45%" stopColor={color} stopOpacity="0.16" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
            {/* linha: gradiente horizontal com um "sheen" claro no meio */}
            <linearGradient id={`${gradId}-line`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={color} />
              <stop offset="45%" stopColor={color} />
              <stop offset="63%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="82%" stopColor={color} />
              <stop offset="100%" stopColor={color} />
            </linearGradient>
            <filter id={`${gradId}-glow`} x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={color} floodOpacity="0.7" />
            </filter>
          </defs>

          {/* Grade recessiva */}
          {geo.grade.map((g, i) => (
            <line key={i} x1={PAD.left} x2={geo.w - PAD.right} y1={g.y} y2={g.y} stroke="#ffffff" strokeOpacity={i === 0 ? 0.1 : 0.05} strokeDasharray={i === 0 ? undefined : "3 5"} strokeWidth={1} />
          ))}

          <path d={geo.area} fill={`url(#${gradId})`} />
          {/* rastro luminoso por baixo + linha nítida com sheen por cima */}
          <path d={geo.linha} fill="none" stroke={color} strokeOpacity={0.3} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" filter={`url(#${gradId}-glow)`} />
          <path d={geo.linha} fill="none" stroke={`url(#${gradId}-line)`} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />

          {/* Ponto luminoso em cada dado */}
          {geo.pts.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={2.4} fill={color} stroke={SURFACE} strokeWidth={1} style={{ filter: `drop-shadow(0 0 4px ${color}bb)` }} />
          ))}

          {/* Marcador do último ponto — halo pulsante + anel da superfície */}
          {!reduzMovimento && (
            <circle cx={geo.pts[geo.pts.length - 1].x} cy={geo.pts[geo.pts.length - 1].y} r={4} fill="none" stroke={color} strokeWidth={1.5} opacity={0.7}>
              <animate attributeName="r" values="4;12;4" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.75;0;0.75" dur="2.4s" repeatCount="indefinite" />
            </circle>
          )}
          <circle cx={geo.pts[geo.pts.length - 1].x} cy={geo.pts[geo.pts.length - 1].y} r={5} fill={color} stroke={SURFACE} strokeWidth={2} style={{ filter: `drop-shadow(0 0 8px ${color})` }} />

          {/* Crosshair do hover */}
          {ativo && (
            <>
              <line x1={ativo.x} x2={ativo.x} y1={PAD.top - 4} y2={geo.base} stroke="#ffffff" strokeOpacity={0.22} strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={ativo.x} cy={ativo.y} r={5} fill={color} stroke={SURFACE} strokeWidth={2} />
            </>
          )}

          {/* Eixo X */}
          {geo.idxLabels.map((i) => (
            <text
              key={i}
              x={clamp(geo.pts[i].x, PAD.left + 12, geo.w - PAD.right - 12)}
              y={geo.h - 5}
              textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
              className="fill-neutral-600 text-[10px]"
            >
              {data[i].label}
            </text>
          ))}
        </svg>
      )}

      {/* Tooltip */}
      {ativo && geo && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-neutral-700 bg-neutral-950/95 px-2.5 py-1.5 shadow-xl backdrop-blur-sm"
          style={{ left: clamp(ativo.x, 54, geo.w - 54), top: Math.max(0, ativo.y - 52) }}
        >
          <p className="whitespace-nowrap text-[10px] uppercase tracking-[0.1em] text-neutral-500">{ativo.label}</p>
          <p className="flex items-center gap-1.5 whitespace-nowrap text-xs font-bold text-white">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
            {formatValue(ativo.value)}
          </p>
        </div>
      )}
    </div>
  );
};

/** Card de métrica: valor atual + variação no período + curva. */
export const MetricTrendCard: React.FC<{
  titulo: string;
  icone: React.ReactNode;
  cor: string;
  data: BarDatum[];
  sufixo?: string;
  formatValue?: (v: number) => string;
  altura?: number;
}> = ({ titulo, icone, cor, data, sufixo, formatValue = (v) => v.toLocaleString("pt-BR"), altura = 150 }) => {
  const primeiro = data[0]?.value ?? 0;
  const ultimo = data[data.length - 1]?.value ?? 0;
  const variacao = ultimo - primeiro;
  const percentual = primeiro > 0 ? (variacao / primeiro) * 100 : null;
  const positivo = variacao > 0;
  const negativo = variacao < 0;

  return (
    <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3.5 transition-colors duration-200 hover:border-neutral-700">
      {/* Fio de acento no topo — identidade da métrica sem tingir texto */}
      <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${cor}1A`, color: cor }}>
            {icone}
          </span>
          <p className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">{titulo}</p>
        </div>
        {data.length > 1 && (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
              positivo
                ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300"
                : negativo
                  ? "border-red-800/40 bg-red-500/10 text-red-300"
                  : "border-neutral-700 bg-neutral-800/60 text-neutral-400"
            }`}
            title={`Variação no período: ${variacao >= 0 ? "+" : ""}${formatValue(variacao)}`}
          >
            {positivo ? <TrendingUp size={11} /> : negativo ? <TrendingDown size={11} /> : <Minus size={11} />}
            {percentual != null ? `${percentual >= 0 ? "+" : ""}${percentual.toFixed(1)}%` : `${variacao >= 0 ? "+" : ""}${formatValue(variacao)}`}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-baseline gap-1.5">
        <p className="text-2xl font-bold leading-none text-white">{formatValue(ultimo)}</p>
        {sufixo && <span className="text-[11px] text-neutral-500">{sufixo}</span>}
      </div>
      {data.length > 1 && (
        <p className="mt-1 text-[11px] text-neutral-500">
          {variacao === 0 ? "estável" : `${variacao > 0 ? "+" : ""}${formatValue(variacao)}`} desde {data[0].label}
        </p>
      )}

      <div className="mt-2.5">
        <TrendAreaChart data={data} color={cor} altura={altura} formatValue={formatValue} ariaLabel={`${titulo}: evolução de ${data[0]?.label ?? ""} a ${data[data.length - 1]?.label ?? ""}`} />
      </div>
    </div>
  );
};

/**
 * Painel de série temporal para dentro de um SectionCard que já tem título
 * próprio ("Corridas", "Receita"): uma faixa-resumo enxuta (Total / Média / Pico)
 * acima do gráfico de área. Substitui as barras horizontais do MiniBarChart —
 * a série é temporal e contínua, área + linha é a forma certa.
 */
export const TimeSeriesPanel: React.FC<{
  data: BarDatum[];
  color: string;
  formatValue?: (v: number) => string;
  altura?: number;
  rotuloMedia?: string;
  emptyLabel?: string;
}> = ({ data, color, formatValue = (v) => v.toLocaleString("pt-BR"), altura = 190, rotuloMedia = "Média", emptyLabel }) => {
  const resumo = useMemo(() => {
    if (data.length === 0) return null;
    const valores = data.map((d) => d.value);
    const total = valores.reduce((a, b) => a + b, 0);
    const picoIdx = valores.indexOf(Math.max(...valores));
    return { total, media: total / valores.length, pico: valores[picoIdx], picoLabel: data[picoIdx].label };
  }, [data]);

  return (
    <div>
      {resumo && (
        <div className="mb-3 grid grid-cols-3 gap-2">
          {[
            { k: "Total no período", v: formatValue(resumo.total), s: `${data.length} ${data.length === 1 ? "ponto" : "pontos"}` },
            { k: rotuloMedia, v: formatValue(resumo.media), s: "por ponto" },
            { k: "Pico", v: formatValue(resumo.pico), s: resumo.picoLabel },
          ].map((c) => (
            <div
              key={c.k}
              className="group relative min-w-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/60 px-2.5 py-2 transition-colors hover:border-neutral-700"
            >
              {/* fio de acento à esquerda + brilho difuso no canto */}
              <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: color }} />
              <span
                className="pointer-events-none absolute -right-4 -top-5 h-12 w-12 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-45"
                style={{ background: color }}
              />
              <p className="relative truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">{c.k}</p>
              <p className="relative mt-0.5 truncate text-sm font-bold text-white">{c.v}</p>
              <p className="relative truncate text-[10px] text-neutral-600">{c.s}</p>
            </div>
          ))}
        </div>
      )}
      <TrendAreaChart data={data} color={color} altura={altura} formatValue={formatValue} emptyLabel={emptyLabel} />
    </div>
  );
};

/**
 * Ranking horizontal (comparação de magnitude entre entidades — franquias,
 * categorias). Barras finas ancoradas na base, extremidade arredondada, valor
 * em rótulo direto, número de posição. Uma única matiz (comparação de grandeza,
 * não de identidade); `color` por item sobrepõe quando faz sentido.
 */
export const RankBarChart: React.FC<{
  data: BarDatum[];
  color?: string;
  formatValue?: (v: number) => string;
  maxRows?: number;
  emptyLabel?: string;
}> = ({ data, color = "#3C82FF", formatValue = (v) => v.toLocaleString("pt-BR"), maxRows = 12, emptyLabel = "Sem dados para o período selecionado." }) => {
  const [hover, setHover] = useState<string | null>(null);
  const linhas = useMemo(() => [...data].sort((a, b) => b.value - a.value).slice(0, maxRows), [data, maxRows]);
  const max = Math.max(1, ...linhas.map((d) => d.value));

  if (data.length === 0) return <p className="py-8 text-center text-sm text-neutral-500">{emptyLabel}</p>;

  return (
    <div className="space-y-1.5">
      {linhas.map((d, i) => {
        const c = d.color ?? color;
        const ativo = hover === d.label;
        return (
          <div
            key={d.label}
            className="group grid grid-cols-[1.5rem_1fr] items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors"
            style={{ backgroundColor: ativo ? "#ffffff0a" : "transparent" }}
            onPointerEnter={() => setHover(d.label)}
            onPointerLeave={() => setHover(null)}
          >
            <span
              className="grid h-5 w-5 place-items-center rounded-md text-[11px] font-bold tabular-nums transition-colors"
              style={
                i === 0
                  ? { color: c, backgroundColor: `${c}1f`, boxShadow: `inset 0 0 0 1px ${c}44` }
                  : { color: "#737373", backgroundColor: "#26262633" }
              }
            >
              {i + 1}
            </span>
            <div className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className={`truncate ${i === 0 ? "font-medium text-white" : "text-neutral-300"}`}>{d.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-white">{formatValue(d.value)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800/80">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(2, (d.value / max) * 100)}%`,
                    background: `linear-gradient(90deg, ${c}88, ${c})`,
                    boxShadow: ativo ? `0 0 14px ${c}88` : i === 0 ? `0 0 10px ${c}55` : undefined,
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}
      {data.length > maxRows && (
        <p className="pt-1 text-center text-[10px] text-neutral-600">+{data.length - maxRows} não exibidas</p>
      )}
    </div>
  );
};

/** Visão tabular das mesmas séries — alternativa acessível ao gráfico. */
export const TabelaSeries: React.FC<{
  series: { titulo: string; cor: string; data: BarDatum[] }[];
  formatValue?: (v: number) => string;
}> = ({ series, formatValue = (v) => v.toLocaleString("pt-BR") }) => {
  const periodos = series[0]?.data.map((d) => d.label) ?? [];
  if (periodos.length === 0) return <p className="py-8 text-center text-sm text-neutral-500">Sem dados para o período selecionado.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-800">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.1em] text-neutral-400">
          <tr>
            <th className="sticky left-0 bg-neutral-950 px-4 py-2.5">Métrica</th>
            {periodos.map((p) => <th key={p} className="px-3 py-2.5 text-right font-semibold">{p}</th>)}
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.titulo} className="border-b border-neutral-800 last:border-0 transition hover:bg-neutral-800/40">
              <td className="sticky left-0 bg-neutral-900 px-4 py-2.5 font-semibold text-white">
                <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: s.cor }} />
                {s.titulo}
              </td>
              {s.data.map((d) => <td key={d.label} className="px-3 py-2.5 text-right text-neutral-300">{formatValue(d.value)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default TrendAreaChart;
