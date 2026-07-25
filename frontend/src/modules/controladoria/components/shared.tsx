import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { StatusDespesa } from "../../../services/controladoria-mock.service";
import GlobalHelp from "../../../components/help/GlobalHelp";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/controladoria", end: true },
  { label: "Receitas", to: "/controladoria/receitas" },
  { label: "Despesas", to: "/controladoria/despesas" },
  { label: "Centros de Custos", to: "/controladoria/centros-custo" },
  { label: "DRE Gerencial", to: "/controladoria/dre" },
  { label: "Fluxo de Caixa", to: "/controladoria/fluxo-caixa" },
  { label: "Indicadores", to: "/controladoria/indicadores" },
  { label: "Relatórios", to: "/controladoria/relatorios" },
  { label: "Configurações", to: "/controladoria/configuracoes" },
];

export const ControladoriaTopNav: React.FC = () => (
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

export const ControladoriaPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="flex items-center gap-1.5 text-2xl font-bold text-white">
          {title}
          {helpKey && <GlobalHelp helpKey={helpKey} />}
        </h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; helpKey?: string }> = ({ title, description, actions, children, className, helpKey }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold text-white">
          {title}
          {helpKey && <GlobalHelp helpKey={helpKey} />}
        </h2>
        {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
      </div>
      {actions}
    </div>
    <div className="mt-3.5">{children}</div>
  </section>
);

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; helpKey?: string }> = ({ icon, label, value, accent = "text-[#0055FF]", helpKey }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="flex items-center gap-1 text-[11px] uppercase leading-tight tracking-[0.1em]">
        {label}
        {helpKey && <GlobalHelp helpKey={helpKey} />}
      </p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Badge de status de despesa ─────────────────────────────────────────── */

const STATUS_DESPESA_CFG: Record<StatusDespesa, { label: string; cls: string }> = {
  PAGO: { label: "Pago", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  VENCIDO: { label: "Vencido", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusDespesaBadge: React.FC<{ status: StatusDespesa }> = ({ status }) => {
  const cfg = STATUS_DESPESA_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

export const AutomaticaBadge: React.FC = () => (
  <span className="inline-flex rounded-full border border-sky-800/40 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">Automática</span>
);
export const ManualBadge: React.FC = () => (
  <span className="inline-flex rounded-full border border-purple-800/40 bg-purple-500/10 px-2.5 py-0.5 text-xs font-semibold text-purple-300">Manual</span>
);
