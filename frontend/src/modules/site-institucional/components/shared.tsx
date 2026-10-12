import React from "react";
import { NavLink } from "react-router-dom";
import { AppWindow } from "lucide-react";
import { cn } from "../../../lib/utils";
import { CardGlow } from "../../../components/ui/card-glow";

/** Azul do módulo — mesmo acento da Central de Atendimento / Dashboard Corporativo. */
export const ACCENT = "#3C82FF";

/** Site institucional (porta de entrada do sistema) — mesmo env do botão "Voltar ao Site" do login. */
export const SITE_URL: string = import.meta.env.VITE_SITE_URL || "http://localhost:5174";

/** Papéis que acessam o módulo — exclusivo da Matriz (mesmo MASTER_ROLES do backend). */
export const SITE_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN"];

/** Endereço público de uma página do site (o site usa HashRouter). */
export const urlDaPagina = (rota: string) => `${SITE_URL}/#${rota}`;

export const btnSecundario = "inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:border-neutral-600 hover:bg-neutral-800 disabled:opacity-50";
export const btnPrimario = "inline-flex items-center gap-2 rounded-xl border border-[#0047DD] bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/site-institucional", end: true },
  { label: "Páginas", to: "/site-institucional/paginas" },
  { label: "Redes Sociais", to: "/site-institucional/redes-sociais" },
  { label: "Contato, Menu e Rodapé", to: "/site-institucional/contato-menu-rodape" },
  { label: "Biblioteca de Mídia", to: "/site-institucional/midia" },
  { label: "Leads", to: "/site-institucional/leads" },
  { label: "SEO", to: "/site-institucional/seo" },
  { label: "Publicação", to: "/site-institucional/publicacao" },
];

export const SiteTopNav: React.FC = () => (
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

export const SitePageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="flex max-w-2xl items-start gap-3">
      <span
        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
      >
        <AppWindow size={20} />
      </span>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, description, actions, children, className }) => (
  <section className={cn("relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-4", className)}>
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
