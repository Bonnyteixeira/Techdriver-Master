import React, { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../lib/utils";

export type { BarDatum };

/**
 * Gráfico de colunas do módulo Segurança & Risco — mesmo contrato de dados do
 * MiniBarChart global (BarDatum[]), com painel de vidro, eixo Y com escala,
 * grade recessiva, colunas em gradiente com brilho/cap luminoso, tooltip no
 * hover e animação de entrada (mesmo vocabulário visual do AnalyticsBarChart
 * / MarketplaceBarChart / CorporativoBarChart). Fica local ao módulo pra não
 * alterar a aparência dos outros ~30 módulos que usam o MiniBarChart original.
 *
 * Única diferença deliberada: a coluna de maior valor não ganha uma coroa —
 * "vencer" não faz sentido para ocorrências/fraudes/incidentes — ganha um
 * ícone de alerta pulsante na própria cor da coluna, sinalizando "maior
 * concentração de risco" em vez de "melhor resultado".
 */
const SegurancaBarChart: React.FC<{
  data: BarDatum[];
  altura?: number;
  emptyLabel?: string;
  formatValue?: (v: number) => string;
}> = ({ data, altura = 220, emptyLabel = "Sem dados para o período selecionado.", formatValue = fmtBRL }) => {
  // Animação de entrada refeita a cada `data` novo: `montado` é derivado de qual
  // `data` já passou pelo double-rAF (sem setState síncrono no effect).
  const [dataAnimada, setDataAnimada] = useState<BarDatum[] | null>(null);
  const montado = dataAnimada === data;
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setDataAnimada(data)));
    return () => cancelAnimationFrame(id);
  }, [data]);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-neutral-800 bg-neutral-950/40" style={{ height: altura }}>
        <p className="px-3 text-center text-xs text-neutral-500">{emptyLabel}</p>
      </div>
    );
  }

  const max = Math.max(1, ...data.map((d) => d.value));
  const liderIdx = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const corBase = data[liderIdx].color ?? "#FB7185";

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: "2.75rem 1fr" }}>
      {/* Eixo Y */}
      <div className="flex flex-col justify-between pr-1 text-right text-[10px] tabular-nums text-neutral-600" style={{ height: altura }}>
        <span>{formatValue(max)}</span>
        <span>{formatValue(max / 2)}</span>
        <span>0</span>
      </div>

      <div className="min-w-0">
        <div
          className="relative overflow-hidden rounded-xl border border-neutral-800/70 bg-gradient-to-b from-neutral-900/50 to-neutral-950/80 px-2 pt-3"
          style={{ height: altura }}
        >
          {/* Halo ambiente ao fundo — dá profundidade ao painel de vidro */}
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 opacity-25 blur-2xl"
            style={{ background: `radial-gradient(ellipse 70% 100% at 50% 100%, ${corBase}, transparent 70%)` }}
          />
          {/* Grade recessiva */}
          <div className="pointer-events-none absolute inset-x-2 inset-y-3 flex flex-col justify-between">
            <span className="border-t border-dashed border-neutral-700/50" />
            <span className="border-t border-dashed border-neutral-700/35" />
            <span className="border-t border-neutral-700/70" />
          </div>

          {/* Colunas */}
          <div className="relative flex h-full items-end gap-2 sm:gap-2.5">
            {data.map((d, i) => {
              const pct = Math.max(2, (d.value / max) * 100);
              const cor = d.color ?? "#FB7185";
              const ativo = hover === d.label;
              return (
                <div
                  key={d.label}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  onPointerEnter={() => setHover(d.label)}
                  onPointerLeave={() => setHover(null)}
                >
                  {/* Tooltip flutuante no hover */}
                  {ativo && (
                    <div
                      className="pointer-events-none absolute bottom-full z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-neutral-700 bg-neutral-950/95 px-2.5 py-1.5 shadow-xl backdrop-blur-sm"
                      style={{ left: "50%" }}
                    >
                      <p className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">{d.label}</p>
                      <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cor }} />
                        {formatValue(d.value)}
                      </p>
                    </div>
                  )}
                  {i === liderIdx && (
                    <TriangleAlert
                      size={13}
                      className="mb-0.5 shrink-0 animate-pulse"
                      style={{ color: cor, filter: `drop-shadow(0 0 6px ${cor}aa)` }}
                    />
                  )}
                  <span className="mb-1 shrink-0 text-[11px] font-bold tabular-nums text-white transition-transform duration-200 group-hover:scale-110">
                    {formatValue(d.value)}
                  </span>
                  <div
                    className="relative w-full max-w-[46px] overflow-hidden rounded-t-lg transition-[height,transform] duration-700 ease-out group-hover:scale-x-110"
                    style={{
                      height: montado ? `${pct}%` : "0%",
                      background: `linear-gradient(180deg, ${cor} 0%, ${cor}dd 45%, ${cor}66 100%)`,
                      boxShadow: ativo
                        ? `0 0 20px ${cor}bb, 0 10px 16px -8px ${cor}88, inset 0 1px 0 0 #ffffff66`
                        : `0 6px 12px -8px ${cor}66, inset 0 1px 0 0 #ffffff40`,
                    }}
                  >
                    {/* Cap luminoso no topo da coluna */}
                    <span className="absolute inset-x-0 top-0 h-2.5" style={{ background: "linear-gradient(180deg, #ffffffb3, transparent)" }} />
                    <span className="absolute inset-x-0 top-0 h-px" style={{ background: "#ffffff", boxShadow: `0 0 8px 1px ${cor}` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rótulos */}
        <div className="mt-2 flex gap-2 sm:gap-2.5">
          {data.map((d) => (
            <div key={d.label} className="min-w-0 flex-1 text-center">
              <p className={`truncate text-[10px] transition-colors ${hover === d.label ? "font-semibold text-neutral-200" : "text-neutral-500"}`} title={d.label}>
                {d.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SegurancaBarChart;
