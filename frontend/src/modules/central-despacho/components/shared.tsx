import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown, Info } from "lucide-react";
import { cn } from "../../../lib/utils";
import { AplicabilidadeCategorias, MetodoDistribuicao, METODOS } from "../../../services/central-despacho-mock.service";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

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

export const CentralDespachoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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
    <div className="flex items-start gap-2 text-neutral-500">
      <span className={`mt-0.5 shrink-0 ${accent}`}>{icon}</span>
      <p className="min-w-0 text-[10px] uppercase leading-tight tracking-[0.08em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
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
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${METODO_CFG[metodo]}`}>{METODOS.find((m) => m.value === metodo)?.label ?? metodo}</span>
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

export const ToggleField: React.FC<{ titulo: string; descricao?: string; ativo: boolean; onChange: (v: boolean) => void }> = ({ titulo, descricao, ativo, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div>
      <p className="text-sm font-semibold text-white">{titulo}</p>
      {descricao && <p className="text-xs text-neutral-500">{descricao}</p>}
    </div>
    <Toggle ativo={ativo} onChange={onChange} />
  </div>
);

/* ─── Categorias Aplicáveis (todas / específicas, com seletor expansível) ── */

export const CategoriasAplicaveisField: React.FC<{
  value: AplicabilidadeCategorias;
  onChange: (v: AplicabilidadeCategorias) => void;
  categorias: { id: string; name: string }[];
  error?: string;
}> = ({ value, onChange, categorias, error }) => {
  const [aberto, setAberto] = useState(false);

  const selecionadas = categorias.filter((c) => value.categoriaIds.includes(c.id));
  const toggleCategoria = (id: string) => {
    onChange({ ...value, categoriaIds: value.categoriaIds.includes(id) ? value.categoriaIds.filter((c) => c !== id) : [...value.categoriaIds, id] });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categorias Aplicáveis</p>

      <div className="space-y-2">
        <label className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950/60 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
          <input type="radio" checked={value.tipo === "TODAS"} onChange={() => onChange({ ...value, tipo: "TODAS" })} className="h-4 w-4 border-neutral-600 bg-neutral-800 text-blue-500" />
          Aplicar para Todas as Categorias
        </label>
        <label className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950/60 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
          <input type="radio" checked={value.tipo === "ESPECIFICAS"} onChange={() => onChange({ ...value, tipo: "ESPECIFICAS" })} className="h-4 w-4 border-neutral-600 bg-neutral-800 text-blue-500" />
          Aplicar para Categorias Específicas
        </label>
      </div>

      {value.tipo === "TODAS" && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-800/40 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-300">
          <Info size={14} className="mt-0.5 shrink-0" />
          Esta configuração será aplicada para todas as categorias da cidade, incluindo categorias futuras.
        </div>
      )}

      {value.tipo === "ESPECIFICAS" && (
        <div className="overflow-hidden rounded-lg border border-neutral-700 bg-neutral-950/60">
          <button type="button" onClick={() => setAberto((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">
            Selecionar Categorias
            <ChevronDown size={16} className={cn("transition-transform", aberto && "rotate-180")} />
          </button>

          {aberto && (
            <div className="grid gap-2 border-t border-neutral-800 p-4 sm:grid-cols-2">
              {categorias.length === 0 ? (
                <p className="text-sm text-neutral-500 sm:col-span-2">Nenhuma categoria cadastrada.</p>
              ) : (
                categorias.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
                    <input type="checkbox" checked={value.categoriaIds.includes(cat.id)} onChange={() => toggleCategoria(cat.id)} className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-blue-500" />
                    {cat.name}
                  </label>
                ))
              )}
            </div>
          )}

          {error && <p className="border-t border-neutral-800 px-4 py-2.5 text-xs text-red-400">{error}</p>}

          {selecionadas.length > 0 && (
            <div className="border-t border-neutral-800 p-4">
              <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Categorias Selecionadas: {selecionadas.length}</p>
              <div className="flex flex-wrap gap-2">
                {selecionadas.map((cat) => (
                  <span key={cat.id} className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">🏷 {cat.name}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
