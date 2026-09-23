import React, { useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ArrowLeft, PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift, Building2,
  Search, ChevronLeft, ChevronRight, type LucideIcon,
} from "lucide-react";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CardGlow } from "../../../components/ui/card-glow";
import { ServicoStatus, Servico, servicosPersonalizadosService } from "../../../services/servicos-personalizados-mock.service";
import { useCarregamento } from "../../../hooks/useCarregamento";
export { exportarCsv } from "../../../utils/csv-export.util";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/servicos-personalizados", end: true },
  { label: "Serviços", to: "/servicos-personalizados/servicos" },
  { label: "Categorias", to: "/servicos-personalizados/categorias" },
  { label: "Templates", to: "/servicos-personalizados/templates" },
  { label: "Precificação", to: "/servicos-personalizados/precificacao" },
  { label: "Compatibilidades", to: "/servicos-personalizados/compatibilidades" },
  { label: "Elegibilidade", to: "/servicos-personalizados/elegibilidade" },
  { label: "Distribuição Financeira", to: "/servicos-personalizados/distribuicao-financeira" },
  { label: "Regras Operacionais", to: "/servicos-personalizados/regras-operacionais" },
  { label: "Disponibilidade Geográfica", to: "/servicos-personalizados/disponibilidade-geografica" },
  { label: "Relatórios", to: "/servicos-personalizados/relatorios" },
  { label: "Auditoria", to: "/servicos-personalizados/auditoria" },
];

export const ServicosTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 print:hidden">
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

export const ServicosPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Gift size={22} className="text-[#0055FF]" /> {title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, description, actions, children, className }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    {(title || actions) && (
      <div className="flex items-start justify-between gap-3">
        <div>
          {title && <h2 className="text-lg font-semibold text-white">{title}</h2>}
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
    )}
    <div className={title || actions ? "mt-3.5" : ""}>{children}</div>
  </section>
);

/* ─── Seletor "Selecione o Serviço" — Missão Enterprise Gold Final (achado J):
   antes, ServicoConfigShell/Distribuição Financeira buscavam TODOS os
   serviços do tenant e renderizavam cada um como botão numa grade plana —
   com dezenas de milhares de registros, isso trava o navegador (payload
   gigante + milhares de nós DOM). Busca server-side real (debounced) +
   paginação real (LIMIT/OFFSET no Postgres, GET /custom-services/search) —
   nunca mais que `pageSize` itens no DOM de uma vez, independente do volume
   total. Componente único compartilhado pelos dois lugares que tinham essa
   MESMA grade duplicada (ServicoConfigShell.tsx e distribuicao-financeira/
   index.tsx). ─────────────────────────────────────────────────────────── */

const SELETOR_PAGE_SIZE = 24;
const SELETOR_DEBOUNCE_MS = 350;

export const ServicoSeletorPaginado: React.FC<{
  tenantId?: string;
  selectedId: string;
  onSelect: (servico: Servico) => void;
}> = ({ tenantId, selectedId, onSelect }) => {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [results, setResults] = useState<Servico[]>([]);
  const [total, setTotal] = useState(0);
  const autoSelecionouRef = useRef(false);

  // Troca de busca sempre volta pra 1ª página — resultado da página 3 de uma
  // busca anterior não faz sentido pro filtro novo (ajuste no próprio render).
  const [queryPaginada, setQueryPaginada] = useState(query);
  if (queryPaginada !== query) {
    setQueryPaginada(query);
    setPage(0);
  }

  // O loader roda via useEffectEvent, então enxerga sempre o `onSelect`/`selectedId`
  // mais recentes sem precisar de ref espelhada no render.
  const { loading } = useCarregamento(async (ativo) => {
    if (query) {
      await new Promise((r) => setTimeout(r, SELETOR_DEBOUNCE_MS));
      if (!ativo()) return; // digitou de novo antes do debounce — nem dispara a busca
    }
    const { data, total: t } = await servicosPersonalizadosService.search(tenantId, { q: query, limit: SELETOR_PAGE_SIZE, offset: page * SELETOR_PAGE_SIZE });
    if (!ativo()) return;
    setResults(data);
    setTotal(t);
    // Seleção padrão (1ª carga, sem busca/página ainda escolhida) — só
    // uma vez, pra não sobrescrever a escolha do operador depois.
    if (!autoSelecionouRef.current && !selectedId && data[0]) {
      autoSelecionouRef.current = true;
      onSelect(data[0]);
    }
  }, [tenantId, query, page]);

  const totalPaginas = Math.max(1, Math.ceil(total / SELETOR_PAGE_SIZE));

  return (
    <SectionCard title="Selecione o Serviço" description={total > 0 ? `${total} serviço${total === 1 ? "" : "s"} cadastrado${total === 1 ? "" : "s"}` : undefined}>
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2">
        <Search size={15} className="text-neutral-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar serviço por nome..."
          className="w-full bg-transparent text-sm text-white placeholder:text-neutral-500 focus:outline-none"
        />
      </div>

      {loading ? (
        <p className="py-4 text-center text-sm text-neutral-500">Buscando...</p>
      ) : results.length === 0 ? (
        <p className="py-4 text-center text-sm text-neutral-500">{query ? `Nenhum serviço encontrado para "${query}".` : "Nenhum serviço cadastrado."}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {results.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelect(s)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${selectedId === s.id ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}
              >
                <span style={{ color: s.cor }}><ServicoIcon name={s.icone} size={16} /></span> {s.nome}
              </button>
            ))}
          </div>

          {totalPaginas > 1 && (
            <div className="mt-3 flex items-center justify-between border-t border-neutral-800 pt-3 text-xs text-neutral-400">
              <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2.5 py-1.5 font-semibold text-neutral-300 transition hover:border-neutral-600 disabled:cursor-not-allowed disabled:opacity-40">
                <ChevronLeft size={14} /> Anterior
              </button>
              <span>Página {page + 1} de {totalPaginas}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPaginas - 1, p + 1))} disabled={page >= totalPaginas - 1} className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2.5 py-1.5 font-semibold text-neutral-300 transition hover:border-neutral-600 disabled:cursor-not-allowed disabled:opacity-40">
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
};

/* ─── Card de gráfico — mesmo chrome premium do CategoriaBreakdown/dashboard-
   corporativo: fundo em gradiente, CardGlow (mesh de canto + fio no topo) e
   sombra tingida na cor de acento. Usado para envolver os rankings do
   Dashboard, deixando-os no mesmo padrão visual dos StatTiles. ─────────── */

export const ChartCard: React.FC<{
  title: string;
  description?: string;
  accent: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, accent, actions, children }) => (
  <section
    className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5"
    style={{ boxShadow: `0 16px 40px -26px ${accent}66` }}
  >
    <CardGlow accent={accent} />
    <div className="relative">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  </section>
);

/* ─── Faixa-resumo de 3 tiles acima de um ranking — mesmo padrão usado no
   TimeSeriesPanel/CategoriaBreakdown do Dashboard Corporativo. ─────────── */

export const RankingResumo: React.FC<{
  itens: { label: string; value: React.ReactNode; sub?: React.ReactNode; color: string }[];
}> = ({ itens }) => (
  <div className="mb-4 grid grid-cols-3 gap-3">
    {itens.map((c) => (
      <div key={c.label} className="group relative min-w-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2.5 transition-colors hover:border-neutral-700">
        <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: c.color }} />
        <span className="pointer-events-none absolute -right-4 -top-5 h-12 w-12 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-45" style={{ background: c.color }} />
        <p className="relative truncate text-[10px] uppercase tracking-[0.1em] text-neutral-500">{c.label}</p>
        <p className="relative mt-0.5 truncate text-sm font-bold text-white">{c.value}</p>
        {c.sub && <p className="relative truncate text-[10px] text-neutral-600">{c.sub}</p>}
      </div>
    ))}
  </div>
);

/* ─── Tile de estatística — acento colorido, brilho difuso no hover ─────── */

export const StatTile: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  accent?: string;
}> = ({ icon, label, value, sub, accent = "#0055FF" }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 px-4 py-4 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    {/* brilho difuso no canto — ganha intensidade no hover */}
    <div
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    {/* fio luminoso no topo */}
    <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

    <div className="relative flex items-center gap-2 text-neutral-500">
      <span
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
        style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="min-w-0 truncate text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="relative mt-1.5 break-words text-lg font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 truncate text-[10px] text-neutral-500">{sub}</p>}
  </div>
);

/* ─── Toggle switch ─────────────────────────────────────────────────────── */

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; description?: string; disabled?: boolean }> = ({ checked, onChange, label, description, disabled }) => (
  <label className={`flex items-start justify-between gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
    {(label || description) && (
      <span className="space-y-0.5">
        {label && <span className="block text-sm font-medium text-neutral-200">{label}</span>}
        {description && <span className="block text-xs text-neutral-500">{description}</span>}
      </span>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[#0055FF]" : "bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? "translate-x-5" : ""}`} />
    </button>
  </label>
);

/* ─── Badge de status ───────────────────────────────────────────────────── */

const STATUS_CFG: Record<ServicoStatus, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  ARQUIVADO: { label: "Arquivado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};
export const StatusBadge: React.FC<{ status: ServicoStatus }> = ({ status }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[status].cls}`}>{STATUS_CFG[status].label}</span>
);

/* ─── Ícones de serviço ─────────────────────────────────────────────────── */

const ICON_MAP: Record<string, LucideIcon> = {
  PawPrint, Wifi, Snowflake, BatteryCharging, Luggage, ShoppingCart, ShoppingBasket,
  MapPin, Baby, Crown, Languages, Briefcase, Bike, Accessibility, Sparkles, Gift,
};
export const ServicoIcon: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size = 18, className }) => {
  const Icon = ICON_MAP[name] ?? Gift;
  return <Icon size={size} className={className} />;
};

/* ─── Guarda de franquia ────────────────────────────────────────────────── */
// A Matriz apenas supervisiona; a criação/edição exige uma franquia selecionada.
// Reutilizado pelas telas de configuração para orientar o operador da Matriz.

export const FranquiaGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const rede = useRedeVisao();
  if (rede.isMaster && !rede.tenantId) {
    return (
      <div className="rounded-xl border border-amber-800/40 bg-amber-500/5 p-6 text-center">
        <Building2 className="mx-auto mb-2 text-amber-400" size={28} />
        <p className="text-sm font-semibold text-amber-200">Modo Matriz — visão consolidada</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-amber-200/70">
          A Matriz supervisiona e audita a rede. Para <strong>criar ou editar</strong> serviços, selecione uma franquia
          específica em <em>“Visualização da Rede”</em> acima.
        </p>
      </div>
    );
  }
  return <>{children}</>;
};

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// exportarCsv agora vem de utils/csv-export.util.ts (Gate Enterprise Gold
// Definitivo — correção da causa raiz, era duplicada em 15 módulos).
