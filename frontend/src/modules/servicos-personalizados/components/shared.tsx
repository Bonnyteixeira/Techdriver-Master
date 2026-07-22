import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ArrowLeft, PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift, Building2,
  type LucideIcon,
} from "lucide-react";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { ServicoStatus } from "../../../services/servicos-personalizados-mock.service";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/servicos-personalizados", end: true },
  { label: "Serviços", to: "/servicos-personalizados/servicos" },
  { label: "Categorias", to: "/servicos-personalizados/categorias" },
  { label: "Templates", to: "/servicos-personalizados/templates" },
  { label: "Precificação", to: "/servicos-personalizados/precificacao" },
  { label: "Compatibilidades", to: "/servicos-personalizados/compatibilidades" },
  { label: "Elegibilidade", to: "/servicos-personalizados/elegibilidade" },
  { label: "Distribuição Financeira", to: "/servicos-personalizados/distribuicao-financeira" },
  { label: "Regras Operacionais", to: "/servicos-personalizados/regras-operacionais" },
  { label: "Disponibilidade Geográfica", to: "/servicos-personalizados/disponibilidade-geografica" },
  { label: "Relatórios", to: "/servicos-personalizados/relatorios" },
  { label: "Auditoria", to: "/servicos-personalizados/auditoria" },
];

export const ServicosTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 print:hidden">
    {TABS.map((tab) => (
      <NavLink
        key={tab.to}
        to={tab.to}
        end={tab.end}
        className={({ isActive }) =>
          `shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isActive
              ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_10px_#3C82FFAA]"
              : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
          }`
        }
      >
        {tab.label}
      </NavLink>
    ))}
  </div>
);

/* ─── Cabeçalho padrão das subpáginas ───────────────────────────────────── */

export const ServicosPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Gift size={22} className="text-[#0055FF]" /> {title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, description, actions, children, className }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    {(title || actions) && (
      <div className="flex items-start justify-between gap-3">
        <div>
          {title && <h2 className="text-lg font-semibold text-white">{title}</h2>}
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
    )}
    <div className={title || actions ? "mt-3.5" : ""}>{children}</div>
  </section>
);

/* ─── Tile de estatística ───────────────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "text-[#0055FF]" }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-lg font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Toggle switch ─────────────────────────────────────────────────────── */

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; description?: string; disabled?: boolean }> = ({ checked, onChange, label, description, disabled }) => (
  <label className={`flex items-start justify-between gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
    {(label || description) && (
      <span className="space-y-0.5">
        {label && <span className="block text-sm font-medium text-neutral-200">{label}</span>}
        {description && <span className="block text-xs text-neutral-500">{description}</span>}
      </span>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[#0055FF]" : "bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? "translate-x-5" : ""}`} />
    </button>
  </label>
);

/* ─── Badge de status ───────────────────────────────────────────────────── */

const STATUS_CFG: Record<ServicoStatus, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  ARQUIVADO: { label: "Arquivado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};
export const StatusBadge: React.FC<{ status: ServicoStatus }> = ({ status }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[status].cls}`}>{STATUS_CFG[status].label}</span>
);

/* ─── Ícones de serviço ─────────────────────────────────────────────────── */

const ICON_MAP: Record<string, LucideIcon> = {
  PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift,
};
export const ServicoIcon: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size = 18, className }) => {
  const Icon = ICON_MAP[name] ?? Gift;
  return <Icon size={size} className={className} />;
};

/* ─── Guarda de franquia ────────────────────────────────────────────────── */
// A Matriz apenas supervisiona; a criação/edição exige uma franquia selecionada.
// Reutilizado pelas telas de configuração para orientar o operador da Matriz.

export const FranquiaGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const rede = useRedeVisao();
  if (rede.isMaster && !rede.tenantId) {
    return (
      <div className="rounded-xl border border-amber-800/40 bg-amber-500/5 p-6 text-center">
        <Building2 className="mx-auto mb-2 text-amber-400" size={28} />
        <p className="text-sm font-semibold text-amber-200">Modo Matriz — visão consolidada</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-amber-200/70">
          A Matriz supervisiona e audita a rede. Para <strong>criar ou editar</strong> serviços, selecione uma franquia
          específica em <em>“Visualização da Rede”</em> acima.
        </p>
      </div>
    );
  }
  return <>{children}</>;
};

/* ─── Exportação CSV ────────────────────────────────────────────────────── */

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
