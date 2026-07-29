import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import GlobalHelp from "../../../components/help/GlobalHelp";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/gestao-operacional", end: true },
  { label: "Carteiras", to: "/gestao-operacional/carteiras" },
  { label: "Repasses", to: "/gestao-operacional/repasses" },
  { label: "Saques", to: "/gestao-operacional/saques" },
  { label: "Assinaturas", to: "/gestao-operacional/assinaturas" },
  { label: "Diárias", to: "/gestao-operacional/diarias" },
  { label: "Liquidação", to: "/gestao-operacional/liquidacao" },
  { label: "Regras Operacionais", to: "/gestao-operacional/regras-operacionais" },
  { label: "Auditoria Operacional", to: "/gestao-operacional/auditoria" },
];

export const GestaoOperacionalTopNav: React.FC = () => (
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

export const GestaoOperacionalPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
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

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, description, actions, children, className }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
      </div>
      {actions}
    </div>
    <div className="mt-3.5">{children}</div>
  </section>
);

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; sub?: string }> = ({ icon, label, value, accent = "text-[#0055FF]", sub }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
    {sub && <p className="mt-0.5 text-[11px] text-neutral-500">{sub}</p>}
  </div>
);

function Badge({ label, cls }: { label: string; cls: string }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

const SAQUE_CFG: Record<string, { label: string; cls: string }> = {
  SOLICITADO: { label: "Solicitado", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  EM_ANALISE: { label: "Em Análise", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  APROVADO: { label: "Aprovado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  PROCESSANDO: { label: "Processando", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  PAGO: { label: "Pago", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  REJEITADO: { label: "Rejeitado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const SaqueStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = SAQUE_CFG[status] ?? SAQUE_CFG.SOLICITADO;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

const ASSINATURA_CFG: Record<string, { label: string; cls: string }> = {
  ATIVO: { label: "Ativa", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativa", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
  EXPIRADO: { label: "Expirada", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CANCELADO: { label: "Cancelada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  INADIMPLENTE: { label: "Inadimplente", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const AssinaturaStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = ASSINATURA_CFG[status] ?? ASSINATURA_CFG.INATIVO;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

const DIARIA_CFG: Record<string, { label: string; cls: string }> = {
  PAGA: { label: "Paga", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ATRASADA: { label: "Atrasada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const DiariaStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = DIARIA_CFG[status] ?? DIARIA_CFG.PENDENTE;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

export function fmtBRL(v: number): string {
  return (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function fmtData(v: string | null): string {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("pt-BR");
}
