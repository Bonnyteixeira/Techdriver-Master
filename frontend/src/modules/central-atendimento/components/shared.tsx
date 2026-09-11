import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Headset, Phone, MessageCircle, Building2 } from "lucide-react";
import { cn } from "../../../lib/utils";
import { CardGlow } from "../../../components/ui/card-glow";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { CanalAtendimento } from "../../../services/central-atendimento-mock.service";
import { CorridaStatus } from "../../../services/corridas.service";

/** Azul do módulo — acento padrão do "efeito em cores" (mesmo do Dashboard Corporativo). */
export const ACCENT = "#3C82FF";

/** Cor (hex) de cada canal de atendimento — badges e gráficos. A identidade
 *  nunca é só a cor: sempre acompanha o rótulo. */
export const CANAL_COR: Record<CanalAtendimento, string> = {
  TELEFONE: "#3C82FF",
  WHATSAPP: "#00C896",
  CONVENIO: "#A855F7",
};

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-atendimento", end: true },
  { label: "Nova Solicitação", to: "/central-atendimento/nova-solicitacao" },
  { label: "Corridas em Atendimento", to: "/central-atendimento/em-atendimento" },
  { label: "Corridas Agendadas", to: "/central-atendimento/agendadas" },
  { label: "Clientes Frequentes", to: "/central-atendimento/clientes-frequentes" },
  { label: "Convênios", to: "/central-atendimento/convenios" },
  { label: "Histórico de Atendimentos", to: "/central-atendimento/historico" },
  { label: "Configurações", to: "/central-atendimento/configuracoes" },
];

export const CentralAtendimentoTopNav: React.FC = () => (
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

export const CentralAtendimentoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, back, actions, icon }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl items-start gap-3">
        <span
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
        >
          {icon ?? <Headset size={20} />}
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
  /** Liga o efeito em cores (CardGlow) — mesmo vocabulário visual do Dashboard
   *  Corporativo. Um hex ou `true` = azul do módulo. Desligado por padrão:
   *  telas de formulário ficam neutras, painéis/gráficos ligam explicitamente. */
  accent?: string | boolean;
}> = ({ title, description, actions, children, className, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT : null;
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-xl border p-4",
        cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900",
        className,
      )}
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

/* ─── Seletor de período — pílulas sempre numa única linha ─────────────── */

/** Pílulas de filtro (período, etc.) — SEMPRE em uma linha só (rola na
 *  horizontal em telas estreitas). Trilho sutil, pílula ativa com gradiente +
 *  brilho na cor de destaque, inativas acendem a borda no hover. */
export const PeriodoPills: React.FC<{ opcoes: readonly string[]; valor: string; onChange: (v: string) => void }> = ({ opcoes, valor, onChange }) => (
  <div
    className="-mx-0.5 flex flex-nowrap gap-1.5 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1"
    style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}0f` }}
  >
    {opcoes.map((p) => {
      const ativo = valor === p;
      return (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          aria-pressed={ativo}
          className="group relative shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-200"
          style={
            ativo
              ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: `0 0 16px ${ACCENT}66, inset 0 1px 0 #ffffff33` }
              : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
          }
        >
          {!ativo && (
            <span
              className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}66, 0 0 12px ${ACCENT}33` }}
            />
          )}
          <span className="relative">{p}</span>
        </button>
      );
    })}
  </div>
);

/* ─── Contêiner de tabela / lista com efeito em cores ──────────────────── */

/** Wrapper dos contêineres de tabela das telas de listagem — borda na cor de
 *  destaque + fio luminoso no topo, mesmo vocabulário do StatTile. */
export const TableCard: React.FC<{ children: React.ReactNode; className?: string; accent?: string }> = ({ children, className, accent = ACCENT }) => (
  <div
    className={cn("relative overflow-hidden rounded-xl border bg-neutral-950", className)}
    style={{ borderColor: `${accent}33`, boxShadow: `0 16px 40px -28px ${accent}55` }}
  >
    <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    {children}
  </div>
);

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

/** Mesmo vocabulário visual do StatCardGrande do Dashboard Corporativo: brilho
 *  difuso no canto, fio luminoso no topo, ícone com drop-shadow, leve elevação
 *  no hover. `accent` é um hex. */
export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string }> = ({ icon, label, value, sub, accent = "#0055FF" }) => (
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
    <p className="relative mt-1 break-words text-lg font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 truncate text-[11px] text-neutral-500">{sub}</p>}
  </div>
);

/* ─── Badge de canal de atendimento ─────────────────────────────────────── */

const CANAL_CFG: Record<CanalAtendimento, { label: string; cls: string; icon: React.ReactNode }> = {
  TELEFONE: { label: "Telefone", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40", icon: <Phone size={12} /> },
  WHATSAPP: { label: "WhatsApp", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40", icon: <MessageCircle size={12} /> },
  CONVENIO: { label: "Convênio", cls: "text-purple-300 bg-purple-500/10 border-purple-800/40", icon: <Building2 size={12} /> },
};
export const CanalBadge: React.FC<{ canal: CanalAtendimento }> = ({ canal }) => {
  const cfg = CANAL_CFG[canal];
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.icon} {cfg.label}</span>;
};

/* ─── Status da corrida (rotulagem própria da Central de Atendimento) ──── */

export const STATUS_ATENDIMENTO_LABEL: Record<CorridaStatus, string> = {
  SOLICITADA: "Solicitada",
  BUSCANDO_MOTORISTA: "Motorista Acionado",
  MOTORISTA_ACEITO: "Aceita",
  MOTORISTA_A_CAMINHO: "Motorista a Caminho",
  MOTORISTA_CHEGOU: "Embarcado",
  EM_ANDAMENTO: "Em Viagem",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
};

const STATUS_ATENDIMENTO_COR: Record<CorridaStatus, string> = {
  SOLICITADA: "text-neutral-400 bg-neutral-800 border-neutral-700",
  BUSCANDO_MOTORISTA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  MOTORISTA_ACEITO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  MOTORISTA_A_CAMINHO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  MOTORISTA_CHEGOU: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  EM_ANDAMENTO: "text-[#3C82FF] bg-blue-500/10 border-blue-800/40",
  FINALIZADA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  CANCELADA: "text-red-300 bg-red-500/10 border-red-800/40",
};

export const CorridaAtendimentoStatusBadge: React.FC<{ status: CorridaStatus }> = ({ status }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_ATENDIMENTO_COR[status]}`}>{STATUS_ATENDIMENTO_LABEL[status]}</span>
);

/* ─── Modal de motivo genérico ──────────────────────────────────────────── */

export const MotivoDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (motivo: string) => void | Promise<void>;
}> = ({ open, onOpenChange, title, description, confirmLabel, destructive, onConfirm }) => {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const handleConfirm = async () => {
    if (!motivo.trim()) return;
    setEnviando(true);
    await onConfirm(motivo.trim());
    setEnviando(false);
    setMotivo("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          rows={4}
          placeholder="Descreva o motivo..."
          className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
        />
        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!motivo.trim() || enviando}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 ${destructive ? "bg-red-600 hover:bg-red-500" : "bg-[#0055FF] hover:bg-[#1A6BFF]"}`}
          >
            {enviando ? "Enviando..." : confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
