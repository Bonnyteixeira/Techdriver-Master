import React from "react";
import { fmtBRL } from "../../../lib/utils";

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

/** Gráfico de barras horizontais simples (CSS puro — sem biblioteca de gráficos no projeto). */
const MiniBarChart: React.FC<{ data: BarDatum[]; emptyLabel?: string; formatValue?: (v: number) => string }> = ({ data, emptyLabel = "Sem dados para o período selecionado.", formatValue = fmtBRL }) => {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) return <p className="py-8 text-center text-sm text-neutral-500">{emptyLabel}</p>;
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate text-neutral-300">{d.label}</span>
            <span className="font-semibold text-white">{formatValue(d.value)}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(2, (d.value / max) * 100)}%`, backgroundColor: d.color ?? "#0055FF" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export default MiniBarChart;
