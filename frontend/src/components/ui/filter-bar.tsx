import React from "react";
import { SlidersHorizontal, ChevronDown, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { CardGlow } from "./card-glow";

/**
 * Barra de filtros padrão da plataforma — estilo global reaproveitável em
 * qualquer módulo. Distribui os campos numa grade (2 / 3 / 4 colunas), com
 * cabeçalho "Filtros" e ação de limpar.
 *
 *   <FilterBar columns={4} active={temFiltro} onClear={limpar}>
 *     <FilterField label="Período" icon={<Clock size={13} />}>
 *       <select value={...} onChange={...}>...</select>
 *     </FilterField>
 *     ...
 *   </FilterBar>
 *
 * O <select> / <input> interno pode vir "pelado": o FilterField aplica o visual
 * (altura, largura total, borda, fundo, seta) via seletores de descendente, e o
 * foco com anel azul vem da regra global em index.css.
 *
 * `accent` (opcional) liga a camada decorativa: fio luminoso no topo, brilho
 * difuso no canto e ícone em chip colorido — mesmo vocabulário visual dos
 * StatCards. Sem `accent` o visual é o neutro de sempre.
 */

const COLS: Record<2 | 3 | 4 | 5, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-5",
};

export const FilterBar: React.FC<{
  children: React.ReactNode;
  columns?: 2 | 3 | 4 | 5;
  active?: boolean;
  /** Conteúdo extra à direita do título (ex.: alternância Lista/Cards). */
  extra?: React.ReactNode;
  onClear?: () => void;
  title?: string;
  className?: string;
  /** Cor de destaque — liga o efeito visual (fio + brilho + chip do ícone). */
  accent?: string;
}> = ({ children, columns = 4, active, onClear, title = "Filtros", className, accent, extra }) => (
  <div
    className={cn(
      "relative overflow-hidden rounded-2xl border p-4 shadow-lg sm:p-5 print:hidden",
      accent ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900",
      className,
    )}
    style={accent ? { boxShadow: `0 14px 34px -22px ${accent}55` } : undefined}
  >
    {accent && <CardGlow accent={accent} secondary={accent} />}

    <div className="relative mb-3.5 flex items-center justify-between">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-400">
        {accent ? (
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${accent}1A`, color: accent, boxShadow: `0 0 12px ${accent}33` }}
          >
            <SlidersHorizontal size={14} />
          </span>
        ) : (
          <SlidersHorizontal size={14} className="text-neutral-500" />
        )}
        {title}
      </p>
      <div className="flex items-center gap-2">
      {onClear && active && (
        <button
          onClick={onClear}
          className={cn(
            "inline-flex items-center gap-1 text-xs font-semibold transition-colors",
            accent
              ? "rounded-full border border-neutral-700 bg-neutral-900/70 px-2.5 py-1 text-neutral-300 hover:border-neutral-600 hover:text-white"
              : "text-blue-400 hover:text-blue-300",
          )}
        >
          {accent && <X size={12} />} Limpar filtros
        </button>
      )}
      {extra}
      </div>
    </div>
    <div className={cn("relative grid gap-4", COLS[columns])}>{children}</div>
  </div>
);

const CONTROL_CLS = cn(
  "[&_select]:h-10 [&_select]:w-full [&_select]:appearance-none [&_select]:rounded-lg [&_select]:border [&_select]:border-neutral-700 [&_select]:bg-neutral-950 [&_select]:pl-3 [&_select]:pr-9 [&_select]:text-sm [&_select]:text-white [&_select]:shadow-sm [&_select]:transition-colors hover:[&_select]:border-neutral-600",
  "[&_input]:h-10 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-neutral-700 [&_input]:bg-neutral-950 [&_input]:px-3 [&_input]:text-sm [&_input]:text-white [&_input]:shadow-sm [&_input]:transition-colors [&_input]:placeholder:text-neutral-500 hover:[&_input]:border-neutral-600",
);

export const FilterField: React.FC<{
  label: string;
  icon?: React.ReactNode;
  /** Renderiza a seta (chevron) — ligado para <select>, desligar para <input>. */
  chevron?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ label, icon, chevron = true, children, className }) => (
  <div className={cn("space-y-1.5", className)}>
    {/* Rótulo sempre em 1 linha: um rótulo longo que quebrava empurrava só aquele
        campo para baixo e desalinhava os inputs da linha. Texto completo no title. */}
    <label title={label} className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
      {icon} <span className="truncate">{label}</span>
    </label>
    <div className={cn("relative", CONTROL_CLS)}>
      {children}
      {chevron && (
        <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
      )}
    </div>
  </div>
);
