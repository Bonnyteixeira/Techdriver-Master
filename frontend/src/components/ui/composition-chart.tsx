import React, { useMemo, useState } from "react";
import type { BarDatum } from "../../modules/financeiro/components/MiniBarChart";

/**
 * Gráfico de composição (parte-do-todo) — barra 100% empilhada + tiles com
 * contagem e %. Barra e tile se destacam juntos no hover. Padrão do sistema
 * para "distribuição por situação" (status de frota, status de corrida, etc.).
 *
 * Cada item traz `color` (cor de status). A identidade nunca é só a cor: rótulo
 * + ponto + valor em cada tile.
 */
const SURFACE = "#171717";

export const CompositionChart: React.FC<{
  data: BarDatum[];
  /** Substantivo do que está sendo contado. */
  unidade?: string;
  /** Texto do rodapé de cada tile — recebe o % já formatado. */
  legendaTile?: (pct: string) => string;
  emptyLabel?: string;
}> = ({ data, unidade = "itens", legendaTile = (p) => `${p} do total`, emptyLabel = "Sem dados no período." }) => {
  const [ativo, setAtivo] = useState<string | null>(null);
  const total = useMemo(() => data.reduce((acc, d) => acc + d.value, 0), [data]);

  if (total === 0) return <p className="py-10 text-center text-sm text-neutral-500">{emptyLabel}</p>;

  const escurece = (label: string) => ativo != null && ativo !== label;
  const naoZero = data.filter((d) => d.value > 0);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-500">
        <span>{total.toLocaleString("pt-BR")} {unidade}</span>
        <span>{naoZero.length} de {data.length} situações</span>
      </div>
      <div className="mb-4 flex h-3 w-full gap-[2px] overflow-hidden rounded-full" style={{ backgroundColor: SURFACE }}>
        {naoZero.map((d) => (
          <div
            key={d.label}
            className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(d.value / total) * 100}%`, backgroundColor: d.color, opacity: escurece(d.label) ? 0.3 : 1 }}
            onPointerEnter={() => setAtivo(d.label)}
            onPointerLeave={() => setAtivo(null)}
            title={`${d.label} — ${((d.value / total) * 100).toFixed(1)}%`}
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {data.map((d) => {
          const pct = total > 0 ? (d.value / total) * 100 : 0;
          const on = ativo === d.label;
          return (
            <div
              key={d.label}
              className="relative min-w-0 overflow-hidden rounded-lg border bg-neutral-950/60 p-3 transition-all"
              style={{
                borderColor: on ? `${d.color}66` : "#26262680",
                boxShadow: on ? `0 0 16px ${d.color}33` : undefined,
                opacity: escurece(d.label) ? 0.5 : 1,
              }}
              onPointerEnter={() => setAtivo(d.label)}
              onPointerLeave={() => setAtivo(null)}
            >
              <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: d.color }} />
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: d.color, boxShadow: on ? `0 0 10px ${d.color}` : undefined }} />
                <span className="truncate text-[11px] font-medium text-neutral-400">{d.label}</span>
              </div>
              <p className="mt-1 text-xl font-bold leading-none tabular-nums text-white">{d.value.toLocaleString("pt-BR")}</p>
              <p className="mt-1 text-[10px] tabular-nums text-neutral-500">{legendaTile(`${pct.toFixed(1)}%`)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CompositionChart;
