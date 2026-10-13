import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { VeiculoStatus } from "../../../services/veiculos.service";
import { CardGlow } from "../../../components/ui/card-glow";
import GlobalHelp from "../../../components/help/GlobalHelp";

// Cor de destaque do módulo Veículos — mesmo azul dos efeitos do Dashboard.
const ACCENT = "#3C82FF";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/veiculos", end: true },
  { label: "Veículos", to: "/veiculos/lista" },
  { label: "Novo Veículo", to: "/veiculos/novo" },
  { label: "Aprovações", to: "/veiculos/aprovacoes" },
  { label: "Categorias Permitidas", to: "/veiculos/categorias-permitidas" },
  { label: "Bloqueios e Suspensões", to: "/veiculos/bloqueios-suspensoes" },
  { label: "Histórico de Atividades", to: "/veiculos/historico-atividades" },
  { label: "Configurações", to: "/veiculos/configuracoes" },
];

export const VeiculosTopNav: React.FC = () => (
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

export const VeiculosPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

/* ─── Card de seção (formulários) ──────────────────────────────────────── */

export const SectionCard: React.FC<{
  title: string;
  description?: string;
  children: React.ReactNode;
  helpKey?: string;
  actions?: React.ReactNode;
  /** Liga o efeito em cores (CardGlow). Um hex ou `true` = azul do módulo.
   *  Desligado por padrão — telas de formulário ficam neutras; painéis/gráficos
   *  ligam explicitamente, como no Dashboard Corporativo. */
  accent?: string | boolean;
}> = ({ title, description, children, helpKey, actions, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-lg font-semibold text-white">
            {title}
            {helpKey && <GlobalHelp helpKey={helpKey} />}
          </h2>
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="relative mt-3.5">{children}</div>
    </section>
  );
};

/* ─── Card de tabela / painel com efeito em cores ─────────────────────── */

// Wrapper genérico dos contêineres de tabela — definido em components/ui/panel
// e reexportado aqui pra não duplicar (usado por Listagem, Aprovações, etc.).
export { TableCard } from "../../../components/ui/panel";

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

/** Tile de estatística — mesmo vocabulário visual do StatCardGrande do Dashboard:
 *  brilho difuso no canto, fio luminoso no topo, ícone com drop-shadow e leve
 *  elevação no hover. `accent` é um hex. */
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

/* ─── Badge de status do veículo ───────────────────────────────────────── */

const STATUS_CFG: Record<VeiculoStatus, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
  EM_MANUTENCAO: { label: "Em Manutenção", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

export const VeiculoStatusBadge: React.FC<{ status: VeiculoStatus }> = ({ status }) => {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.ATIVO;
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Placa no estilo Mercosul (só apresentação do valor cadastrado) ───── */

const PLACA_TAMANHO = {
  sm: { faixa: "px-1.5 text-[5px] tracking-[0.25em]", texto: "px-1.5 text-[11px] tracking-[0.08em]", borda: "border rounded" },
  md: { faixa: "px-2 text-[6px] tracking-[0.28em]", texto: "px-2 text-sm tracking-[0.1em]", borda: "border-[1.5px] rounded-md" },
  lg: { faixa: "px-3 py-0.5 text-[8px] tracking-[0.3em]", texto: "px-3 py-0.5 text-xl tracking-[0.12em]", borda: "border-2 rounded-md" },
} as const;

export const PlacaVeiculo: React.FC<{ valor: string; tamanho?: keyof typeof PLACA_TAMANHO; className?: string }> = ({ valor, tamanho = "md", className }) => {
  const t = PLACA_TAMANHO[tamanho];
  return (
    <span aria-label={`Placa ${valor}`} className={`inline-flex shrink-0 flex-col overflow-hidden border-neutral-300 bg-white text-center shadow-[0_6px_18px_-8px_rgba(0,0,0,0.6)] ${t.borda} ${className ?? ""}`}>
      <span aria-hidden="true" className={`bg-[#003399] font-bold uppercase leading-[1.6] text-white ${t.faixa}`}>Brasil</span>
      <span className={`whitespace-nowrap font-mono font-bold leading-tight text-neutral-900 ${t.texto}`}>{valor}</span>
    </span>
  );
};

/* ─── Modal de motivo (bloqueio / suspensão / reprovação) ──────────────── */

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
