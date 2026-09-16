import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Calculator } from "lucide-react";
import { StatusEscritorio, StatusAcessoContabil, StatusDocumento, StatusObrigacao, StatusFolha } from "../../../services/contabilidade-mock.service";
import { CardGlow } from "../../../components/ui/card-glow";
export { exportarCsv } from "../../../utils/csv-export.util";

const ACCENT = "#3C82FF";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/contabilidade", end: true },
  { label: "Escritórios Contábeis", to: "/contabilidade/escritorios" },
  { label: "Convites", to: "/contabilidade/convites" },
  { label: "Solicitações", to: "/contabilidade/solicitacoes" },
  { label: "Usuários Contábeis", to: "/contabilidade/usuarios-contabeis" },
  { label: "Documentos Contábeis", to: "/contabilidade/documentos" },
  { label: "Obrigações Fiscais", to: "/contabilidade/obrigacoes-fiscais" },
  { label: "Folha de Pagamento", to: "/contabilidade/folha-pagamento" },
  { label: "Relatórios", to: "/contabilidade/relatorios" },
  { label: "Auditoria", to: "/contabilidade/auditoria" },
  { label: "Configurações", to: "/contabilidade/configuracoes" },
];

export const ContabTopNav: React.FC = () => (
  <div className="relative flex flex-nowrap gap-2 overflow-x-auto rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-1.5 print:hidden">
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

export const ContabPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl items-start gap-3">
        <span
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
        >
          <Calculator size={20} />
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

/** `accent` é um hex — mesmo vocabulário visual do StatCardGrande do Dashboard Corporativo. */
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
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="relative mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Badges de status ──────────────────────────────────────────────────── */

const STATUS_ESCRITORIO_CFG: Record<StatusEscritorio, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusEscritorioBadge: React.FC<{ status: StatusEscritorio }> = ({ status }) => {
  const cfg = STATUS_ESCRITORIO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_ACESSO_CFG: Record<StatusAcessoContabil, { label: string; cls: string }> = {
  CONVITE_ENVIADO: { label: "Convite Enviado", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  AGUARDANDO_PRIMEIRO_ACESSO: { label: "Aguardando 1º Acesso", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  INATIVO: { label: "Sem Acesso", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusAcessoBadge: React.FC<{ status: StatusAcessoContabil }> = ({ status }) => {
  const cfg = STATUS_ACESSO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_DOCUMENTO_CFG: Record<StatusDocumento, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ENVIADO: { label: "Enviado", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  PROCESSADO: { label: "Processado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
};
export const StatusDocumentoBadge: React.FC<{ status: StatusDocumento }> = ({ status }) => {
  const cfg = STATUS_DOCUMENTO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_OBRIGACAO_CFG: Record<StatusObrigacao, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  PAGA: { label: "Paga", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ATRASADA: { label: "Atrasada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const StatusObrigacaoBadge: React.FC<{ status: StatusObrigacao }> = ({ status }) => {
  const cfg = STATUS_OBRIGACAO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_FOLHA_CFG: Record<StatusFolha, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  PROCESSADA: { label: "Processada", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  PAGA: { label: "Paga", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
};
export const StatusFolhaBadge: React.FC<{ status: StatusFolha }> = ({ status }) => {
  const cfg = STATUS_FOLHA_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Máscara de telefone: (17) 98888-8888 ou (17) 3333-3333 ───────────── */

export function formatTelefone(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// Achado real (Gate Enterprise Gold Definitivo): esta cópia local nunca
// neutralizava CSV/Formula Injection (só escapava aspas). Substituída pela
// função raiz única (utils/csv-export.util.ts).

export function lerArquivoComoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
