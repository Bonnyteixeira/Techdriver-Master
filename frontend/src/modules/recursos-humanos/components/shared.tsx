import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { StatusFuncionario, StatusAcesso, TipoVinculo } from "../../../services/recursos-humanos-mock.service";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { CardGlow } from "../../../components/ui/card-glow";
export { exportarCsv } from "../../../utils/csv-export.util";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/recursos-humanos", end: true },
  { label: "Departamentos", to: "/recursos-humanos/departamentos" },
  { label: "Funções e Cargos", to: "/recursos-humanos/funcoes-cargos" },
  { label: "Funcionários", to: "/recursos-humanos/funcionarios" },
  { label: "Organograma", to: "/recursos-humanos/organograma" },
  { label: "Permissões", to: "/recursos-humanos/permissoes" },
  { label: "Controle de Acessos", to: "/recursos-humanos/controle-acessos" },
  { label: "Auditoria", to: "/recursos-humanos/auditoria" },
  { label: "Configurações", to: "/recursos-humanos/configuracoes" },
];

export const RHTopNav: React.FC = () => (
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

export const RHPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

/**
 * `accent` (hex) liga o "efeito em cores" do Dashboard Corporativo — gradiente
 * de fundo + CardGlow (fio luminoso no topo, mesh de canto, anel interno). Sem
 * `accent` o card fica neutro, como nos formulários.
 */
export const SectionCard: React.FC<{ title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; helpKey?: string; accent?: string; secondary?: string; icon?: React.ReactNode; flush?: boolean }> = ({ title, description, actions, children, className, helpKey, accent, secondary, icon, flush }) => (
  <section
    className={`relative overflow-hidden rounded-xl border ${flush ? "" : "p-4"} ${accent ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"} ${className ?? ""}`}
    style={accent ? { boxShadow: `0 18px 44px -30px ${accent}88` } : undefined}
  >
    {accent && <CardGlow accent={accent} secondary={secondary} />}
    <div className={`relative flex items-start justify-between gap-3 ${flush ? "px-4 pt-4" : ""}`}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && accent && (
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${accent}1A`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}33, 0 0 14px -4px ${accent}` }}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="flex min-w-0 items-center gap-1.5 break-words text-lg font-semibold text-white">
            {title}
            {helpKey && <GlobalHelp helpKey={helpKey} />}
          </h2>
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
      </div>
      {actions}
    </div>
    <div className="relative mt-3.5">{children}</div>
  </section>
);

/* ─── Paleta, avatar e barra de progresso ───────────────────────────────── */

/** Paleta categórica do módulo (mesma ordem do Dashboard) — nunca ciclada às cegas: use `corDoIndice`. */
export const RH_PALETA = ["#3C82FF", "#A855F7", "#22C55E", "#F59E0B", "#EC4899", "#38BDF8", "#F97316", "#14B8A6"];
export const corDoIndice = (i: number) => RH_PALETA[i % RH_PALETA.length];

/** Cor estável derivada de um texto (nome) — o mesmo funcionário tem sempre a mesma cor. */
export function corDoTexto(texto: string): string {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
  return RH_PALETA[h % RH_PALETA.length];
}

/** Cor por nível hierárquico (Funções e Cargos / Organograma). */
export const COR_NIVEL: Record<string, string> = {
  Diretoria: "#EC4899", "Gerência": "#A855F7", "Supervisão": "#3C82FF", Operacional: "#22C55E", "Estagiário": "#F59E0B",
};

export const Avatar: React.FC<{ nome: string; foto?: string | null; size?: number }> = ({ nome, foto, size = 32 }) => {
  const cor = corDoTexto(nome);
  const iniciais = nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
  if (foto) {
    return <img src={foto} alt={nome} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, boxShadow: `0 0 0 2px ${cor}55` }} />;
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, fontSize: size * 0.36, color: cor, background: `linear-gradient(135deg, ${cor}33, ${cor}12)`, boxShadow: `inset 0 0 0 1px ${cor}55, 0 0 12px -4px ${cor}` }}
    >
      {iniciais}
    </span>
  );
};

export const BarraProgresso: React.FC<{ valor: number; max: number; cor?: string; className?: string }> = ({ valor, max, cor = "#3C82FF", className }) => {
  const pct = max > 0 ? Math.min(100, (valor / max) * 100) : 0;
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-neutral-800/80 ${className ?? ""}`}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%`, background: `linear-gradient(90deg, ${cor}88, ${cor})`, boxShadow: pct > 0 ? `0 0 10px ${cor}66` : undefined }}
      />
    </div>
  );
};

/** Estado vazio/carregando padronizado das listas em cards. */
export const EstadoLista: React.FC<{ loading?: boolean; children?: React.ReactNode }> = ({ loading, children }) => (
  <div className="col-span-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-800 bg-neutral-950/40 py-12 text-sm text-neutral-500">
    {loading ? <span className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-700 border-t-[#3C82FF]" /> : children}
  </div>
);

/**
 * Estado de paginação de uma lista. Quando o CONJUNTO de itens muda (filtro,
 * troca de franquia) volta para a 1ª página; um simples recarregamento com os
 * mesmos ids (após editar/bloquear) mantém a página. A página também é limitada
 * ao total quando a lista encolhe (ex.: exclusão do último item da última página).
 */
export function usePaginacao<T extends { id: string }>(lista: T[], porPagina = 10) {
  const [pagina, setPagina] = React.useState(1);
  const [anterior, setAnterior] = React.useState(lista);
  if (anterior !== lista) {
    setAnterior(lista);
    const mudou = anterior.length !== lista.length || anterior.some((x, i) => x.id !== lista[i]?.id);
    if (mudou) setPagina(1);
  }
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const itens = lista.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina);
  return { itens, pagina: paginaAtual, setPagina, porPagina, totalItens: lista.length };
}

/** Paginação: "1–10 de 232" + anterior/próxima + números (com reticências). `solta` = fora de tabela (abaixo de grade de cards). */
export const Paginacao: React.FC<{ pagina: number; totalItens: number; porPagina: number; onChange: (p: number) => void; rotulo?: string; solta?: boolean }> = ({ pagina, totalItens, porPagina, onChange, rotulo = "itens", solta }) => {
  const totalPaginas = Math.max(1, Math.ceil(totalItens / porPagina));
  if (totalItens <= porPagina) return null;
  const ini = (pagina - 1) * porPagina + 1;
  const fim = Math.min(totalItens, pagina * porPagina);

  // Janela: 1 … (p-1) p (p+1) … N
  const numeros: (number | "…")[] = [];
  for (let p = 1; p <= totalPaginas; p++) {
    if (p === 1 || p === totalPaginas || Math.abs(p - pagina) <= 1) numeros.push(p);
    else if (numeros[numeros.length - 1] !== "…") numeros.push("…");
  }

  const btn = "flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold tabular-nums transition disabled:pointer-events-none disabled:opacity-40";
  const inativo = "border-neutral-700/80 bg-neutral-900/80 text-neutral-300 hover:border-[#3C82FF]/70 hover:bg-[#3C82FF]/10 hover:text-white";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${solta ? "rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-t border-neutral-800/80"}`}>
      <p className="text-xs text-neutral-500">
        <span className="font-semibold tabular-nums text-neutral-300">{ini}–{fim}</span> de <span className="font-semibold tabular-nums text-neutral-300">{totalItens}</span> {rotulo}
      </p>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => onChange(pagina - 1)} className={`${btn} ${inativo}`}><ChevronLeft size={14} /></button>
        {numeros.map((n, i) => n === "…" ? (
          <span key={`e${i}`} className="px-1 text-xs text-neutral-600">…</span>
        ) : (
          <button
            key={n}
            type="button"
            aria-current={n === pagina ? "page" : undefined}
            onClick={() => onChange(n)}
            className={`${btn} ${n === pagina ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_12px_-2px_#3C82FF]" : inativo}`}
          >
            {n}
          </button>
        ))}
        <button type="button" aria-label="Próxima página" disabled={pagina >= totalPaginas} onClick={() => onChange(pagina + 1)} className={`${btn} ${inativo}`}><ChevronRight size={14} /></button>
      </div>
    </div>
  );
};

/** Classes da tabela modernizada (cabeçalho translúcido, linhas com hover tingido). */
export const tabelaCls = {
  wrap: "overflow-x-auto border-t border-neutral-800/80",
  table: "min-w-full text-left text-sm",
  thead: "border-b border-neutral-800 bg-neutral-950/60 text-[11px] uppercase tracking-[0.14em] text-neutral-500",
  tr: "border-b border-neutral-800/70 last:border-0 transition-colors hover:bg-[#3C82FF]/[0.04]",
};

/** Botão-ícone de ação nas linhas/cards — hover na cor do contexto. */
// forwardRef: também é usado como filho de `DropdownMenuTrigger asChild` (Radix precisa da ref para ancorar o menu).
export const IconAction = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "blue" | "red" | "green" }>(({ tone = "blue", className, type = "button", ...rest }, ref) => {
  const hover = tone === "red" ? "hover:border-red-500/70 hover:bg-red-500/10 hover:text-red-300 hover:shadow-[0_0_12px_-3px_#EF4444]"
    : tone === "green" ? "hover:border-emerald-500/70 hover:bg-emerald-500/10 hover:text-emerald-300 hover:shadow-[0_0_12px_-3px_#22C55E]"
    : "hover:border-[#3C82FF]/70 hover:bg-[#3C82FF]/10 hover:text-white hover:shadow-[0_0_12px_-3px_#3C82FF]";
  return <button ref={ref} type={type} {...rest} className={`flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700/80 bg-neutral-900/80 text-neutral-300 transition disabled:opacity-50 ${hover} ${className ?? ""}`} />;
});
IconAction.displayName = "IconAction";

/* ─── Tile de estatística (mesmo efeito do StatCardGrande do Dashboard Corporativo) ── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string }> = ({ icon, label, value, sub, accent = "#3C82FF" }) => (
  <div
    className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-900 via-neutral-900 to-neutral-950 px-3 py-2 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700"
    style={{ boxShadow: `0 14px 32px -24px ${accent}aa` }}
  >
    {/* brilho difuso no canto — ganha intensidade no hover */}
    <div
      className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-55"
      style={{ background: accent }}
    />
    {/* fio luminoso no topo + base tingida */}
    <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-6 opacity-60" style={{ background: `linear-gradient(0deg, ${accent}14, transparent)` }} />

    <div className="relative flex items-center gap-2">
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-transform duration-200 group-hover:scale-110 [&>svg]:h-3.5 [&>svg]:w-3.5"
        style={{ backgroundColor: `${accent}1A`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}33`, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="min-w-0 truncate text-[10px] font-semibold uppercase leading-tight tracking-[0.12em] text-neutral-400">{label}</p>
    </div>
    <div className="relative mt-1 flex min-w-0 items-baseline gap-2">
      <p className="shrink-0 text-xl font-bold leading-none tabular-nums text-white">{value}</p>
      {sub && <p className="min-w-0 truncate text-[10px] text-neutral-500">{sub}</p>}
    </div>
  </div>
);

/* ─── Badges de status ──────────────────────────────────────────────────── */

const STATUS_FUNCIONARIO_CFG: Record<StatusFuncionario, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  AFASTADO: { label: "Afastado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};
export const StatusFuncionarioBadge: React.FC<{ status: StatusFuncionario }> = ({ status }) => {
  const cfg = STATUS_FUNCIONARIO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_ACESSO_CFG: Record<StatusAcesso, { label: string; cls: string }> = {
  CONVITE_ENVIADO: { label: "Convite Enviado", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  AGUARDANDO_PRIMEIRO_ACESSO: { label: "Aguardando 1º Acesso", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  INATIVO: { label: "Sem Acesso", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusAcessoBadge: React.FC<{ status: StatusAcesso }> = ({ status }) => {
  const cfg = STATUS_ACESSO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const TIPO_VINCULO_LABEL: Record<TipoVinculo, string> = {
  CLT: "CLT",
  PJ: "PJ",
  TERCEIRIZADO: "Terceirizado",
  ESTAGIO: "Estágio",
  TEMPORARIO: "Temporário",
};
export const TipoVinculoBadge: React.FC<{ tipo: TipoVinculo }> = ({ tipo }) => (
  <span className="inline-flex rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-xs font-semibold text-neutral-300">{TIPO_VINCULO_LABEL[tipo]}</span>
);

/* ─── Exportação / Importação CSV ───────────────────────────────────────── */
// exportarCsv agora vem de utils/csv-export.util.ts (Gate Enterprise Gold
// Definitivo — correção da causa raiz, era duplicada em 15 módulos).

function parseCsvLinha(linha: string): string[] {
  const campos: string[] = [];
  let atual = "";
  let dentroAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (dentroAspas && linha[i + 1] === '"') { atual += '"'; i++; }
      else dentroAspas = !dentroAspas;
    } else if (c === ";" && !dentroAspas) {
      campos.push(atual); atual = "";
    } else {
      atual += c;
    }
  }
  campos.push(atual);
  return campos;
}

export function importarCsv(texto: string): string[][] {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  return linhas.slice(1).map(parseCsvLinha);
}

export function lerArquivoTexto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, "utf-8");
  });
}
