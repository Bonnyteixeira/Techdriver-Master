import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { MotoristaStatus } from "../../../services/motoristas.service";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { CardGlow } from "../../../components/ui/card-glow";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/motoristas", end: true },
  { label: "Motoristas", to: "/motoristas/lista" },
  { label: "Novo Motorista", to: "/motoristas/novo" },
  { label: "Documentos Obrigatórios", to: "/motoristas/documentos-obrigatorios" },
  { label: "Aprovações", to: "/motoristas/aprovacoes" },
  { label: "Categorias Habilitadas", to: "/motoristas/categorias-habilitadas" },
  { label: "Bloqueios e Suspensões", to: "/motoristas/bloqueios-suspensoes" },
  { label: "Avaliações", to: "/motoristas/avaliacoes" },
  { label: "Histórico de Atividades", to: "/motoristas/historico-atividades" },
  { label: "Configurações", to: "/motoristas/configuracoes" },
];

export const MotoristasTopNav: React.FC = () => (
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

export const MotoristasPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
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
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção (formulários) ──────────────────────────────────────── */

export const SectionCard: React.FC<{ title: string; description?: string; children: React.ReactNode; helpKey?: string }> = ({ title, description, children, helpKey }) => (
  <section className="relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4">
    <CardGlow accent="#3C82FF" />
    <h2 className="relative flex items-center gap-1.5 text-lg font-semibold text-white">
      {title}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </h2>
    {description && <p className="relative mt-1 text-sm text-neutral-400">{description}</p>}
    <div className="relative mt-3.5">{children}</div>
  </section>
);

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

// Mesmo efeito visual dos cards do Dashboard Corporativo (StatCardGrande):
// brilho difuso no canto, fio luminoso no topo e chip de ícone tingido pelo
// accent — que aqui é uma cor hex (ex.: "#0055FF"), não uma classe Tailwind.
export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "#0055FF" }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-3 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    {/* brilho difuso no canto — ganha intensidade no hover */}
    <div
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    {/* fio luminoso no topo */}
    <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

    <div className="relative flex items-center gap-2">
      <span
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
        style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="min-w-0 text-[11px] uppercase leading-tight tracking-[0.1em] text-neutral-500">{label}</p>
    </div>
    <p className="relative mt-1.5 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Badge de status do motorista ─────────────────────────────────────── */

const STATUS_CFG: Record<MotoristaStatus, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  EM_ANALISE: { label: "Em Análise", cls: "text-blue-400 bg-blue-900/20 border-blue-800/40" },
  DOCUMENTACAO_PENDENTE: { label: "Documentação Pendente", cls: "text-orange-300 bg-orange-500/10 border-orange-800/40" },
  AGUARDANDO_CORRECAO: { label: "Aguardando Correção", cls: "text-purple-300 bg-purple-500/10 border-purple-800/40" },
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  REPROVADO: { label: "Reprovado", cls: "text-red-400 bg-red-600/10 border-red-900/40" },
  SUSPENSO: { label: "Suspenso", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
};

export const MotoristaStatusBadge: React.FC<{ status: MotoristaStatus }> = ({ status }) => {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.PENDENTE;
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Avaliação em estrelas ─────────────────────────────────────────────── */

/* ─── Modal de motivo (bloqueio / suspensão / reprovação) ──────────────── */

export const MotivoDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  sugestoes?: string[];
  onConfirm: (motivo: string) => void | Promise<void>;
}> = ({ open, onOpenChange, title, description, confirmLabel, destructive, sugestoes, onConfirm }) => {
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
        {sugestoes && (
          <div className="flex flex-wrap gap-1.5">
            {sugestoes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setMotivo((prev) => (prev ? `${prev} ${s}.` : `${s}.`))}
                className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300 hover:border-blue-500 hover:text-white transition"
              >
                {s}
              </button>
            ))}
          </div>
        )}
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

export const StarRating: React.FC<{ value: number; size?: number }> = ({ value, size = 13 }) => (
  <span className="inline-flex items-center gap-1">
    <Star size={size} className="fill-amber-400 text-amber-400" />
    <span className="text-sm font-semibold text-white">{value > 0 ? value.toFixed(1) : "—"}</span>
  </span>
);
