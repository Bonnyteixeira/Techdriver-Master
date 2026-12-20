import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Paginação de listas paginadas NO SERVIDOR (page/limit/total vindos da API).
 * "26–50 de 1.340" + seletor de itens por página + anterior/próxima + números
 * com reticências. Mesmo visual da Paginacao de RH/Central de Atendimento,
 * que paginam no cliente.
 */
export const PaginacaoServidor: React.FC<{
  pagina: number;
  total: number;
  porPagina: number;
  onPagina: (p: number) => void;
  onPorPagina?: (n: number) => void;
  opcoesPorPagina?: number[];
  rotulo?: string;
  carregando?: boolean;
}> = ({ pagina, total, porPagina, onPagina, onPorPagina, opcoesPorPagina = [25, 50, 100], rotulo = "itens", carregando }) => {
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const ini = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const fim = Math.min(total, pagina * porPagina);
  const fmt = (n: number) => n.toLocaleString("pt-BR");

  const numeros: (number | "…")[] = [];
  for (let p = 1; p <= totalPaginas; p++) {
    if (p === 1 || p === totalPaginas || Math.abs(p - pagina) <= 1) numeros.push(p);
    else if (numeros[numeros.length - 1] !== "…") numeros.push("…");
  }

  const btn = "flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold tabular-nums transition disabled:pointer-events-none disabled:opacity-40";
  const inativo = "border-neutral-700/80 bg-neutral-900/80 text-neutral-300 hover:border-[#3C82FF]/70 hover:bg-[#3C82FF]/10 hover:text-white";
  const ativo = "border-[#3C82FF] bg-[#3C82FF]/15 text-white";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800/80 px-4 py-3">
      <div className="flex items-center gap-3 text-xs text-neutral-500">
        <p>
          <span className="font-semibold tabular-nums text-neutral-300">{fmt(ini)}–{fmt(fim)}</span> de{" "}
          <span className="font-semibold tabular-nums text-neutral-300">{fmt(total)}</span> {rotulo}
        </p>
        {onPorPagina && (
          <label className="flex items-center gap-1.5">
            <span className="hidden sm:inline">por página</span>
            <select
              value={porPagina}
              onChange={(e) => onPorPagina(Number(e.target.value))}
              className="h-8 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-xs text-white"
            >
              {opcoesPorPagina.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      {totalPaginas > 1 && (
        <div className="flex items-center gap-1.5" aria-busy={carregando}>
          <button type="button" aria-label="Página anterior" disabled={pagina <= 1 || carregando} onClick={() => onPagina(pagina - 1)} className={`${btn} ${inativo}`}>
            <ChevronLeft size={14} />
          </button>
          {numeros.map((n, i) => n === "…" ? (
            <span key={`e${i}`} className="px-1 text-xs text-neutral-600">…</span>
          ) : (
            <button
              key={n}
              type="button"
              aria-current={n === pagina ? "page" : undefined}
              disabled={carregando}
              onClick={() => onPagina(n)}
              className={`${btn} ${n === pagina ? ativo : inativo}`}
            >
              {n}
            </button>
          ))}
          <button type="button" aria-label="Próxima página" disabled={pagina >= totalPaginas || carregando} onClick={() => onPagina(pagina + 1)} className={`${btn} ${inativo}`}>
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
