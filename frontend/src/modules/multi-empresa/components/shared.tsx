import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import {
  StatusContrato, StatusCorridaCorporativa, StatusEmpresa, StatusFatura, StatusItem, StatusSolicitacao,
} from "../../../services/corporativo-mock.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CardGlow } from "../../../components/ui/card-glow";
export { exportarCsv } from "../../../utils/csv-export.util";

const ACCENT_PADRAO = "#0055FF";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/multi-empresa", end: true },
  { label: "Empresas", to: "/multi-empresa/empresas" },
  { label: "Contratos", to: "/multi-empresa/contratos" },
  { label: "Funcionários", to: "/multi-empresa/funcionarios" },
  { label: "Centros de Custo", to: "/multi-empresa/centros-custo" },
  { label: "Regras de Utilização", to: "/multi-empresa/regras-utilizacao" },
  { label: "Solicitações", to: "/multi-empresa/solicitacoes" },
  { label: "Corridas Corporativas", to: "/multi-empresa/corridas-corporativas" },
  { label: "Faturamento", to: "/multi-empresa/faturamento" },
  { label: "Relatórios", to: "/multi-empresa/relatorios" },
  { label: "Auditoria", to: "/multi-empresa/auditoria" },
];

export const CorporativoTopNav: React.FC = () => (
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

export const CorporativoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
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
  const cor = typeof accent === "string" ? accent : accent ? ACCENT_PADRAO : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"} ${className ?? ""}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative flex items-start justify-between gap-3">
        <div>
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

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; sub?: string }> = ({ icon, label, value, accent = ACCENT_PADRAO, sub }) => (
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
    <p className="relative mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 text-[11px] text-neutral-500">{sub}</p>}
  </div>
);

/* ─── Seletor de franquia-alvo para cadastros (Matriz escolhe; Franquia é fixo) ── */

export const TenantSelectField: React.FC<{ tenantId: string; onChange: (tenantId: string) => void; label?: string }> = ({ tenantId, onChange, label = "Franquia" }) => {
  const rede = useRedeVisao();
  if (!rede.isMaster) return null;
  return (
    <div className="space-y-2.5">
      <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{label}</label>
      <select value={tenantId} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
        <option value="">Selecione...</option>
        {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </div>
  );
};

/* ─── Badges ─────────────────────────────────────────────────────────────── */

const STATUS_EMPRESA_CFG: Record<StatusEmpresa, { label: string; cls: string }> = {
  ATIVA: { label: "Ativa", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVA: { label: "Inativa", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusEmpresaBadge: React.FC<{ status: StatusEmpresa }> = ({ status }) => {
  const cfg = STATUS_EMPRESA_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_ITEM_CFG: Record<StatusItem, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusItemBadge: React.FC<{ status: StatusItem }> = ({ status }) => {
  const cfg = STATUS_ITEM_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_CONTRATO_CFG: Record<StatusContrato, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  SUSPENSO: { label: "Suspenso", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ENCERRADO: { label: "Encerrado", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  VENCIDO: { label: "Vencido", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const StatusContratoBadge: React.FC<{ status: StatusContrato }> = ({ status }) => {
  const cfg = STATUS_CONTRATO_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_SOLICITACAO_CFG: Record<StatusSolicitacao, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  APROVADA: { label: "Aprovada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  REJEITADA: { label: "Rejeitada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  CONVERTIDA: { label: "Convertida em Corrida", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
};
export const StatusSolicitacaoBadge: React.FC<{ status: StatusSolicitacao }> = ({ status }) => {
  const cfg = STATUS_SOLICITACAO_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_CORRIDA_CORP_CFG: Record<StatusCorridaCorporativa, { label: string; cls: string }> = {
  SOLICITADA: { label: "Solicitada", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  EM_ANDAMENTO: { label: "Em Andamento", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  CONCLUIDA: { label: "Concluída", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const StatusCorridaCorporativaBadge: React.FC<{ status: StatusCorridaCorporativa }> = ({ status }) => {
  const cfg = STATUS_CORRIDA_CORP_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_FATURA_CFG: Record<StatusFatura, { label: string; cls: string }> = {
  ABERTA: { label: "Aberta", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  EMITIDA: { label: "Emitida", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  PAGA: { label: "Paga", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ATRASADA: { label: "Atrasada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusFaturaBadge: React.FC<{ status: StatusFatura }> = ({ status }) => {
  const cfg = STATUS_FATURA_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// Achado real (Gate Enterprise Gold Definitivo): esta cópia local nunca
// neutralizava CSV/Formula Injection (só escapava aspas). Substituída pela
// função raiz única (utils/csv-export.util.ts).
