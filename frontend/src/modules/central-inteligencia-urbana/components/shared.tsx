import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Radar } from "lucide-react";
import { CardGlow } from "../../../components/ui/card-glow";

const ACCENT = "#3C82FF";

/* ─── Navegação entre as 8 abas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard Urbano", to: "/central-inteligencia-urbana", end: true },
  { label: "Zonas Urbanas", to: "/central-inteligencia-urbana/zonas-urbanas" },
  { label: "Pontos Estratégicos", to: "/central-inteligencia-urbana/pontos-estrategicos" },
  { label: "Eventos Urbanos", to: "/central-inteligencia-urbana/eventos-urbanos" },
  { label: "Mobilidade e Trânsito", to: "/central-inteligencia-urbana/mobilidade-transito" },
  { label: "Áreas Operacionais", to: "/central-inteligencia-urbana/areas-operacionais" },
  { label: "Mapa de Calor Urbano", to: "/central-inteligencia-urbana/mapa-calor" },
  { label: "Insights Urbanos", to: "/central-inteligencia-urbana/insights-urbanos" },
];

export const CiuTopNav: React.FC = () => (
  <div className="relative flex flex-nowrap gap-2 overflow-x-auto rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-1.5">
    <CardGlow accent={ACCENT} />
    {TABS.map((tab) => (
      <NavLink
        key={tab.to}
        to={tab.to}
        end={tab.end}
        className={({ isActive }) =>
          `relative shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isActive
              ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_14px_#3C82FFAA]"
              : "border-transparent bg-neutral-800/60 text-neutral-300 hover:bg-[#0055FF]/90 hover:text-white hover:border-[#0047DD]"
          }`
        }
      >
        {tab.label}
      </NavLink>
    ))}
  </div>
);

/* ─── Cabeçalho padrão das subpáginas ───────────────────────────────────── */

export const CiuPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, back, actions, icon }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl items-start gap-3">
        <span
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
        >
          {icon ?? <Radar size={20} />}
        </span>
        <div className="space-y-1">
          {back && (
            <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
              <ArrowLeft size={14} /> Voltar
            </button>
          )}
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Liga o efeito em cores (CardGlow). Hex ou `true` = azul do módulo. */
  accent?: string | boolean;
}> = ({ title, description, actions, children, className, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"} ${className ?? ""}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="relative mt-3.5">{children}</div>
    </section>
  );
};

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

/** `accent` é um hex — mesmo vocabulário visual do StatCardGrande do Dashboard. */
export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "#0055FF" }) => (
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
      <span className="text-xs uppercase tracking-[0.15em]">{label}</span>
    </div>
    <p className="relative mt-1.5 text-2xl font-bold text-white">{value}</p>
  </div>
);

export const EmptyState: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-xl border border-dashed border-neutral-800 bg-neutral-950 p-8 text-center text-sm text-neutral-500">
    {children}
  </div>
);
