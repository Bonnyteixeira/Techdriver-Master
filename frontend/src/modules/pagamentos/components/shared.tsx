import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { PaymentStatus } from "../../../services/payments.service";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { CardGlow } from "../../../components/ui/card-glow";
export { exportarCsv } from "../../../utils/csv-export.util";

const SECTION_ACCENT_DEFAULT = "#0055FF";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/pagamentos", end: true },
  { label: "Transações", to: "/pagamentos/transacoes" },
  { label: "PIX", to: "/pagamentos/pix" },
  { label: "Cartões", to: "/pagamentos/cartoes" },
  { label: "Boletos", to: "/pagamentos/boletos" },
  { label: "Reembolsos", to: "/pagamentos/reembolsos" },
  { label: "Falhas e Pendências", to: "/pagamentos/falhas" },
  { label: "Conciliação", to: "/pagamentos/conciliacao" },
  { label: "Logs de Transações", to: "/pagamentos/logs" },
  { label: "Configurações", to: "/pagamentos/configuracoes" },
];

export const PagamentosTopNav: React.FC = () => (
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

export const PagamentosPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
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

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; helpKey?: string; /** Liga o efeito em cores (CardGlow). Hex ou `true` = azul do módulo. */ accent?: string | boolean }> = ({ title, description, actions, children, helpKey, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? SECTION_ACCENT_DEFAULT : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative flex items-start justify-between gap-3">
        <div>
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

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; helpKey?: string }> = ({ icon, label, value, accent = SECTION_ACCENT_DEFAULT, helpKey }) => (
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
      <p className="flex items-center gap-1 text-[11px] uppercase leading-tight tracking-[0.1em]">
        {label}
        {helpKey && <GlobalHelp helpKey={helpKey} />}
      </p>
    </div>
    <p className="relative mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Badges de status ──────────────────────────────────────────────────── */

function Badge({ label, cls }: { label: string; cls: string }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

const PAGAMENTO_CFG: Record<PaymentStatus, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  PROCESSANDO: { label: "Processando", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  APROVADO: { label: "Aprovada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  RECUSADO: { label: "Falhou", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  ESTORNADO: { label: "Estornada", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CANCELADO: { label: "Cancelada", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
};
export const PagamentoStatusBadge: React.FC<{ status: PaymentStatus }> = ({ status }) => {
  const cfg = PAGAMENTO_CFG[status] ?? PAGAMENTO_CFG.PENDENTE;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

export type StatusPix = "AGUARDANDO" | "PAGO" | "EXPIRADO" | "CANCELADO";
const PIX_CFG: Record<StatusPix, { label: string; cls: string }> = {
  AGUARDANDO: { label: "Aguardando", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  PAGO: { label: "Pago", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  EXPIRADO: { label: "Expirado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
};
export const PixStatusBadge: React.FC<{ status: StatusPix }> = ({ status }) => {
  const cfg = PIX_CFG[status];
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

/** PIX não tem fila própria no backend — status é derivado do Payment real (status + idade). */
export function derivarStatusPix(status: PaymentStatus, createdAt: string, expiracaoMinutos = 30): StatusPix {
  if (status === "APROVADO") return "PAGO";
  if (status === "CANCELADO" || status === "RECUSADO" || status === "ESTORNADO") return "CANCELADO";
  const idadeMin = (Date.now() - new Date(createdAt).getTime()) / 60000;
  return idadeMin > expiracaoMinutos ? "EXPIRADO" : "AGUARDANDO";
}

const BOLETO_CFG: Record<string, { label: string; cls: string }> = {
  EMITIDO: { label: "Emitido", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  PAGO: { label: "Pago", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  VENCIDO: { label: "Vencido", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
};
export const BoletoStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = BOLETO_CFG[status] ?? BOLETO_CFG.EMITIDO;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

export const METODO_LABEL: Record<string, string> = {
  CARTAO_CREDITO: "Cartão de Crédito", CARTAO_DEBITO: "Cartão de Débito", PIX: "PIX", DINHEIRO: "Dinheiro", CARTEIRA: "Carteira Digital", BOLETO: "Boleto",
};

/** Falhas e Pendências: mensagem descritiva derivada do status real (não há campo de erro textual no Payment). */
export function erroDescricao(status: PaymentStatus): string {
  if (status === "RECUSADO") return "Pagamento recusado pelo gateway";
  if (status === "CANCELADO") return "Transação cancelada";
  if (status === "PENDENTE") return "Aguardando confirmação do gateway";
  return "—";
}

/* ─── Modal de motivo (reembolso) ───────────────────────────────────────── */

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
// Achado real (Gate Enterprise Gold Definitivo): esta cópia local nunca
// neutralizava CSV/Formula Injection (só escapava aspas). Substituída pela
// função raiz única (utils/csv-export.util.ts).
