import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Headset, Phone, MessageCircle, ChevronLeft, ChevronRight, FlaskConical } from "lucide-react";
import { cn } from "../../../lib/utils";
import { CardGlow } from "../../../components/ui/card-glow";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { CanalAtendimento } from "../../../services/central-atendimento.service";
import { CorridaStatus } from "../../../services/corridas.service";
export { exportarCsv } from "../../../utils/csv-export.util";

/** Azul do módulo — acento padrão do "efeito em cores" (mesmo do Dashboard Corporativo). */
export const ACCENT = "#3C82FF";

/** Cor (hex) de cada canal de atendimento — badges e gráficos. A identidade
 *  nunca é só a cor: sempre acompanha o rótulo. */
export const CANAL_COR: Record<CanalAtendimento, string> = {
  TELEFONE: "#3C82FF",
  WHATSAPP: "#00C896",
};

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-atendimento", end: true },
  { label: "Nova Solicitação", to: "/central-atendimento/nova-solicitacao" },
  { label: "Corridas em Atendimento", to: "/central-atendimento/em-atendimento" },
  { label: "Corridas Agendadas", to: "/central-atendimento/agendadas" },
  { label: "Clientes Frequentes", to: "/central-atendimento/clientes-frequentes" },
  { label: "Histórico de Atendimentos", to: "/central-atendimento/historico" },
  { label: "Configurações", to: "/central-atendimento/configuracoes" },
];

export const CentralAtendimentoTopNav: React.FC = () => (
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

export const CentralAtendimentoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, back, actions, icon }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl items-start gap-3">
        <span
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
        >
          {icon ?? <Headset size={20} />}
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
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Liga o efeito em cores (CardGlow) — mesmo vocabulário visual do Dashboard
   *  Corporativo. Um hex ou `true` = azul do módulo. Desligado por padrão:
   *  telas de formulário ficam neutras, painéis/gráficos ligam explicitamente. */
  accent?: string | boolean;
  /** Segundo foco de cor (canto oposto do CardGlow). */
  secondary?: string;
  /** Ícone em chip colorido ao lado do título (só com `accent`). */
  icon?: React.ReactNode;
  /** Sem padding no corpo — para tabelas que encostam nas bordas do card. */
  flush?: boolean;
}> = ({ title, description, actions, children, className, accent = false, secondary, icon, flush }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT : null;
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-xl border",
        !flush && "p-4",
        cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900",
        className,
      )}
      style={cor ? { boxShadow: `0 18px 44px -30px ${cor}88` } : undefined}
    >
      {cor && <CardGlow accent={cor} secondary={secondary} />}
      <div className={cn("relative flex items-start justify-between gap-3", flush && "px-4 pt-4")}>
        <div className="flex min-w-0 items-start gap-2.5">
          {icon && cor && (
            <span
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: `${cor}1A`, color: cor, boxShadow: `inset 0 0 0 1px ${cor}33, 0 0 14px -4px ${cor}` }}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
      <div className="relative mt-3.5">{children}</div>
    </section>
  );
};

/* ─── Paleta, avatar, barra de progresso (mesmo vocabulário do RH) ─────── */

/** Paleta categórica do módulo — use `corDoIndice`/`corDoTexto`, nunca hex solto. */
export const PALETA = ["#3C82FF", "#A855F7", "#00C896", "#F59E0B", "#EC4899", "#38BDF8", "#F97316", "#14B8A6"];
export const corDoIndice = (i: number) => PALETA[i % PALETA.length];
/** Cor estável derivada de um texto — o mesmo cliente tem sempre a mesma cor. */
export function corDoTexto(texto: string): string {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
  return PALETA[h % PALETA.length];
}

export const Avatar: React.FC<{ nome: string; size?: number }> = ({ nome, size = 30 }) => {
  const cor = corDoTexto(nome);
  const iniciais = nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, fontSize: size * 0.36, color: cor, background: `linear-gradient(135deg, ${cor}33, ${cor}12)`, boxShadow: `inset 0 0 0 1px ${cor}55, 0 0 12px -4px ${cor}` }}
    >
      {iniciais}
    </span>
  );
};

export const BarraProgresso: React.FC<{ valor: number; max: number; cor?: string; className?: string }> = ({ valor, max, cor = ACCENT, className }) => {
  const pct = max > 0 ? Math.min(100, (valor / max) * 100) : 0;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-neutral-800/80", className)}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%`, background: `linear-gradient(90deg, ${cor}88, ${cor})`, boxShadow: pct > 0 ? `0 0 10px ${cor}66` : undefined }}
      />
    </div>
  );
};

/** Distribuição em barras horizontais com cor por linha — "gráfico" compacto dos painéis. */
export const DistribuicaoBarras: React.FC<{ linhas: { label: string; valor: number; cor: string; icon?: React.ReactNode }[]; /** [singular, plural] */ unidade?: [string, string]; vazio?: string }> = ({ linhas, unidade, vazio = "Sem dados." }) => {
  const total = linhas.reduce((a, l) => a + l.valor, 0);
  const max = Math.max(1, ...linhas.map((l) => l.valor));
  if (total === 0) return <p className="py-6 text-center text-sm text-neutral-500">{vazio}</p>;
  return (
    <div className="space-y-3">
      {linhas.map((l) => (
        <div key={l.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-neutral-300">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.cor, boxShadow: `0 0 8px ${l.cor}` }} />
              {l.icon}
              <span className="truncate">{l.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-white">
              {l.valor.toLocaleString("pt-BR")}{unidade && <span className="font-normal text-neutral-500"> {l.valor === 1 ? unidade[0] : unidade[1]}</span>}
              <span className="ml-1.5 font-normal text-neutral-500">· {((l.valor / total) * 100).toFixed(0)}%</span>
            </span>
          </div>
          <BarraProgresso valor={l.valor} max={max} cor={l.cor} />
        </div>
      ))}
    </div>
  );
};

/** Barra empilhada de uma linha só (participação), com legenda. */
export const BarraEmpilhada: React.FC<{ partes: { label: string; valor: number; cor: string }[] }> = ({ partes }) => {
  const total = partes.reduce((a, p) => a + p.valor, 0);
  return (
    <div className="space-y-2.5">
      <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-neutral-800/80">
        {total > 0 && partes.filter((p) => p.valor > 0).map((p) => (
          <div key={p.label} className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.valor / total) * 100}%`, background: `linear-gradient(90deg, ${p.cor}aa, ${p.cor})`, boxShadow: `0 0 10px ${p.cor}55` }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {partes.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5 text-neutral-400">
            <span className="h-2 w-2 rounded-full" style={{ background: p.cor }} />
            {p.label} <span className="font-semibold tabular-nums text-white">{p.valor.toLocaleString("pt-BR")}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

/* ─── Tabela, paginação, ações ──────────────────────────────────────────── */

/** Classes da tabela modernizada (cabeçalho translúcido, linhas com hover tingido). */
export const tabelaCls = {
  wrap: "overflow-x-auto border-t border-neutral-800/80",
  table: "min-w-full text-left text-sm",
  thead: "border-b border-neutral-800 bg-neutral-950/60 text-[11px] uppercase tracking-[0.14em] text-neutral-500 [&_th]:whitespace-nowrap",
  tr: "border-b border-neutral-800/70 last:border-0 transition-colors hover:bg-[#3C82FF]/[0.04]",
};

/** Linha de estado (carregando / vazio) dentro do tbody. */
export const LinhaEstado: React.FC<{ colSpan: number; loading?: boolean; children?: React.ReactNode }> = ({ colSpan, loading, children }) => (
  <tr>
    <td colSpan={colSpan} className="px-4 py-12 text-center text-sm text-neutral-500">
      {loading ? <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-neutral-700 border-t-[#3C82FF]" /> : children}
    </td>
  </tr>
);

/**
 * Paginação client-side. Quando o CONJUNTO de itens muda (filtro, franquia)
 * volta para a 1ª página; um recarregamento com os mesmos ids mantém a página.
 */
export function usePaginacao<T extends { id: string }>(lista: T[], porPagina = 10) {
  const [pagina, setPagina] = useState(1);
  const [anterior, setAnterior] = useState(lista);
  if (anterior !== lista) {
    setAnterior(lista);
    const mudou = anterior.length !== lista.length || anterior.some((x, i) => x.id !== lista[i]?.id);
    if (mudou) setPagina(1);
  }
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  return { itens: lista.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina), pagina: paginaAtual, setPagina, porPagina, totalItens: lista.length };
}

/** Paginação: "1–10 de 232" + anterior/próxima + números (com reticências). */
export const Paginacao: React.FC<{ pagina: number; totalItens: number; porPagina: number; onChange: (p: number) => void; rotulo?: string }> = ({ pagina, totalItens, porPagina, onChange, rotulo = "itens" }) => {
  const totalPaginas = Math.max(1, Math.ceil(totalItens / porPagina));
  if (totalItens <= porPagina) return null;
  const ini = (pagina - 1) * porPagina + 1;
  const fim = Math.min(totalItens, pagina * porPagina);
  const numeros: (number | "…")[] = [];
  for (let p = 1; p <= totalPaginas; p++) {
    if (p === 1 || p === totalPaginas || Math.abs(p - pagina) <= 1) numeros.push(p);
    else if (numeros[numeros.length - 1] !== "…") numeros.push("…");
  }
  const btn = "flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold tabular-nums transition disabled:pointer-events-none disabled:opacity-40";
  const inativo = "border-neutral-700/80 bg-neutral-900/80 text-neutral-300 hover:border-[#3C82FF]/70 hover:bg-[#3C82FF]/10 hover:text-white";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800/80 px-4 py-3">
      <p className="text-xs text-neutral-500">
        <span className="font-semibold tabular-nums text-neutral-300">{ini}–{fim}</span> de <span className="font-semibold tabular-nums text-neutral-300">{totalItens}</span> {rotulo}
      </p>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => onChange(pagina - 1)} className={`${btn} ${inativo}`}><ChevronLeft size={14} /></button>
        {numeros.map((n, i) => n === "…" ? (
          <span key={`e${i}`} className="px-1 text-xs text-neutral-600">…</span>
        ) : (
          <button key={n} type="button" aria-current={n === pagina ? "page" : undefined} onClick={() => onChange(n)} className={`${btn} ${n === pagina ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_12px_-2px_#3C82FF]" : inativo}`}>{n}</button>
        ))}
        <button type="button" aria-label="Próxima página" disabled={pagina >= totalPaginas} onClick={() => onChange(pagina + 1)} className={`${btn} ${inativo}`}><ChevronRight size={14} /></button>
      </div>
    </div>
  );
};

/** Botão-ícone de ação nas linhas — hover na cor do contexto. */
export const IconAction = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "blue" | "red" }>(({ tone = "blue", className, type = "button", ...rest }, ref) => {
  const hover = tone === "red"
    ? "hover:border-red-500/70 hover:bg-red-500/10 hover:text-red-300 hover:shadow-[0_0_12px_-3px_#EF4444]"
    : "hover:border-[#3C82FF]/70 hover:bg-[#3C82FF]/10 hover:text-white hover:shadow-[0_0_12px_-3px_#3C82FF]";
  return <button ref={ref} type={type} {...rest} className={cn("flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700/80 bg-neutral-900/80 text-neutral-300 transition disabled:pointer-events-none disabled:opacity-40", hover, className)} />;
});
IconAction.displayName = "IconAction";

/** Botões do cabeçalho das páginas (secundário e primário). */
export const btnSecundario = "inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:border-neutral-600 hover:bg-neutral-800";
export const btnPrimario = "inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF] disabled:opacity-50";

/** Selo exibido enquanto a tela usa dados de demonstração (ver demo-data.ts). */
export const DemoBadge: React.FC = () => (
  <div className="flex items-center gap-2.5 rounded-xl border border-amber-700/40 bg-amber-500/[0.07] px-4 py-2.5 text-xs text-amber-200">
    <FlaskConical size={15} className="shrink-0 text-amber-400" />
    <span><strong className="font-semibold">Dados de demonstração</strong> — layout para aprovação. Ações que gravam no sistema estão desabilitadas.</span>
  </div>
);

/* ─── Seletor de período — pílulas sempre numa única linha ─────────────── */

/** Pílulas de filtro (período, etc.) — SEMPRE em uma linha só (rola na
 *  horizontal em telas estreitas). Trilho sutil, pílula ativa com gradiente +
 *  brilho na cor de destaque, inativas acendem a borda no hover. */
export const PeriodoPills: React.FC<{ opcoes: readonly string[]; valor: string; onChange: (v: string) => void }> = ({ opcoes, valor, onChange }) => (
  <div
    className="-mx-0.5 flex flex-nowrap gap-1.5 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1"
    style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}0f` }}
  >
    {opcoes.map((p) => {
      const ativo = valor === p;
      return (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          aria-pressed={ativo}
          className="group relative shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-200"
          style={
            ativo
              ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: `0 0 16px ${ACCENT}66, inset 0 1px 0 #ffffff33` }
              : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
          }
        >
          {!ativo && (
            <span
              className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}66, 0 0 12px ${ACCENT}33` }}
            />
          )}
          <span className="relative">{p}</span>
        </button>
      );
    })}
  </div>
);

/* ─── Contêiner de tabela / lista com efeito em cores ──────────────────── */

/** Wrapper dos contêineres de tabela das telas de listagem — borda na cor de
 *  destaque + fio luminoso no topo, mesmo vocabulário do StatTile. */
export const TableCard: React.FC<{ children: React.ReactNode; className?: string; accent?: string }> = ({ children, className, accent = ACCENT }) => (
  <div
    className={cn("relative overflow-hidden rounded-xl border bg-neutral-950", className)}
    style={{ borderColor: `${accent}33`, boxShadow: `0 16px 40px -28px ${accent}55` }}
  >
    <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    {children}
  </div>
);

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

/* ─── Badge de canal de atendimento ─────────────────────────────────────── */

const CANAL_CFG: Record<CanalAtendimento, { label: string; cls: string; icon: React.ReactNode }> = {
  TELEFONE: { label: "Telefone", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40", icon: <Phone size={12} /> },
  WHATSAPP: { label: "WhatsApp", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40", icon: <MessageCircle size={12} /> },
};
export const CanalBadge: React.FC<{ canal: CanalAtendimento }> = ({ canal }) => {
  const cfg = CANAL_CFG[canal];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.icon} {cfg.label}</span>;
};

/* ─── Status da corrida (rotulagem própria da Central de Atendimento) ──── */

export const STATUS_ATENDIMENTO_LABEL: Record<CorridaStatus, string> = {
  SOLICITADA: "Solicitada",
  BUSCANDO_MOTORISTA: "Motorista Acionado",
  MOTORISTA_ACEITO: "Aceita",
  MOTORISTA_A_CAMINHO: "Motorista a Caminho",
  MOTORISTA_CHEGOU: "Embarcado",
  EM_ANDAMENTO: "Em Viagem",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
};

const STATUS_ATENDIMENTO_COR: Record<CorridaStatus, string> = {
  SOLICITADA: "text-neutral-400 bg-neutral-800 border-neutral-700",
  BUSCANDO_MOTORISTA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  MOTORISTA_ACEITO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  MOTORISTA_A_CAMINHO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  MOTORISTA_CHEGOU: "text-purple-300 bg-purple-500/10 border-purple-800/40",
  EM_ANDAMENTO: "text-[#3C82FF] bg-blue-500/10 border-blue-800/40",
  FINALIZADA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  CANCELADA: "text-red-300 bg-red-500/10 border-red-800/40",
};

/** Mesma semântica do badge, em hex — para gráficos/barras. */
export const STATUS_ATENDIMENTO_HEX: Record<CorridaStatus, string> = {
  SOLICITADA: "#A3A3A3",
  BUSCANDO_MOTORISTA: "#F59E0B",
  MOTORISTA_ACEITO: "#38BDF8",
  MOTORISTA_A_CAMINHO: "#14B8A6",
  MOTORISTA_CHEGOU: "#A855F7",
  EM_ANDAMENTO: "#3C82FF",
  FINALIZADA: "#00C896",
  CANCELADA: "#EF4444",
};

export const CorridaAtendimentoStatusBadge: React.FC<{ status: CorridaStatus }> = ({ status }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_ATENDIMENTO_COR[status]}`}>{STATUS_ATENDIMENTO_LABEL[status]}</span>
);

/* ─── Modal de motivo genérico ──────────────────────────────────────────── */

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
// Achado real (Gate Enterprise Gold Definitivo — Marketing & Promoções):
// diferente do que um gate anterior deste módulo registrou, esta cópia local
// de exportarCsv NUNCA neutralizava CSV/Formula Injection (só escapava
// aspas) — nome de cliente/assunto de ticket começando com =+-@ abria como
// fórmula executável no Excel. Substituída pela função raiz única (ver
// utils/csv-export.util.ts), que neutraliza de verdade.
