import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Car, Banknote, Scale, Building2, Users, UserRound, Lightbulb,
  AlertOctagon, AlertTriangle, Info, Rocket, WifiOff, Lock,
} from "lucide-react";
import { Alerta, Categoria, GrupoOportunidade, Insight, Oportunidade, Prioridade } from "../engine/types";
import { fmtDateTime } from "../../../lib/utils";
import GlobalHelp from "../../../components/help/GlobalHelp";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/ia-insights", end: true },
  { label: "Operacionais", to: "/ia-insights/operacionais" },
  { label: "Financeiros", to: "/ia-insights/financeiros" },
  { label: "Comerciais", to: "/ia-insights/comerciais" },
  { label: "Motoristas", to: "/ia-insights/motoristas" },
  { label: "Passageiros", to: "/ia-insights/passageiros" },
  { label: "Jurídicos", to: "/ia-insights/juridicos" },
  { label: "Alertas", to: "/ia-insights/alertas" },
  { label: "Oportunidades", to: "/ia-insights/oportunidades" },
  { label: "Configurações", to: "/ia-insights/configuracoes" },
];

export const IaTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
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

export const IaPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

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

/* ─── Categoria / Prioridade / Nível de alerta ──────────────────────────── */

const CATEGORIA_CFG: Record<Categoria, { label: string; icon: React.ReactNode; cls: string }> = {
  OPERACIONAL: { label: "Operacional", icon: <Car size={12} />, cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  FINANCEIRO: { label: "Financeiro", icon: <Banknote size={12} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  JURIDICO: { label: "Jurídico", icon: <Scale size={12} />, cls: "text-purple-300 bg-purple-500/10 border-purple-800/40" },
  COMERCIAL: { label: "Comercial", icon: <Building2 size={12} />, cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  MOTORISTAS: { label: "Motoristas", icon: <Users size={12} />, cls: "text-cyan-300 bg-cyan-500/10 border-cyan-800/40" },
  PASSAGEIROS: { label: "Passageiros", icon: <UserRound size={12} />, cls: "text-pink-300 bg-pink-500/10 border-pink-800/40" },
};

export const CategoriaBadge: React.FC<{ categoria: Categoria }> = ({ categoria }) => {
  const cfg = CATEGORIA_CFG[categoria];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.icon} {cfg.label}
    </span>
  );
};

const PRIORIDADE_CFG: Record<Prioridade, { label: string; cls: string }> = {
  CRITICA: { label: "Crítica", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  ALTA: { label: "Alta", cls: "text-orange-300 bg-orange-500/10 border-orange-800/40" },
  MEDIA: { label: "Média", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  BAIXA: { label: "Baixa", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};

export const PrioridadeBadge: React.FC<{ prioridade: Prioridade }> = ({ prioridade }) => {
  const cfg = PRIORIDADE_CFG[prioridade];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const NIVEL_ALERTA_CFG: Record<Prioridade, { label: string; icon: React.ReactNode; cls: string }> = {
  CRITICA: { label: "Crítico", icon: <AlertOctagon size={12} />, cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  ALTA: { label: "Alto", icon: <AlertTriangle size={12} />, cls: "text-orange-300 bg-orange-500/10 border-orange-800/40" },
  MEDIA: { label: "Médio", icon: <AlertTriangle size={12} />, cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  BAIXA: { label: "Informativo", icon: <Info size={12} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
};

export const NivelAlertaBadge: React.FC<{ nivel: Prioridade }> = ({ nivel }) => {
  const cfg = NIVEL_ALERTA_CFG[nivel];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.icon} {cfg.label}
    </span>
  );
};

/* ─── Feed de Insights ──────────────────────────────────────────────────── */

export const InsightFeedCard: React.FC<{ insight: Insight }> = ({ insight }) => (
  <div className="flex items-start justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3.5">
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <CategoriaBadge categoria={insight.categoria} />
        <PrioridadeBadge prioridade={insight.prioridade} />
        {insight.tenantNome && <span className="text-xs text-neutral-500">· {insight.tenantNome}</span>}
      </div>
      <p className="text-sm font-semibold text-white">{insight.titulo}</p>
      {insight.descricao && <p className="text-xs text-neutral-400">{insight.descricao}</p>}
    </div>
    <span className="shrink-0 text-xs text-neutral-600">{fmtDateTime(insight.geradoEm)}</span>
  </div>
);

export const AlertaCard: React.FC<{ alerta: Alerta }> = ({ alerta }) => (
  <div className="flex items-start justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3.5">
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <CategoriaBadge categoria={alerta.categoria} />
        <NivelAlertaBadge nivel={alerta.nivel} />
        {alerta.tenantNome && <span className="text-xs text-neutral-500">· {alerta.tenantNome}</span>}
      </div>
      <p className="text-sm font-semibold text-white">{alerta.titulo}</p>
      <p className="text-xs text-neutral-400">{alerta.descricao}</p>
    </div>
    <span className="shrink-0 text-xs text-neutral-600">{fmtDateTime(alerta.geradoEm)}</span>
  </div>
);

const GRUPO_ICON: Record<GrupoOportunidade, React.ReactNode> = {
  "Expansão": <Rocket size={14} />,
  "Operação": <Car size={14} />,
  "Motoristas": <Users size={14} />,
};

export const OportunidadeCard: React.FC<{ oportunidade: Oportunidade }> = ({ oportunidade }) => (
  <div className="space-y-2 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0055FF]/30 bg-[#0055FF]/10 px-2.5 py-0.5 text-xs font-semibold text-[#3C82FF]">
      {GRUPO_ICON[oportunidade.grupo]} {oportunidade.grupo}
    </span>
    <p className="text-sm font-semibold text-white">{oportunidade.titulo}</p>
    <p className="flex items-start gap-1.5 text-xs text-neutral-400">
      <Lightbulb size={13} className="mt-0.5 shrink-0 text-amber-400" /> {oportunidade.recomendacao}
    </p>
  </div>
);

export const EmptyState: React.FC<{ label: string }> = ({ label }) => (
  <p className="py-8 text-center text-sm text-neutral-500">{label}</p>
);

/* ─── Erro de coleta ─────────────────────────────────────────────────────
 * GATE IA & INSIGHTS (§19/§1) — "erro de API" precisa ser visualmente
 * distinguível de "não existem dados". Sem isso, uma falha de rede/permissão
 * em qualquer domínio (Corridas, Motoristas, Financeiro, Jurídico...) vira
 * silenciosamente "nenhum insight" ou "tudo zerado", escondendo o problema em
 * vez de reportá-lo. */
/* ─── Domínio não habilitado para o tenant ──────────────────────────────
 * GATE IA & INSIGHTS (§16/§17) — quando o módulo correspondente não está
 * habilitado pra franquia (Tenant.enabledModules, fonte real, não um toggle
 * decorativo local), a página precisa dizer isso — não parecer "carreguei e
 * não achei nada". Link direto pra onde a Matriz realmente habilita. */
export const NaoHabilitadoState: React.FC<{ dominio: string; moduloLabel: string }> = ({ dominio, moduloLabel }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-neutral-800 bg-neutral-950/60 px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2.5 text-neutral-300">
        <Lock size={16} className="shrink-0 text-neutral-500" />
        Módulo <b className="text-white">{moduloLabel}</b> não está habilitado para esta franquia — por isso {dominio} não aparece aqui.
      </span>
      <button onClick={() => navigate("/franquias")} className="shrink-0 text-xs font-semibold text-[#3C82FF] transition hover:text-[#5A94FF]">
        Ver em Franquias → Módulos
      </button>
    </div>
  );
};

export const ErroColetaState: React.FC<{ dominio?: string }> = ({ dominio }) => (
  <div className="flex items-center gap-2.5 rounded-xl border border-red-800/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
    <WifiOff size={16} className="shrink-0" />
    <span>
      Não foi possível carregar os dados{dominio ? ` de ${dominio}` : ""} agora — os indicadores abaixo podem estar incompletos.
      Tente novamente em instantes.
    </span>
  </div>
);
