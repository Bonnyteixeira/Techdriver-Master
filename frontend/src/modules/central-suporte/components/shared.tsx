import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Star } from "lucide-react";
import { IncidentStage, LostItemDeliveryMethod, LostItemDriverResponse, LostItemStage, TicketPriority, TicketStatus } from "../../../services/support.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-suporte", end: true },
  { label: "Chamados", to: "/central-suporte/chamados" },
  { label: "Solicitações", to: "/central-suporte/solicitacoes" },
  { label: "Incidentes", to: "/central-suporte/incidentes" },
  { label: "SLA", to: "/central-suporte/sla" },
  { label: "Equipes", to: "/central-suporte/equipes" },
  { label: "Base de Conhecimento", to: "/central-suporte/base-conhecimento" },
  { label: "FAQ", to: "/central-suporte/faq" },
  { label: "Central de Ajuda do Motorista", to: "/central-suporte/central-ajuda-motorista" },
  { label: "Categorias de Reclamação", to: "/central-suporte/categorias-reclamacao" },
  { label: "Objetos Perdidos", to: "/central-suporte/objetos-perdidos" },
  { label: "Categorias de Objeto Perdido", to: "/central-suporte/categorias-objeto-perdido" },
  { label: "Relatórios", to: "/central-suporte/relatorios" },
  { label: "Auditoria", to: "/central-suporte/auditoria" },
];

export const SuporteTopNav: React.FC = () => (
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

export const SuportePageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "text-[#0055FF]" }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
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

export const PRIORIDADE_LABEL: Record<TicketPriority, string> = { BAIXA: "Baixa", MEDIA: "Normal", ALTA: "Alta", URGENTE: "Urgente", CRITICA: "Crítica" };
const PRIORIDADE_CFG: Record<TicketPriority, string> = {
  BAIXA: "text-neutral-300 bg-neutral-800 border-neutral-700",
  MEDIA: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  ALTA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  URGENTE: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  CRITICA: "text-red-300 bg-red-500/10 border-red-800/40",
};
export const PrioridadeBadge: React.FC<{ prioridade: TicketPriority }> = ({ prioridade }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PRIORIDADE_CFG[prioridade]}`}>{PRIORIDADE_LABEL[prioridade]}</span>
);

export const STATUS_LABEL: Record<TicketStatus, string> = {
  ABERTO: "Aberto", EM_ATENDIMENTO: "Em Andamento", AGUARDANDO_CLIENTE: "Aguardando Cliente", RESOLVIDO: "Resolvido", FECHADO: "Encerrado",
};
const STATUS_CFG: Record<TicketStatus, string> = {
  ABERTO: "text-red-300 bg-red-500/10 border-red-800/40",
  EM_ATENDIMENTO: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  AGUARDANDO_CLIENTE: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  RESOLVIDO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  FECHADO: "text-neutral-400 bg-neutral-800 border-neutral-700",
};
export const StatusChamadoBadge: React.FC<{ status: TicketStatus }> = ({ status }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[status]}`}>{STATUS_LABEL[status]}</span>
);

export const ETAPA_INCIDENTE_LABEL: Record<IncidentStage, string> = {
  ABERTO: "Aberto", INVESTIGANDO: "Investigando", CORRIGINDO: "Corrigindo", MONITORANDO: "Monitorando", RESOLVIDO: "Resolvido",
};
const ETAPA_INCIDENTE_CFG: Record<IncidentStage, string> = {
  ABERTO: "text-red-300 bg-red-500/10 border-red-800/40",
  INVESTIGANDO: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  CORRIGINDO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  MONITORANDO: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  RESOLVIDO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};
export const EtapaIncidenteBadge: React.FC<{ etapa: IncidentStage }> = ({ etapa }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ETAPA_INCIDENTE_CFG[etapa]}`}>{ETAPA_INCIDENTE_LABEL[etapa]}</span>
);

export const ETAPA_OBJETO_PERDIDO_LABEL: Record<LostItemStage, string> = {
  ABERTO: "Aberto", EM_ANALISE: "Em Análise", MOTORISTA_NOTIFICADO: "Motorista Notificado",
  OBJETO_ENCONTRADO: "Objeto Encontrado", EM_DEVOLUCAO: "Em Devolução", CONCLUIDO: "Concluído", ENCERRADO: "Encerrado",
};
const ETAPA_OBJETO_PERDIDO_CFG: Record<LostItemStage, string> = {
  ABERTO: "text-red-300 bg-red-500/10 border-red-800/40",
  EM_ANALISE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  MOTORISTA_NOTIFICADO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  OBJETO_ENCONTRADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  EM_DEVOLUCAO: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  CONCLUIDO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  ENCERRADO: "text-neutral-400 bg-neutral-800 border-neutral-700",
};
export const EtapaObjetoPerdidoBadge: React.FC<{ etapa: LostItemStage }> = ({ etapa }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ETAPA_OBJETO_PERDIDO_CFG[etapa]}`}>{ETAPA_OBJETO_PERDIDO_LABEL[etapa]}</span>
);

export const RESPOSTA_MOTORISTA_LABEL: Record<LostItemDriverResponse, string> = {
  PENDENTE: "Aguardando resposta", OBJETO_ENCONTRADO: "Objeto encontrado", NAO_LOCALIZADO: "Não localizado",
};

export const METODO_ENTREGA_LABEL: Record<LostItemDeliveryMethod, string> = {
  RETIRADA: "Retirada pessoal", ENTREGA: "Entrega",
};

/* ─── Estrelas de satisfação ─────────────────────────────────────────────── */

export const RatingStars: React.FC<{ value: number; onChange?: (v: number) => void; size?: number }> = ({ value, onChange, size = 20 }) => (
  <div className="flex items-center gap-1">
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        disabled={!onChange}
        onClick={() => onChange?.(n)}
        className={onChange ? "transition hover:scale-110" : "cursor-default"}
      >
        <Star size={size} className={n <= value ? "fill-amber-400 text-amber-400" : "text-neutral-600"} />
      </button>
    ))}
  </div>
);

/* ─── Exportação CSV ────────────────────────────────────────────────────── */

// Auditoria Enterprise Gold (2026-09) — achado real: assunto/subcategoria de
// ticket (texto livre do usuário) ia direto pra célula CSV sem neutralizar
// fórmula. Um assunto como `=HYPERLINK("http://evil.com","clique")` ou
// `=cmd|'/c calc'!A1` abre incólume no Excel/LibreOffice e executa como
// fórmula (a aspas do CSV é removida pelo parser antes da avaliação). Mesma
// mitigação OWASP já usada em financeiro/components/shared.tsx: célula que
// começa com gatilho de fórmula (=, +, -, @, tab, CR) recebe um apóstrofo na
// frente, forçando "texto puro".
const GATILHOS_FORMULA = ['=', '+', '-', '@', '\t', '\r'];
function neutralizarFormula(valor: string): string {
  return GATILHOS_FORMULA.some((g) => valor.startsWith(g)) ? `'${valor}` : valor;
}

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${neutralizarFormula(String(cell)).replace(/"/g, '""')}"`).join(";")).join("\n");
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
