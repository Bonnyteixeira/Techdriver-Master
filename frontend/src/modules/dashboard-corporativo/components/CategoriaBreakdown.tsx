import React, { useMemo, useState } from "react";
import { BarDatum } from "../../financeiro/components/MiniBarChart";

/**
 * "Categorias Mais Utilizadas" — o dado é a COMPOSIÇÃO do volume de corridas
 * entre as categorias de serviço, não uma série no tempo. A forma certa é uma
 * barra de composição (100%, um segmento por categoria) somada a um ranking com
 * participação (%). Barras horizontais soltas escondiam o "quanto cada uma pesa
 * no todo", que é a pergunta da seção.
 *
 * Paleta categórica validada para superfície escura (skill dataviz — ordem fixa,
 * nunca ciclada; a 7ª categoria em diante vira "Outras"). A identidade nunca é
 * só a cor: cada linha traz swatch + nome + valor + %.
 */
const PALETA = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"];
const COR_OUTRAS = "#6b7280";
const MAX_SEGMENTOS = 6;
const SURFACE = "#171717"; // neutral-900 — cor dos gaps entre segmentos

export const CategoriaBreakdown: React.FC<{
  data: BarDatum[];
  formatValue?: (v: number) => string;
  emptyLabel?: string;
}> = ({ data, formatValue = (v) => `${v.toLocaleString("pt-BR")} corridas`, emptyLabel = "Sem corridas registradas no período." }) => {
  const [ativo, setAtivo] = useState<string | null>(null);

  const { linhas, total } = useMemo(() => {
    const ordenado = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    const soma = ordenado.reduce((acc, d) => acc + d.value, 0);
    if (ordenado.length <= MAX_SEGMENTOS + 1) {
      return { linhas: ordenado.map((d, i) => ({ ...d, cor: d.color ?? PALETA[i] ?? COR_OUTRAS })), total: soma };
    }
    const visiveis = ordenado.slice(0, MAX_SEGMENTOS).map((d, i) => ({ ...d, cor: d.color ?? PALETA[i] }));
    const resto = ordenado.slice(MAX_SEGMENTOS);
    const outras = { label: `Outras (${resto.length})`, value: resto.reduce((a, d) => a + d.value, 0), cor: COR_OUTRAS };
    return { linhas: [...visiveis, outras], total: soma };
  }, [data]);

  if (linhas.length === 0 || total === 0) {
    return <p className="py-8 text-center text-sm text-neutral-500">{emptyLabel}</p>;
  }

  const lider = linhas[0];
  const escurece = (label: string) => ativo != null && ativo !== label;

  return (
    <div>
      {/* Faixa-resumo */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        {[
          { k: "Total de corridas", v: total.toLocaleString("pt-BR"), s: `${linhas.length} ${linhas.length === 1 ? "categoria" : "categorias"}` },
          { k: "Categoria líder", v: lider.label, s: `${((lider.value / total) * 100).toFixed(1)}% do volume` },
          { k: "Volume da líder", v: lider.value.toLocaleString("pt-BR"), s: "corridas no período" },
        ].map((c) => (
          <div key={c.k} className="min-w-0 rounded-lg border border-neutral-800 bg-neutral-950/60 px-2.5 py-2">
            <p className="truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">{c.k}</p>
            <p className="mt-0.5 truncate text-sm font-bold text-white">{c.v}</p>
            <p className="truncate text-[10px] text-neutral-600">{c.s}</p>
          </div>
        ))}
      </div>

      {/* Barra de composição */}
      <div className="mb-4 flex h-3 w-full gap-[2px] overflow-hidden rounded-full" style={{ backgroundColor: SURFACE }}>
        {linhas.map((d) => (
          <div
            key={d.label}
            className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${(d.value / total) * 100}%`,
              backgroundColor: d.cor,
              opacity: escurece(d.label) ? 0.28 : 1,
            }}
            onPointerEnter={() => setAtivo(d.label)}
            onPointerLeave={() => setAtivo(null)}
            title={`${d.label} — ${((d.value / total) * 100).toFixed(1)}%`}
          />
        ))}
      </div>

      {/* Ranking */}
      <div className="space-y-1">
        {linhas.map((d, i) => {
          const pct = (d.value / total) * 100;
          const on = ativo === d.label;
          return (
            <div
              key={d.label}
              className="grid grid-cols-[1.25rem_1fr_auto] items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors"
              style={{ backgroundColor: on ? "#ffffff0a" : "transparent", opacity: escurece(d.label) ? 0.45 : 1 }}
              onPointerEnter={() => setAtivo(d.label)}
              onPointerLeave={() => setAtivo(null)}
            >
              <span className={`text-right text-xs font-bold tabular-nums ${i === 0 ? "text-white" : "text-neutral-600"}`}>{i + 1}</span>
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: d.cor, boxShadow: on ? `0 0 10px ${d.cor}88` : undefined }} />
                  <span className="truncate text-xs text-neutral-300">{d.label}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-800/80">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, pct)}%`, background: `linear-gradient(90deg, ${d.cor}99, ${d.cor})` }} />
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
  );
};

export default CategoriaBreakdown;
