import React from "react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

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
 */

const COLS: Record<2 | 3 | 4, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

export const FilterBar: React.FC<{
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
  active?: boolean;
  onClear?: () => void;
  title?: string;
  className?: string;
}> = ({ children, columns = 4, active, onClear, title = "Filtros", className }) => (
  <div className={cn("rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-lg sm:p-5 print:hidden", className)}>
    <div className="mb-3.5 flex items-center justify-between">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
        <SlidersHorizontal size={14} /> {title}
      </p>
      {onClear && active && (
        <button onClick={onClear} className="text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300">
          Limpar filtros
        </button>
      )}
    </div>
    <div className={cn("grid gap-4", COLS[columns])}>{children}</div>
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
    <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
      {icon} {label}
    </label>
    <div className={cn("relative", CONTROL_CLS)}>
      {children}
      {chevron && (
        <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
      )}
    </div>
  </div>
);
