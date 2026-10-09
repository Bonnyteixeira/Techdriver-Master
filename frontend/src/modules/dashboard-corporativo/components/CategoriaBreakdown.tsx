import React, { useId, useMemo, useState } from "react";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { CardGlow } from "../../../components/ui/card-glow";

/**
 * Composição de um volume entre categorias — parte-do-todo. Um anel (donut) para
 * a leitura de relance somado a um ranking com participação (%) para o número
 * exato e a ordem.
 *
 * O anel sempre agrupa as menores em "Outras" (`maxSegmentos`, padrão 6) — um
 * anel com 15 fatias finas é ilegível. O ranking, com `listaCompleta`, mostra
 * TODAS as categorias numa lista rolável: assim o card acomoda quantas
 * categorias existirem hoje e as que forem criadas no futuro sem esconder
 * nenhuma.
 *
 * Paleta categórica validada para superfície escura (skill dataviz). Ordem fixa,
 * nunca ciclada; da 7ª em diante a cor é o cinza neutro — nessa cauda a
 * identidade é carregada pelo nome + barra + valor, não pela cor.
 */
const PALETA = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"];
const COR_OUTRAS = "#6b7280";
const SURFACE = "#171717"; // neutral-900 — cor do card e dos gaps entre arcos

// Geometria do anel
const BOX = 200;
const CX = BOX / 2;
const CY = BOX / 2;
const R_OUT = 90;
const R_IN = 58;
const GAP_ANG = 0.045; // rad — folga entre arcos (gap de 2px do dataviz, em ângulo)
const EXPLODE = 7; // px que o arco ativo desloca para fora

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

export const CategoriaBreakdown: React.FC<{
  data: BarDatum[];
  formatValue?: (v: number) => string;
  emptyLabel?: string;
  /** Substantivo do que está sendo contado ("corridas", "veículos"…). */
  unidade?: string;
  /** Quantos segmentos reais o anel mostra antes de agrupar em "Outras". */
  maxSegmentos?: number;
  /** Ranking lista TODAS as categorias (rolável) em vez de espelhar o anel. */
  listaCompleta?: boolean;
  /** Formata o total (centro do anel + faixa-resumo). Padrão: número + unidade. */
  formatTotal?: (v: number) => string;
  /** Como chamar cada grupo na faixa-resumo ("categoria", "departamento"…). */
  grupo?: { singular: string; plural: string; feminino?: boolean };
  /** Complemento do total ("no período"; snapshot atual usa "no total"). */
  sufixoTotal?: string;
}> = ({
  data,
  formatValue = (v) => `${v.toLocaleString("pt-BR")} corridas`,
  emptyLabel = "Sem corridas registradas no período.",
  unidade = "corridas",
  maxSegmentos = 6,
  listaCompleta = false,
  formatTotal,
  grupo = { singular: "categoria", plural: "categorias" },
  sufixoTotal = "no período",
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

  // Segmentos do anel: top N + "Outras" quando passa do limite.
  const linhas = useMemo<Linha[]>(() => {
    if (ordenado.length <= maxSegmentos + 1) return ordenado;
    const visiveis = ordenado.slice(0, maxSegmentos);
    const resto = ordenado.slice(maxSegmentos);
    return [
      ...visiveis,
      { label: `Outras (${resto.length})`, value: resto.reduce((a, d) => a + d.value, 0), cor: COR_OUTRAS },
    ];
  }, [ordenado, maxSegmentos]);

  // Lista do ranking: completa (rolável) ou espelhando o anel.
  const linhasRanking = listaCompleta ? ordenado : linhas;
  const rankRolavel = linhasRanking.length > 9;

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
  // Só escurece arcos quando o item sob o cursor É um arco (categoria da cauda
  // não some o anel inteiro).
  const escureceArco = (label: string) => ativo != null && arcLabels.has(ativo) && ativo !== label;
  const escureceLinha = (label: string) => ativo != null && ativo !== label;
  const linhaAtiva = ativo ? linhasRanking.find((l) => l.label === ativo) ?? null : null;
  const corTopo = linhaAtiva && linhaAtiva.cor !== COR_OUTRAS ? linhaAtiva.cor : lider.cor;

  // Fonte do total no centro do anel adaptada ao comprimento do texto formatado
  // (um "R$ 227.700,00" não pode ter o mesmo corpo que um "18.432").
  const totalStr = fmtTotal(total);
  const totalClasse = totalStr.length > 10 ? "text-xs" : totalStr.length > 7 ? "text-[15px]" : totalStr.length > 4 ? "text-xl" : "text-2xl";

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3.5"
      style={{ boxShadow: `0 16px 40px -26px ${corTopo}66` }}
    >
      <CardGlow accent={corTopo} secondary={ordenado[1]?.cor ?? lider.cor} />
      {linhaAtiva && (
        <span
          className="pointer-events-none absolute inset-0 opacity-30 blur-2xl transition-opacity duration-300"
          style={{ background: `radial-gradient(circle at 20% 45%, ${corTopo}, transparent 55%)` }}
        />
      )}

      <div className="relative">
        {/* Faixa-resumo */}
        <div className="mb-4 grid grid-cols-3 gap-2">
          {[
            { k: `Total de ${unidade}`, v: fmtTotal(total), s: `${ordenado.length} ${ordenado.length === 1 ? grupo.singular : grupo.plural}`, c: "#3987e5" },
            { k: `${grupo.singular.charAt(0).toUpperCase()}${grupo.singular.slice(1)} líder`, v: lider.label, s: `${((lider.value / total) * 100).toFixed(1)}% do total`, c: lider.cor },
            { k: `Volume ${grupo.feminino === false ? "do" : "da"} líder`, v: lider.value.toLocaleString("pt-BR"), s: `${unidade} ${sufixoTotal}`, c: lider.cor },
          ].map((c) => (
            <div key={c.k} className="group relative min-w-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/60 px-2.5 py-2 transition-colors hover:border-neutral-700">
              <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: c.c }} />
              <span className="pointer-events-none absolute -right-4 -top-5 h-12 w-12 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-45" style={{ background: c.c }} />
              <p className="relative truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">{c.k}</p>
              <p className="relative mt-0.5 truncate text-sm font-bold text-white">{c.v}</p>
              <p className="relative truncate text-[10px] text-neutral-600">{c.s}</p>
            </div>
          ))}
        </div>

        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,220px)_1fr]">
          {/* Anel (donut) */}
          <div className="relative mx-auto aspect-square w-full max-w-[220px] md:sticky md:top-1">
            <svg viewBox={`0 0 ${BOX} ${BOX}`} className="block h-full w-full overflow-visible" role="img" aria-label={`Participação por categoria — líder ${lider.label} com ${((lider.value / total) * 100).toFixed(1)}%`}>
              <defs>
                {arcos.map((a, i) => (
                  <linearGradient key={i} id={`cg-${uid}-${i}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={a.cor} stopOpacity="0.72" />
                    <stop offset="100%" stopColor={a.cor} stopOpacity="1" />
                  </linearGradient>
                ))}
              </defs>
              <circle cx={CX} cy={CY} r={(R_OUT + R_IN) / 2} fill="none" stroke={SURFACE} strokeWidth={R_OUT - R_IN + 4} />
              {arcos.length === 1 && (
                <circle
                  cx={CX} cy={CY} r={(R_OUT + R_IN) / 2}
                  fill="none" stroke={`url(#cg-${uid}-0)`} strokeWidth={R_OUT - R_IN}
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
                    fill={`url(#cg-${uid}-${i})`}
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

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[24%] text-center leading-tight">
              {linhaAtiva ? (
                <>
                  <span className="w-full truncate text-[10px] font-medium text-neutral-400">{linhaAtiva.label}</span>
                  <span className="text-xl font-bold tabular-nums text-white" style={{ textShadow: `0 0 18px ${corTopo}99` }}>
                    {((linhaAtiva.value / total) * 100).toFixed(1)}%
                  </span>
                  <span className="w-full truncate text-[10px] tabular-nums text-neutral-500">{formatTotal ? formatTotal(linhaAtiva.value) : `${linhaAtiva.value.toLocaleString("pt-BR")} ${unidade}`}</span>
                </>
              ) : (
                <>
                  <span className="text-[9px] uppercase tracking-[0.12em] text-neutral-500">Total</span>
                  <span className={`w-full truncate font-bold tabular-nums text-white ${totalClasse}`}>{totalStr}</span>
                  <span className="text-[9px] text-neutral-500">{unidade} {sufixoTotal}</span>
                </>
              )}
            </div>
          </div>

          {/* Ranking */}
          <div className={`space-y-1 ${rankRolavel ? "max-h-[320px] overflow-y-auto pr-1 [scrollbar-width:thin]" : ""}`}>
            {linhasRanking.map((d, i) => {
              const pct = (d.value / total) * 100;
              const on = ativo === d.label;
              return (
                <div
                  key={d.label}
                  className="grid cursor-pointer grid-cols-[1.25rem_1fr_auto] items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors"
                  style={{ backgroundColor: on ? "#ffffff0a" : "transparent", opacity: escureceLinha(d.label) ? 0.45 : 1 }}
                  onPointerEnter={() => setAtivo(d.label)}
                  onPointerLeave={() => setAtivo(null)}
                >
                  <span className={`text-right text-xs font-bold tabular-nums ${i === 0 ? "text-white" : "text-neutral-600"}`}>{i + 1}</span>
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] transition-shadow" style={{ backgroundColor: d.cor, boxShadow: on ? `0 0 10px ${d.cor}` : `0 0 0 ${d.cor}` }} />
                      <span className="truncate text-xs text-neutral-300">{d.label}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-800/80">
                      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, pct)}%`, background: `linear-gradient(90deg, ${d.cor}99, ${d.cor})`, boxShadow: on ? `0 0 12px ${d.cor}88` : undefined }} />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold tabular-nums text-white">{pct.toFixed(1)}%</p>
                    <p className="text-[10px] tabular-nums text-neutral-500">{formatValue(d.value)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CategoriaBreakdown;
