import React from "react";
import { cn } from "../../lib/utils";
import { CardGlow } from "./card-glow";

/**
 * Cards padrão do painel com o "efeito em cores" (CardGlow) — a mesma linguagem
 * visual do Dashboard, reaproveitável em qualquer módulo.
 *
 *  • PanelCard — card de seção: título + descrição + ações + conteúdo.
 *  • TableCard — wrapper de contêiner de tabela/lista (borda em cor de destaque
 *    + fio luminoso no topo).
 *  • StatTile — tile compacto de estatística com brilho difuso e fio no topo.
 */

const ACCENT_PADRAO = "#3C82FF";

export const PanelCard: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Hex, `true` (azul padrão) ou `false` (card neutro, sem efeito). */
  accent?: string | boolean;
}> = ({ title, description, actions, children, className, accent = true }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT_PADRAO : null;
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-xl border p-4",
        cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900",
        className,
      )}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      {(title || actions || description) && (
        <div className="relative mb-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-lg font-semibold text-white">{title}</h2>}
            {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="relative">{children}</div>
    </section>
  );
};

export const TableCard: React.FC<{ children: React.ReactNode; className?: string; accent?: string }> = ({ children, className, accent = ACCENT_PADRAO }) => (
  <div
    className={cn("relative overflow-hidden rounded-xl border bg-neutral-950", className)}
    style={{ borderColor: `${accent}33`, boxShadow: `0 16px 40px -28px ${accent}55` }}
  >
    <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    {children}
  </div>
);

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string }> = ({ icon, label, value, sub, accent = "#0055FF" }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    <span
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

    <div className="relative flex items-center gap-2 text-neutral-500">
      <span
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
        style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="relative mt-1 break-words text-2xl font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 truncate text-[11px] text-neutral-500">{sub}</p>}
  </div>
);
