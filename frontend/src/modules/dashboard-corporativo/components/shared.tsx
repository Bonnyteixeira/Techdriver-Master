import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import GlobalHelp from "../../../components/help/GlobalHelp";

export const PageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
};

export const SectionCard: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  helpKey?: string;
}> = ({ title, description, actions, children, className, collapsible, defaultOpen = true, helpKey }) => {
  const [aberto, setAberto] = useState(defaultOpen);
  return (
    <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div
          className={collapsible ? "flex min-w-0 cursor-pointer items-start gap-2" : undefined}
          onClick={collapsible ? () => setAberto((v) => !v) : undefined}
        >
          {collapsible && (
            <ChevronDown size={18} className={`mt-1 shrink-0 text-neutral-500 transition-transform duration-200 ${aberto ? "" : "-rotate-90"}`} />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              {helpKey && <GlobalHelp helpKey={helpKey} />}
            </div>
            {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
      {(!collapsible || aberto) && <div className="mt-3.5">{children}</div>}
    </section>
  );
};

export const StatCardGrande: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  trend?: { value: number; positivo?: boolean } | null;
  accent?: string;
  actions?: React.ReactNode;
  helpKey?: string;
}> = ({ icon, label, value, sub, trend, accent = "#0055FF", actions, helpKey }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-2.5 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    {/* brilho difuso no canto — ganha intensidade no hover */}
    <div
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    {/* fio luminoso no topo */}
    <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

    <div className="relative flex items-start justify-between gap-2">
      <div
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105"
        style={{ backgroundColor: `${accent}1A`, color: accent, boxShadow: `0 0 12px ${accent}22` }}
      >
        {icon}
      </div>
      {trend && (
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${trend.positivo !== false ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-red-800/40 bg-red-500/10 text-red-300"}`}>
          {trend.positivo !== false ? "+" : ""}{trend.value.toFixed(1)}%
        </span>
      )}
    </div>
    <div className="relative mt-1 flex min-w-0 items-center gap-1">
      <p className="min-w-0 truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">{label}</p>
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </div>
    <p className="relative min-w-0 break-words text-base font-bold leading-tight text-white">{value}</p>
    {sub && <p className="relative mt-0.5 min-w-0 truncate text-[10px] text-neutral-500">{sub}</p>}
    {actions && <div className="relative mt-1">{actions}</div>}
  </div>
);

export const SomenteMatrizAviso: React.FC<{ recurso: string }> = ({ recurso }) => (
  <div className="rounded-xl border border-amber-800/40 bg-amber-500/10 p-6 text-center">
    <p className="text-sm font-semibold text-amber-300">{recurso} é um recurso exclusivo da Matriz.</p>
    <p className="mt-1 text-xs text-amber-200/70">Franquias visualizam apenas os indicadores da própria operação.</p>
  </div>
);

export const SeletorPeriodo: React.FC<{ opcoes: { value: string; label: string }[]; valor: string; onChange: (v: string) => void }> = ({ opcoes, valor, onChange }) => (
  <div className="flex flex-wrap gap-1.5 print:hidden">
    {opcoes.map((o) => (
      <button
        key={o.value}
        onClick={() => onChange(o.value)}
        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
          valor === o.value ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);
