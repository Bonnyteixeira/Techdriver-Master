import React, { useEffect, useMemo, useState } from "react";
import {
  Trophy, Medal, TrendingUp, TrendingDown, Minus, Car, Users, DollarSign, MapPin,
  ArrowUpRight, List as ListIcon, LayoutGrid, ChevronLeft, ChevronRight,
} from "lucide-react";
import { fmtBRL, fmtNum } from "../../../lib/utils";
import type { FranquiaRanking, ModoRanking } from "../../../services/dashboard-corporativo.service";

/**
 * "Ranking de Franquias" — duas apresentações da mesma lista ordenada:
 *  • Lista: tabela corporativa (colunas alinhadas, coluna da métrica ativa em
 *    destaque, linha de totais da rede).
 *  • Cards: grade de cards (top 3 com acento de medalha).
 * A métrica em destaque acompanha o modo (Receita / Crescimento / Corridas /
 * Motoristas). Barra de progresso relativa ao líder.
 */

const MEDALHA = ["#F5C33B", "#C9CED4", "#D8894B"]; // ouro, prata, bronze
type ColKey = "corridas" | "motoristas" | "receita" | "crescimento";

const MODO_COL: Record<ModoRanking, ColKey> = {
  RECEITA: "receita",
  CRESCIMENTO: "crescimento",
  CORRIDAS: "corridas",
  MOTORISTAS: "motoristas",
};
const COL_LABEL: Record<ColKey, string> = { corridas: "Corridas", motoristas: "Motoristas", receita: "Receita", crescimento: "Crescimento" };

// Paginação client-side — no máximo 6 franquias por página para a seção não
// ficar longa demais no Dashboard Corporativo; o restante é acessível pelos
// controles de página no rodapé (mesmo padrão de Franquias/Listagem).
const PAGE_SIZE = 6;

const VIEW_KEY = "dashboard-corp:ranking:view";
const lerView = (): "lista" | "cards" => {
  try { return localStorage.getItem(VIEW_KEY) === "cards" ? "cards" : "lista"; } catch { return "lista"; }
};

/** Gota GPS — mesma marca de localização usada no módulo Franquias. */
const GpsPin: React.FC<{ size?: number; color?: string }> = ({ size = 13, color = "#3C82FF" }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden="true">
    <path d="M12 2C7.58 2 4 5.58 4 10c0 4.42 8 12 8 12s8-7.58 8-12c0-4.42-3.58-8-8-8z" fill={color} />
    <circle cx="12" cy="10" r="3" fill="#e5e7eb" />
  </svg>
);

const Crescimento: React.FC<{ v: number | null; strong?: boolean }> = ({ v, strong }) => {
  if (v == null) return <span className="text-neutral-600">—</span>;
  const pos = v > 0, neg = v < 0;
  const cor = pos ? "text-emerald-400" : neg ? "text-red-400" : "text-neutral-400";
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${cor} ${strong ? "font-bold" : "font-semibold"}`}>
      {pos ? <TrendingUp size={12} /> : neg ? <TrendingDown size={12} /> : <Minus size={12} />}
      {v >= 0 ? "+" : ""}{v.toFixed(1)}%
    </span>
  );
};

const RankingFranquias: React.FC<{
  dados: FranquiaRanking[];
  modo: ModoRanking;
  onAbrir?: (tenantId: string) => void;
}> = ({ dados, modo, onAbrir }) => {
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState<"lista" | "cards">(lerView);
  const [pagina, setPagina] = useState(1);
  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* ignore */ } }, [view]);

  const colAtiva = MODO_COL[modo];

  const { ordenado, maxAbs, totais } = useMemo(() => {
    const valorCol = (f: FranquiaRanking): number => {
      const v = colAtiva === "crescimento" ? f.crescimento : f[colAtiva];
      return v ?? -Infinity;
    };
    const ord = [...dados].sort((a, b) => valorCol(b) - valorCol(a));
    const mAbs = Math.max(1, ...ord.map((f) => Math.abs(colAtiva === "crescimento" ? (f.crescimento ?? 0) : f[colAtiva])));
    const t = dados.reduce(
      (acc, f) => ({ corridas: acc.corridas + f.corridas, motoristas: acc.motoristas + f.motoristas, receita: acc.receita + f.receita }),
      { corridas: 0, motoristas: 0, receita: 0 },
    );
    return { ordenado: ord, maxAbs: mAbs, totais: t };
  }, [dados, colAtiva]);

  // Paginação — mesmo padrão de Franquias/Listagem (PAGE_SIZE=15, clamp em vez
  // de efeito de reset). "Total da rede" no rodapé usa `totais`/`ordenado`
  // inteiros, nunca a fatia da página.
  const totalPaginas = Math.max(1, Math.ceil(ordenado.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicioPagina = (paginaSegura - 1) * PAGE_SIZE;
  const paginaItens = ordenado.slice(inicioPagina, inicioPagina + PAGE_SIZE);

  const larguraBarra = (f: FranquiaRanking) => {
    const v = Math.abs(colAtiva === "crescimento" ? (f.crescimento ?? 0) : f[colAtiva]);
    return Math.max(2, (v / maxAbs) * 100);
  };
  const corBarra = (f: FranquiaRanking) =>
    colAtiva === "crescimento" ? ((f.crescimento ?? 0) >= 0 ? "#22C55E" : "#EF4444") : "#3C82FF";
  const shareReceita = (f: FranquiaRanking) => (totais.receita > 0 ? (f.receita / totais.receita) * 100 : 0);

  if (ordenado.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><Trophy size={20} /></span>
        <p className="text-sm font-semibold text-neutral-300">Sem franquias no ranking</p>
        <p className="max-w-xs text-xs text-neutral-500">Ajuste os filtros de cidade e modelo operacional acima.</p>
      </div>
    );
  }

  const AlternadorView = (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-neutral-500">
        {ordenado.length} {ordenado.length === 1 ? "franquia" : "franquias"} · ordenado por <span className="text-neutral-300">{COL_LABEL[colAtiva]}</span>
      </p>
      <div className="flex overflow-hidden rounded-lg border border-neutral-700">
        {([["lista", <ListIcon size={14} key="l" />], ["cards", <LayoutGrid size={14} key="c" />]] as const).map(([v, icon]) => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            title={v === "lista" ? "Ver como lista" : "Ver como cards"}
            className={`px-2.5 py-1.5 transition ${view === v ? "bg-blue-600 text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"}`}
          >
            {icon}
          </button>
        ))}
      </div>
    </div>
  );

  const Paginacao = totalPaginas > 1 && (
    <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-950/60 px-4 py-2.5 text-xs text-neutral-400">
      <span>Página {paginaSegura} de {totalPaginas} · {ordenado.length} franquias</span>
      <div className="flex gap-1.5">
        <button
          onClick={() => setPagina((p) => Math.max(1, p - 1))}
          disabled={paginaSegura === 1}
          title="Página anterior"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
          disabled={paginaSegura === totalPaginas}
          title="Próxima página"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );

  /* ─────────────────────────────── Cards ──────────────────────────────── */
  if (view === "cards") {
    const CHIP: { key: Exclude<ColKey, "crescimento">; icon: React.ReactNode; fmt: (v: number) => string }[] = [
      { key: "corridas", icon: <Car size={12} />, fmt: fmtNum },
      { key: "motoristas", icon: <Users size={12} />, fmt: fmtNum },
      { key: "receita", icon: <DollarSign size={12} />, fmt: fmtBRL },
    ];
    const valorMetrica = (f: FranquiaRanking) => {
      if (colAtiva === "crescimento") return f.crescimento == null ? "—" : `${f.crescimento >= 0 ? "+" : ""}${f.crescimento.toFixed(1)}%`;
      return colAtiva === "receita" ? fmtBRL(f.receita) : fmtNum(f[colAtiva]);
    };
    return (
      <div className="space-y-3">
        {AlternadorView}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {paginaItens.map((f, iLocal) => {
            const i = inicioPagina + iLocal;
            const medalha = i < 3 ? MEDALHA[i] : null;
            const on = hover === f.tenantId;
            return (
              <button
                key={f.tenantId}
                onClick={() => onAbrir?.(f.tenantId)}
                onPointerEnter={() => setHover(f.tenantId)}
                onPointerLeave={() => setHover(null)}
                className={`group relative flex flex-col overflow-hidden rounded-xl border p-4 text-left transition-all ${
                  on ? "border-neutral-600 bg-neutral-900" : "border-neutral-800 bg-neutral-950/40 hover:border-neutral-700"
                }`}
              >
                <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: medalha ?? "transparent" }} />
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: medalha ?? "#737373" }}>
                    {i === 0 ? <Trophy size={14} /> : i < 3 ? <Medal size={13} /> : null} {i + 1}º
                  </span>
                  <ArrowUpRight size={14} className="text-neutral-600 transition group-hover:text-neutral-300" />
                </div>
                <p className="mt-2 flex items-center gap-1.5 truncate text-sm font-bold text-white"><GpsPin /> {f.nome}</p>
                <p className="flex items-center gap-1 truncate text-[11px] text-neutral-500"><MapPin size={11} /> {f.cidade ?? "—"}</p>
                <p className="mt-2 text-lg font-bold text-white">{valorMetrica(f)}</p>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] text-neutral-500">
                  <span>{COL_LABEL[colAtiva]}</span>
                  {modo !== "CRESCIMENTO" && <Crescimento v={f.crescimento} />}
                  {modo === "RECEITA" && totais.receita > 0 && <span>· {shareReceita(f).toFixed(1)}% da rede</span>}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-800">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${larguraBarra(f)}%`, background: `linear-gradient(90deg, ${corBarra(f)}99, ${corBarra(f)})` }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-neutral-500">
                  {CHIP.filter((c) => c.key !== colAtiva).map((c) => (
                    <span key={c.key} className="inline-flex items-center gap-1 tabular-nums">{c.icon} {c.fmt(f[c.key])}</span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
        {Paginacao}
      </div>
    );
  }

  /* ─────────────────────────────── Lista ──────────────────────────────── */
  const thBase = "px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap";
  const tdNum = "px-4 py-3 text-right tabular-nums whitespace-nowrap";
  const ativa = (c: ColKey) => c === colAtiva;

  return (
    <div className="space-y-3">
      {AlternadorView}

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="min-w-[720px] w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-950 text-neutral-500">
              <th className={`${thBase} w-14 text-center`}>#</th>
              <th className={`${thBase} text-left`}>Franquia</th>
              {(["corridas", "motoristas", "receita", "crescimento"] as ColKey[]).map((c) => (
                <th
                  key={c}
                  className={`${thBase} text-right ${ativa(c) ? "text-blue-400" : ""}`}
                  style={ativa(c) ? { boxShadow: "inset 0 -2px 0 0 #2563EB" } : undefined}
                >
                  {COL_LABEL[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginaItens.map((f, iLocal) => {
              const i = inicioPagina + iLocal;
              const on = hover === f.tenantId;
              const medalha = i < 3 ? MEDALHA[i] : null;
              const lider = i === 0;
              return (
                <tr
                  key={f.tenantId}
                  onClick={() => onAbrir?.(f.tenantId)}
                  onPointerEnter={() => setHover(f.tenantId)}
                  onPointerLeave={() => setHover(null)}
                  className={`cursor-pointer border-b border-neutral-800/70 transition-colors last:border-0 ${on ? "bg-neutral-800/40" : "hover:bg-neutral-800/25"}`}
                  style={lider ? { background: on ? undefined : "linear-gradient(90deg, rgba(245,195,59,0.07), transparent 60%)" } : undefined}
                >
                  {/* Posição */}
                  <td className="px-4 py-3 text-center">
                    <span
                      className="inline-flex h-6 min-w-[1.5rem] items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-bold tabular-nums"
                      style={medalha
                        ? { color: medalha, backgroundColor: `${medalha}18`, border: `1px solid ${medalha}55` }
                        : { color: "#a3a3a3", backgroundColor: "#26262620" }}
                    >
                      {i === 0 ? <Trophy size={11} /> : i < 3 ? <Medal size={10} /> : null}{i + 1}
                    </span>
                  </td>

                  {/* Franquia */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900">
                        <GpsPin size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold text-white">{f.nome}</p>
                          {f.cidade && (
                            <span className="hidden items-center gap-1 text-[11px] text-neutral-500 md:inline-flex">
                              <MapPin size={10} /> {f.cidade}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 h-1 w-40 overflow-hidden rounded-full bg-neutral-800">
                          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${larguraBarra(f)}%`, background: `linear-gradient(90deg, ${corBarra(f)}88, ${corBarra(f)})` }} />
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Corridas */}
                  <td className={`${tdNum} ${ativa("corridas") ? "font-bold text-white" : "text-neutral-400"}`}>{fmtNum(f.corridas)}</td>
                  {/* Motoristas */}
                  <td className={`${tdNum} ${ativa("motoristas") ? "font-bold text-white" : "text-neutral-400"}`}>{fmtNum(f.motoristas)}</td>
                  {/* Receita */}
                  <td className={`${tdNum} ${ativa("receita") ? "font-bold text-white" : "text-neutral-300"}`}>
                    {fmtBRL(f.receita)}
                    {modo === "RECEITA" && totais.receita > 0 && (
                      <span className="ml-1.5 text-[10px] font-normal text-neutral-600">{shareReceita(f).toFixed(1)}%</span>
                    )}
                  </td>
                  {/* Crescimento */}
                  <td className={tdNum}><Crescimento v={f.crescimento} strong={ativa("crescimento")} /></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-neutral-800 bg-neutral-950/60 text-neutral-400">
              <td />
              <td className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-500">Total da rede</td>
              <td className={`${tdNum} font-semibold`}>{fmtNum(totais.corridas)}</td>
              <td className={`${tdNum} font-semibold`}>{fmtNum(totais.motoristas)}</td>
              <td className={`${tdNum} font-semibold text-emerald-400`}>{fmtBRL(totais.receita)}</td>
              <td className={`${tdNum} text-neutral-600`}>—</td>
            </tr>
          </tfoot>
        </table>
        {Paginacao}
      </div>
    </div>
  );
};

export default RankingFranquias;
