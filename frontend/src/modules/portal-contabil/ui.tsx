import React from "react";

export const brl = (n: number | null | undefined) =>
  (Number(n ?? 0)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const PageTitle: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-xl font-bold text-white">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
    </div>
    {actions}
  </div>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>{children}</section>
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
  OPEN: "bg-blue-500/15 text-blue-300", IN_PROGRESS: "bg-amber-500/15 text-amber-300",
  WAITING_FRANCHISE: "bg-amber-500/15 text-amber-300", ANSWERED: "bg-emerald-500/15 text-emerald-300",
  COMPLETED: "bg-neutral-700/40 text-neutral-300", CANCELLED: "bg-neutral-700/40 text-neutral-500",
  DISPONIVEL: "bg-emerald-500/15 text-emerald-300", PROCESSANDO: "bg-amber-500/15 text-amber-300",
  PENDENTE: "bg-blue-500/15 text-blue-300", ERRO: "bg-red-500/15 text-red-300",
  ABERTO: "bg-blue-500/15 text-blue-300", FECHADO: "bg-neutral-700/40 text-neutral-300",
};
export const Badge: React.FC<{ children: string }> = ({ children }) => (
  <span className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${STATUS_COR[children] ?? "bg-neutral-700/40 text-neutral-300"}`}>{children}</span>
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
