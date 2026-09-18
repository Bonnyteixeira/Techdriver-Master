import React, { useId, useMemo, useState } from "react";
import type { BarDatum } from "../../modules/financeiro/components/MiniBarChart";
import { CardGlow } from "./card-glow";

/**
 * Composição parte-do-todo — anel (donut) para a leitura de relance + um ranking
 * com participação (%) para o número exato e a ordem. Mesmo vocabulário visual
 * do Dashboard Corporativo ("Veículos por Categoria"): arcos com gradiente,
 * folga de 2px entre eles, arco ativo "explode" pra fora com bloom, centro
 * mostra o total (ou a fatia sob o cursor), CardGlow na cor do líder.
 *
 * Genérico: `unidade` e `leaderNoun` trocam o texto pra qualquer domínio
 * (categorias por método, veículos por categoria, corridas por cidade…).
 *
 * Paleta categórica de fallback validada para superfície escura (skill dataviz).
 * A identidade nunca é só a cor — nome + ponto + valor acompanham cada linha.
 */
const PALETA = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"];
const COR_OUTRAS = "#6b7280";
const SURFACE = "#171717"; // neutral-900 — cor do card e dos gaps entre arcos

const BOX = 200;
const CX = BOX / 2;
const CY = BOX / 2;
const R_OUT = 90;
const R_IN = 58;
const GAP_ANG = 0.045; // rad — folga entre arcos (≈2px)
const EXPLODE = 7; // px que o arco ativo desloca pra fora

type Linha = BarDatum & { cor: string };

const polar = (r: number, ang: number): [number, number] => [CX + r * Math.sin(ang), CY - r * Math.cos(ang)];

function arco(rOut: number, rIn: number, ini: number, fim: number): string {
  const [x1, y1] = polar(rOut, ini);
  const [x2, y2] = polar(rOut, fim);
  const [x3, y3] = polar(rIn, fim);
  const [x4, y4] = polar(rIn, ini);
  const grande = fim - ini > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut} ${rOut} 0 ${grande} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn} ${rIn} 0 ${grande} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

const corDe = (d: BarDatum, i: number) => d.color ?? PALETA[i] ?? COR_OUTRAS;

export const DonutBreakdown: React.FC<{
  data: BarDatum[];
  /** Substantivo do que está sendo contado ("categorias", "veículos"…). */
  unidade?: string;
  /** Substantivo do eixo de agrupamento, pro chip "líder" ("Método", "Cidade"…). */
  leaderNoun?: string;
  formatValue?: (v: number) => string;
  formatTotal?: (v: number) => string;
  emptyLabel?: string;
  /** Quantos arcos reais o anel mostra antes de agrupar o resto em "Outros". */
  maxSegmentos?: number;
  /** `true` = card completo (borda/glow próprios), para uso solto. Padrão
   * `false`: só o conteúdo, para viver dentro de um card de seção. */
  standalone?: boolean;
}> = ({
  data,
  unidade = "itens",
  leaderNoun = "Item",
  formatValue = (v) => `${v.toLocaleString("pt-BR")} ${unidade}`,
  formatTotal,
  emptyLabel = "Sem dados no período.",
  maxSegmentos = 6,
  standalone = false,
}) => {
  const fmtTotal = formatTotal ?? ((v: number) => v.toLocaleString("pt-BR"));
  const [ativo, setAtivo] = useState<string | null>(null);
  const uid = useId().replace(/:/g, "");

  const ordenado = useMemo<Linha[]>(
    () => [...data]
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((d, i) => ({ ...d, cor: corDe(d, i) })),
    [data],
  );
  const total = useMemo(() => ordenado.reduce((acc, d) => acc + d.value, 0), [ordenado]);

  const linhas = useMemo<Linha[]>(() => {
    if (ordenado.length <= maxSegmentos + 1) return ordenado;
    const visiveis = ordenado.slice(0, maxSegmentos);
    const resto = ordenado.slice(maxSegmentos);
    return [
      ...visiveis,
      { label: `Outros (${resto.length})`, value: resto.reduce((a, d) => a + d.value, 0), cor: COR_OUTRAS },
    ];
  }, [ordenado, maxSegmentos]);

  const arcos = useMemo(() => {
    if (total === 0) return [];
    const gap = linhas.length > 1 ? GAP_ANG : 0;
    let cursor = 0;
    return linhas.map((d) => {
      const fracao = d.value / total;
      const bruto = fracao * Math.PI * 2;
      const ini = cursor + gap / 2;
      const fim = Math.max(cursor + bruto - gap / 2, ini + 0.002);
      cursor += bruto;
      const meio = (ini + fim) / 2;
      return { ...d, d: arco(R_OUT, R_IN, ini, fim), dx: Math.sin(meio), dy: -Math.cos(meio), fracao };
    });
  }, [linhas, total]);

  if (ordenado.length === 0 || total === 0) {
    return <p className="py-8 text-center text-sm text-neutral-500">{emptyLabel}</p>;
  }

  const lider = ordenado[0];
  const arcLabels = new Set(arcos.map((a) => a.label));
  const escureceArco = (label: string) => ativo != null && arcLabels.has(ativo) && ativo !== label;
  const escureceLinha = (label: string) => ativo != null && ativo !== label;
  const linhaAtiva = ativo ? ordenado.find((l) => l.label === ativo) ?? null : null;
  const corTopo = linhaAtiva && linhaAtiva.cor !== COR_OUTRAS ? linhaAtiva.cor : lider.cor;

  const totalStr = fmtTotal(total);
  const totalClasse = totalStr.length > 10 ? "text-xs" : totalStr.length > 7 ? "text-[15px]" : totalStr.length > 4 ? "text-xl" : "text-2xl";

  return (
    <div
      className={
        standalone
          ? "relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3.5"
          : "relative"
      }
      style={standalone ? { boxShadow: `0 16px 40px -26px ${corTopo}66` } : undefined}
    >
      {standalone && <CardGlow accent={corTopo} secondary={ordenado[1]?.cor ?? lider.cor} />}
      {linhaAtiva && (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-4 opacity-25 blur-2xl transition-opacity duration-300"
          style={{ background: `radial-gradient(circle at 24% 48%, ${corTopo}, transparent 52%)` }}
        />
      )}

      <div className="relative">
        {/* Faixa-resumo */}
        <div className="mb-4 grid grid-cols-3 gap-2">
          {[
            { k: `Total de ${unidade}`, v: fmtTotal(total), s: `${ordenado.length} ${ordenado.length === 1 ? leaderNoun.toLowerCase() : `${leaderNoun.toLowerCase()}s`}`, c: "#3987e5" },
            { k: `${leaderNoun} líder`, v: lider.label, s: `${((lider.value / total) * 100).toFixed(1)}% do total`, c: lider.cor },
            { k: `${unidade[0].toUpperCase()}${unidade.slice(1)} no líder`, v: lider.value.toLocaleString("pt-BR"), s: `de ${total.toLocaleString("pt-BR")}`, c: lider.cor },
          ].map((c) => (
            <div key={c.k} className="group relative min-w-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/60 px-2.5 py-2 transition-colors hover:border-neutral-700">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-5 h-14 w-14 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50" style={{ background: c.c }} />
              <p className="relative flex items-center gap-1.5 truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.c }} />
                {c.k}
              </p>
              <p className="relative mt-1 truncate text-sm font-bold text-white">{c.v}</p>
              <p className="relative truncate text-[10px] text-neutral-600">{c.s}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-5 md:flex-row md:items-start md:gap-8">
          {/* Anel */}
          <div className="relative aspect-square w-full max-w-[220px] shrink-0 md:sticky md:top-1">
            <svg
              viewBox={`0 0 ${BOX} ${BOX}`}
              className="block h-full w-full overflow-visible"
              role="img"
              aria-label={`Participação por ${leaderNoun.toLowerCase()} — líder ${lider.label} com ${((lider.value / total) * 100).toFixed(1)}%`}
            >
              <defs>
                {arcos.map((a, i) => (
                  <linearGradient key={i} id={`db-${uid}-${i}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={a.cor} stopOpacity="0.72" />
                    <stop offset="100%" stopColor={a.cor} stopOpacity="1" />
                  </linearGradient>
                ))}
              </defs>
              <circle cx={CX} cy={CY} r={(R_OUT + R_IN) / 2} fill="none" stroke={SURFACE} strokeWidth={R_OUT - R_IN + 4} />
              {arcos.length === 1 && (
                <circle
                  cx={CX} cy={CY} r={(R_OUT + R_IN) / 2}
                  fill="none" stroke={`url(#db-${uid}-0)`} strokeWidth={R_OUT - R_IN}
                  className="cursor-pointer"
                  onPointerEnter={() => setAtivo(arcos[0].label)}
                  onPointerLeave={() => setAtivo(null)}
                />
              )}
              {arcos.length > 1 && arcos.map((a, i) => {
                const on = ativo === a.label;
                return (
                  <path
                    key={a.label}
                    d={a.d}
                    fill={`url(#db-${uid}-${i})`}
                    stroke={SURFACE}
                    strokeWidth={1}
                    className="cursor-pointer transition-all duration-300"
                    style={{
                      transform: on ? `translate(${a.dx * EXPLODE}px, ${a.dy * EXPLODE}px)` : undefined,
                      transformOrigin: "center",
                      opacity: escureceArco(a.label) ? 0.3 : 1,
                      filter: on ? `drop-shadow(0 0 10px ${a.cor}cc)` : undefined,
                    }}
                    onPointerEnter={() => setAtivo(a.label)}
                    onPointerLeave={() => setAtivo(null)}
                  >
                    <title>{`${a.label} — ${(a.fracao * 100).toFixed(1)}%`}</title>
                  </path>
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[22%] text-center leading-tight">
              {linhaAtiva ? (
                <>
                  <span className="w-full truncate text-[10px] font-medium text-neutral-400">{linhaAtiva.label}</span>
                  <span className="text-xl font-bold tabular-nums text-white" style={{ textShadow: `0 0 18px ${corTopo}99` }}>
                    {((linhaAtiva.value / total) * 100).toFixed(1)}%
                  </span>
                  <span className="w-full truncate text-[10px] tabular-nums text-neutral-500">{formatValue(linhaAtiva.value)}</span>
                </>
              ) : (
                <>
                  <span className="text-[9px] uppercase tracking-[0.12em] text-neutral-500">Total</span>
                  <span className={`w-full truncate font-bold tabular-nums text-white ${totalClasse}`}>{totalStr}</span>
                  <span className="text-[9px] text-neutral-500">{unidade}</span>
                </>
              )}
            </div>
          </div>

          {/* Legenda / ranking — sem barras: só o ponto na cor da fatia, o rótulo
              e o número exato. O anel carrega a proporção visual. */}
          <div className={`flex w-full max-w-[440px] flex-col gap-0.5 ${ordenado.length > 10 ? "max-h-[320px] overflow-y-auto pr-1 [scrollbar-width:thin]" : ""}`}>
            {ordenado.map((d, i) => {
              const pct = (d.value / total) * 100;
              const on = ativo === d.label;
              return (
                <div
                  key={d.label}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors"
                  style={{ backgroundColor: on ? "#ffffff0d" : "transparent", opacity: escureceLinha(d.label) ? 0.4 : 1 }}
                  onPointerEnter={() => setAtivo(d.label)}
                  onPointerLeave={() => setAtivo(null)}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-[4px] transition-all duration-200"
                    style={{
                      backgroundColor: d.cor,
                      boxShadow: on ? `0 0 12px ${d.cor}` : `0 0 0 1px ${d.cor}33`,
                      transform: on ? "scale(1.15)" : undefined,
                    }}
                  />
                  <span className={`min-w-0 flex-1 truncate text-[13px] ${i === 0 ? "font-semibold text-white" : "text-neutral-300"}`}>{d.label}</span>
                  {i === 0 && <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-neutral-400">líder</span>}
                  <span className="shrink-0 text-[15px] font-bold tabular-nums text-white" style={{ textShadow: on ? `0 0 14px ${d.cor}aa` : undefined }}>{pct.toFixed(1)}%</span>
                  <span className="w-[72px] shrink-0 text-right text-[11px] leading-tight tabular-nums text-neutral-500">{formatValue(d.value)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DonutBreakdown;
