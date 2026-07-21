import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Phone, MessageCircle, Building2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { CanalAtendimento } from "../../../services/central-atendimento-mock.service";
import { CorridaStatus } from "../../../services/corridas.service";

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

export const CentralAtendimentoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "text-[#0055FF]" }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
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
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.icon} {cfg.label}</span>;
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
