import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, BarChart3, LayoutGrid, List as ListIcon } from "lucide-react";
import {
  EtapaIncidente, ETAPAS_INCIDENTE, NivelRisco, StatusFraude, StatusOcorrencia, StatusPanico,
} from "../../../services/seguranca-risco-mock.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CardGlow } from "../../../components/ui/card-glow";
import SegurancaBarChart, { BarDatum } from "./SegurancaBarChart";
export { exportarCsv } from "../../../utils/csv-export.util";

/* ─── Seletor de franquia-alvo para cadastros (Matriz escolhe; Franquia é fixo) ── */

export const TenantSelectField: React.FC<{ tenantId: string; onChange: (tenantId: string) => void; label?: string }> = ({ tenantId, onChange, label = "Franquia" }) => {
  const rede = useRedeVisao();
  if (!rede.isMaster) return null;
  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{label}</label>
      <select value={tenantId} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
        <option value="">Selecione...</option>
        {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </div>
  );
};

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/seguranca-risco", end: true },
  { label: "Ocorrências", to: "/seguranca-risco/ocorrencias" },
  { label: "Incidentes", to: "/seguranca-risco/incidentes" },
  { label: "Motoristas de Risco", to: "/seguranca-risco/motoristas-risco" },
  { label: "Passageiros de Risco", to: "/seguranca-risco/passageiros-risco" },
  { label: "Veículos de Risco", to: "/seguranca-risco/veiculos-risco" },
  { label: "Central de Fraudes", to: "/seguranca-risco/fraudes" },
  { label: "Bloqueios", to: "/seguranca-risco/bloqueios" },
  { label: "Botões de Pânico", to: "/seguranca-risco/panico" },
  { label: "Central de Segurança (App)", to: "/seguranca-risco/central-seguranca" },
  { label: "Monitoramento em Tempo Real", to: "/seguranca-risco/monitoramento" },
  { label: "Áreas de Risco", to: "/seguranca-risco/areas-risco" },
  { label: "Regras de Segurança", to: "/seguranca-risco/regras" },
  { label: "Relatórios", to: "/seguranca-risco/relatorios" },
  { label: "LGPD", to: "/seguranca-risco/lgpd" },
  { label: "Auditoria", to: "/seguranca-risco/auditoria" },
];

export const SegurancaTopNav: React.FC = () => (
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

export const SegurancaPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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
  /** Liga o efeito em cores (CardGlow). Hex ou `true` = azul padrão. */
  accent?: string | boolean;
}> = ({ title, description, actions, children, className, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? "#0055FF" : null;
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

/* ─── Alternância gráfico/lista (usada pelo ChartCard) e cards/lista
       (usada pela Inteligência Operacional) — mesmo par de botões, ícones
       diferentes por contexto ────────────────────────────────────────── */

const ModoToggle: React.FC<{ modo: "grafico" | "lista"; onChange: (m: "grafico" | "lista") => void }> = ({ modo, onChange }) => (
  <div className="flex overflow-hidden rounded-lg border border-neutral-700 print:hidden">
    <button
      onClick={() => onChange("grafico")}
      title="Ver como gráfico"
      aria-pressed={modo === "grafico"}
      className={`px-2 py-1.5 transition ${modo === "grafico" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
    >
      <BarChart3 size={15} />
    </button>
    <button
      onClick={() => onChange("lista")}
      title="Ver como lista"
      aria-pressed={modo === "lista"}
      className={`px-2 py-1.5 transition ${modo === "lista" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
    >
      <ListIcon size={15} />
    </button>
  </div>
);

export const InsightsViewToggle: React.FC<{ modo: "cards" | "lista"; onChange: (m: "cards" | "lista") => void }> = ({ modo, onChange }) => (
  <div className="flex overflow-hidden rounded-lg border border-neutral-700 print:hidden">
    <button
      onClick={() => onChange("cards")}
      title="Ver como cards"
      aria-pressed={modo === "cards"}
      className={`px-2 py-1.5 transition ${modo === "cards" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
    >
      <LayoutGrid size={15} />
    </button>
    <button
      onClick={() => onChange("lista")}
      title="Ver como lista"
      aria-pressed={modo === "lista"}
      className={`px-2 py-1.5 transition ${modo === "lista" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
    >
      <ListIcon size={15} />
    </button>
  </div>
);

/**
 * SectionCard com gráfico de colunas (SegurancaBarChart) e alternativa em
 * lista (tabela ordenada label/valor) — a mesma leitura dos dados em dois
 * formatos, útil pra quem prefere números exatos a barras, e cobre o
 * requisito de acessibilidade de sempre existir uma visão em tabela.
 */
export const ChartCard: React.FC<{
  title: string;
  description?: string;
  accent: string;
  loading: boolean;
  data: BarDatum[];
  formatValue?: (v: number) => string;
  emptyLabel?: string;
}> = ({ title, description, accent, loading, data, formatValue = (v) => `${v}`, emptyLabel = "Sem dados para o período selecionado." }) => {
  const [modo, setModo] = useState<"grafico" | "lista">("grafico");
  const ordenados = [...data].sort((a, b) => b.value - a.value);
  return (
    <SectionCard title={title} description={description} accent={accent} actions={!loading && data.length > 0 ? <ModoToggle modo={modo} onChange={setModo} /> : undefined}>
      {loading ? (
        <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
      ) : modo === "grafico" ? (
        <SegurancaBarChart data={data} formatValue={formatValue} emptyLabel={emptyLabel} />
      ) : ordenados.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">{emptyLabel}</p>
      ) : (
        <div className="space-y-1.5">
          {ordenados.map((d) => (
            <div key={d.label} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-neutral-300">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color ?? accent }} />
                <span className="truncate">{d.label}</span>
              </span>
              <span className="shrink-0 font-semibold text-white">{formatValue(d.value)}</span>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
};

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; sub?: string }> = ({ icon, label, value, accent = "#0055FF", sub }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    <span
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    <div className="relative flex min-w-0 items-start gap-2 text-neutral-500">
      <span
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
        style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="flex min-w-0 items-center gap-1 break-words text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="relative mt-1 min-w-0 break-words text-base font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 text-[11px] text-neutral-500">{sub}</p>}
  </div>
);

/* ─── Badges ─────────────────────────────────────────────────────────────── */

const NIVEL_RISCO_CFG: Record<NivelRisco, { label: string; cls: string }> = {
  BAIXO: { label: "Baixo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  MEDIO: { label: "Médio", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ALTO: { label: "Alto", cls: "text-orange-300 bg-orange-500/10 border-orange-800/40" },
  CRITICO: { label: "Crítico", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const NivelRiscoBadge: React.FC<{ nivel: NivelRisco }> = ({ nivel }) => {
  const cfg = NIVEL_RISCO_CFG[nivel];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_OCORRENCIA_CFG: Record<StatusOcorrencia, { label: string; cls: string }> = {
  ABERTA: { label: "Aberta", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  EM_ANALISE: { label: "Em Análise", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  EM_TRATATIVA: { label: "Em Tratativa", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  RESOLVIDA: { label: "Resolvida", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ARQUIVADA: { label: "Arquivada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusOcorrenciaBadge: React.FC<{ status: StatusOcorrencia }> = ({ status }) => {
  const cfg = STATUS_OCORRENCIA_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const ETAPA_INCIDENTE_CFG: Record<EtapaIncidente, string> = {
  REGISTRO: "text-neutral-300 bg-neutral-800 border-neutral-700",
  ANALISE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  INVESTIGACAO: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  CONCLUSAO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  ARQUIVAMENTO: "text-neutral-400 bg-neutral-800 border-neutral-700",
};
export const EtapaIncidenteBadge: React.FC<{ etapa: EtapaIncidente }> = ({ etapa }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ETAPA_INCIDENTE_CFG[etapa]}`}>
    {ETAPAS_INCIDENTE.find((e) => e.value === etapa)?.label}
  </span>
);

const STATUS_FRAUDE_CFG: Record<StatusFraude, { label: string; cls: string }> = {
  ABERTA: { label: "Aberta", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  EM_ANALISE: { label: "Em Análise", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CONFIRMADA: { label: "Confirmada", cls: "text-orange-300 bg-orange-500/10 border-orange-800/40" },
  DESCARTADA: { label: "Descartada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusFraudeBadge: React.FC<{ status: StatusFraude }> = ({ status }) => {
  const cfg = STATUS_FRAUDE_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_PANICO_CFG: Record<StatusPanico, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-red-300 bg-red-500/10 border-red-800/40 animate-pulse" },
  RECONHECIDO: { label: "Reconhecido", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ENCERRADO: { label: "Encerrado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
};
export const StatusPanicoBadge: React.FC<{ status: StatusPanico }> = ({ status }) => {
  const cfg = STATUS_PANICO_CFG[status];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Classificação de risco a partir de indicadores agregados ──────────── */

export function classificarRisco(pontos: number): NivelRisco {
  if (pontos >= 8) return "CRITICO";
  if (pontos >= 4) return "ALTO";
  if (pontos >= 1) return "MEDIO";
  return "BAIXO";
}

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// Achado real (Gate Enterprise Gold Definitivo): esta cópia local nunca
// neutralizava CSV/Formula Injection (só escapava aspas). Substituída pela
// função raiz única (utils/csv-export.util.ts).
