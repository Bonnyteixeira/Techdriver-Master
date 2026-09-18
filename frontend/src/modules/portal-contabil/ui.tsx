import React from "react";
import { Calculator } from "lucide-react";
import { CardGlow } from "../../components/ui/card-glow";

const ACCENT = "#3C82FF";

export const brl = (n: number | null | undefined) =>
  (Number(n ?? 0)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const PageTitle: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div className="flex items-start gap-3">
      <span
        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
      >
        <Calculator size={20} />
      </span>
      <div>
        <h1 className="text-xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
      </div>
    </div>
    {actions}
  </div>
);

/** `accent` liga o efeito em cores (CardGlow). Hex ou `true` = azul do módulo. */
export const Card: React.FC<{ children: React.ReactNode; className?: string; accent?: string | boolean }> = ({ children, className, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"} ${className ?? ""}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative">{children}</div>
    </section>
  );
};

/** Tile compacto de estatística — mesmo vocabulário visual do StatCardGrande do Dashboard Corporativo. */
export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = ACCENT }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    <span
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    <div className="relative flex items-center gap-2 text-neutral-500">
      <span className="shrink-0 transition-transform duration-200 group-hover:scale-110" style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="relative mt-1 break-words text-lg font-bold leading-snug text-white">{value}</p>
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-xl border border-dashed border-neutral-800 bg-neutral-900/40 p-8 text-center text-sm text-neutral-500">{children}</div>
);

export const Loading: React.FC = () => (
  <div className="flex justify-center p-10"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-600/30 border-t-blue-600" /></div>
);

export const ErrorBox: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">{children}</div>
);

const STATUS_COR: Record<string, string> = {
  OPEN: "border-blue-800/40 bg-blue-500/10 text-blue-300", IN_PROGRESS: "border-amber-800/40 bg-amber-500/10 text-amber-300",
  WAITING_FRANCHISE: "border-amber-800/40 bg-amber-500/10 text-amber-300", ANSWERED: "border-emerald-800/40 bg-emerald-500/10 text-emerald-300",
  COMPLETED: "border-neutral-700 bg-neutral-800 text-neutral-300", CANCELLED: "border-neutral-700 bg-neutral-800 text-neutral-500",
  DISPONIVEL: "border-emerald-800/40 bg-emerald-500/10 text-emerald-300", PROCESSANDO: "border-amber-800/40 bg-amber-500/10 text-amber-300",
  PENDENTE: "border-blue-800/40 bg-blue-500/10 text-blue-300", ERRO: "border-red-800/40 bg-red-500/10 text-red-300",
  ABERTO: "border-blue-800/40 bg-blue-500/10 text-blue-300", FECHADO: "border-neutral-700 bg-neutral-800 text-neutral-300",
};
export const Badge: React.FC<{ children: string }> = ({ children }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${STATUS_COR[children] ?? "border-neutral-700 bg-neutral-800 text-neutral-300"}`}>{children}</span>
);

export function baixarDataUrl(dataUrl: string, nome: string) {
  const a = document.createElement("a");
  a.href = dataUrl; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
}

// GATE 7.2 · §7 — quando não há franquia selecionada / autorizada
export const SemFranquia: React.FC = () => (
  <Empty>
    Nenhuma franquia autorizada para o seu usuário neste escritório.<br />
    Quando uma franquia convidar o seu escritório e o convite for aceito, ela aparece aqui.
  </Empty>
);
