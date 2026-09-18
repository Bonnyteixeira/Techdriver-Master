import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock, Radar } from "lucide-react";
import { cn } from "../../../lib/utils";
import { CardGlow } from "../../../components/ui/card-glow";
import { MetodoDistribuicao, METODOS } from "../../../services/central-despacho-mock.service";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/** Azul do módulo — acento padrão do "efeito em cores". */
export const ACCENT = "#3C82FF";

/**
 * Cor (hex) de cada método de distribuição — usada nos badges e no novo modelo
 * de gráficos. A identidade nunca é só a cor: sempre acompanha o rótulo.
 */
export const METODO_COR: Record<MetodoDistribuicao, string> = {
  OFERTA_ABERTA: "#00C896",
  PROXIMIDADE: "#38BDF8",
  FILA_ROTATIVA: "#A855F7",
  FAVORITO: "#F59E0B",
  ESPECIFICO: "#EC4899",
  INTELIGENTE: "#9CA3AF",
};

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-despacho", end: true },
  { label: "Métodos de Distribuição", to: "/central-despacho/metodos" },
  { label: "Regras por Categoria", to: "/central-despacho/categorias" },
  { label: "Raio de Atendimento", to: "/central-despacho/raio" },
  { label: "Exceções Operacionais", to: "/central-despacho/excecoes" },
  { label: "Modelos Operacionais", to: "/central-despacho/modelos" },
  { label: "Configurações Gerais", to: "/central-despacho/configuracoes" },
];

export const CentralDespachoTopNav: React.FC = () => (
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

export const CentralDespachoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, back, actions, icon }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl items-start gap-3">
        <span
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
        >
          {icon ?? <Radar size={20} />}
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

/* ─── Badge de método de distribuição ────────────────────────────────────── */

const METODO_CFG: Record<MetodoDistribuicao, string> = {
  OFERTA_ABERTA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  PROXIMIDADE: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  FILA_ROTATIVA: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  FAVORITO: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  ESPECIFICO: "text-pink-300 bg-pink-500/10 border-pink-800/40",
  INTELIGENTE: "text-neutral-300 bg-neutral-800 border-neutral-700",
};

export const MetodoBadge: React.FC<{ metodo: MetodoDistribuicao }> = ({ metodo }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${METODO_CFG[metodo]}`}>
    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: METODO_COR[metodo], boxShadow: `0 0 6px ${METODO_COR[metodo]}` }} />
    {METODOS.find((m) => m.value === metodo)?.label ?? metodo}
  </span>
);

/* ─── Campo de alternância (checkbox com rótulo + descrição) ─────────────── */

export const Toggle: React.FC<{ ativo: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({ ativo, onChange, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onChange(!ativo)}
    className={`relative h-6 w-12 shrink-0 rounded-full border transition-all disabled:opacity-40 ${ativo ? "border-[#0047DD] bg-[#0055FF]" : "border-neutral-600 bg-neutral-700"}`}
  >
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ativo ? "left-6" : "left-0.5"}`} />
  </button>
);

export const ToggleField: React.FC<{ titulo: string; descricao?: string; ativo: boolean; onChange: (v: boolean) => void; disabled?: boolean; notaBloqueio?: string }> = ({ titulo, descricao, ativo, onChange, disabled, notaBloqueio }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div>
      <p className="text-sm font-semibold text-white">{titulo}</p>
      {descricao && <p className="text-xs text-neutral-500">{descricao}</p>}
      {disabled && notaBloqueio && <p className="mt-1 flex items-center gap-1 text-xs text-amber-400/90"><Lock size={11} /> {notaBloqueio}</p>}
    </div>
    <Toggle ativo={ativo} onChange={onChange} disabled={disabled} />
  </div>
);
