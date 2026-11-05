import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus, buscarGanhosMotorista, ResumoGanhosMotorista, ResumoPeriodoCorridas } from "../../../services/corridas.service";
import { carteirasService, ResumoMotorista, WalletTransaction } from "../../../services/gestao-operacional.service";
import { SectionCard } from "./shared";
import { InfoCard } from "./cadastroSections";
import { useCarregamento } from "../../../hooks/useCarregamento";

// Seções operacionais do motorista (Histórico/Carteira/Ganhos) — separadas de
// cadastroSections.tsx porque são dados operacionais (corridas/carteira), não
// cadastro. Auto-suficientes (buscam os próprios dados por motoristaId) pra
// não inchar o Promise.all já grande de visualizar/index.tsx.

const STATUS_LABEL: Record<CorridaStatus, string> = {
  SOLICITADA: "Solicitada", AGUARDANDO_PAGAMENTO: "Aguardando Pagamento", BUSCANDO_MOTORISTA: "Buscando Motorista", MOTORISTA_ACEITO: "Aceita",
  MOTORISTA_A_CAMINHO: "A Caminho", MOTORISTA_CHEGOU: "Chegou", EM_ANDAMENTO: "Em Andamento",
  FINALIZADA: "Finalizada", CANCELADA: "Cancelada",
};
const STATUS_CLS: Record<CorridaStatus, string> = {
  SOLICITADA: "bg-neutral-800 text-neutral-300", AGUARDANDO_PAGAMENTO: "bg-neutral-800 text-neutral-300", BUSCANDO_MOTORISTA: "bg-neutral-800 text-neutral-300",
  MOTORISTA_ACEITO: "bg-blue-500/15 text-blue-400", MOTORISTA_A_CAMINHO: "bg-blue-500/15 text-blue-400",
  MOTORISTA_CHEGOU: "bg-blue-500/15 text-blue-400", EM_ANDAMENTO: "bg-amber-500/15 text-amber-400",
  FINALIZADA: "bg-emerald-500/15 text-emerald-400", CANCELADA: "bg-red-500/15 text-red-400",
};

const fmtMoeda = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

/* ─── Histórico de corridas com filtro de período ──────────────────────── */

type Periodo = "todas" | "hoje" | "semana" | "mes" | "personalizado";
const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: "todas", rotulo: "Todas" }, { id: "hoje", rotulo: "Hoje" }, { id: "semana", rotulo: "Semana" },
  { id: "mes", rotulo: "Mês" }, { id: "personalizado", rotulo: "Personalizado" },
];
const POR_PAGINA_HISTORICO = 10;

const dataInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Intervalo do período no fuso de quem consulta, enviado como instantes ISO
 * (a API filtra pela data da solicitação). Semana começa na segunda-feira,
 * mesma regra do histórico do app do motorista.
 */
const intervaloDoPeriodo = (p: Periodo, de: string, ate: string): { dataInicial?: string; dataFinal?: string } | null => {
  const agora = new Date();
  const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (p === "todas") return {};
  if (p === "hoje") return { dataInicial: inicioDia(agora).toISOString() };
  if (p === "semana") {
    const ini = inicioDia(agora);
    ini.setDate(ini.getDate() - ((agora.getDay() + 6) % 7));
    return { dataInicial: ini.toISOString() };
  }
  if (p === "mes") return { dataInicial: new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString() };
  // Personalizado: só consulta com as duas datas válidas e na ordem certa.
  if (!de || !ate || de > ate) return null;
  const [ay, am, ad] = de.split("-").map(Number);
  const [by, bm, bd] = ate.split("-").map(Number);
  return { dataInicial: new Date(ay, am - 1, ad).toISOString(), dataFinal: new Date(by, bm - 1, bd, 23, 59, 59, 999).toISOString() };
};

export const HistoricoCorridasSection: React.FC<{ motoristaId: string }> = ({ motoristaId }) => {
  const navigate = useNavigate();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [total, setTotal] = useState(0);
  const [resumo, setResumo] = useState<ResumoPeriodoCorridas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("todas");
  const hoje = dataInput(new Date());
  const [de, setDe] = useState(dataInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [ate, setAte] = useState(hoje);
  const [pagina, setPagina] = useState(1);

  const intervalo = intervaloDoPeriodo(periodo, de, ate);
  const chave = intervalo ? `${intervalo.dataInicial ?? ""}|${intervalo.dataFinal ?? ""}` : "invalido";

  const { loading } = useCarregamento((ativo) => {
    if (!intervalo) return;
    setErro(null);
    return listarCorridas({ motoristaId, limit: POR_PAGINA_HISTORICO, page: pagina, ...intervalo })
      .then((res) => { if (ativo()) { setCorridas(res.data); setTotal(res.meta.total); setResumo(res.resumo ?? null); } })
      .catch((e) => {
        if (!ativo()) return;
        setCorridas([]); setTotal(0); setResumo(null);
        setErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Não foi possível carregar as corridas.");
      });
  }, [motoristaId, chave, pagina]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA_HISTORICO));
  const trocarPeriodo = (p: Periodo) => { setPeriodo(p); setPagina(1); };
  const rotuloPeriodo = ({ todas: "no total", hoje: "hoje", semana: "nesta semana", mes: "neste mês", personalizado: "no período" } as const)[periodo];

  return (
    <SectionCard title="Histórico de Corridas" description="Clique numa corrida para ver o trajeto no mapa, os valores e a linha do tempo completa.">
      {/* Filtro de período */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Período" className="flex flex-wrap gap-1.5">
          {PERIODOS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={periodo === p.id}
              onClick={() => trocarPeriodo(p.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                periodo === p.id ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FF66]" : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-[#3C82FF]/60 hover:text-white"
              }`}
            >
              {p.id === "personalizado" && <CalendarRange size={13} />} {p.rotulo}
            </button>
          ))}
        </div>
        {periodo === "personalizado" && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
            <label className="flex items-center gap-1.5">De
              <input type="date" value={de} max={ate || hoje} onChange={(e) => { setDe(e.target.value); setPagina(1); }} className="h-8 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-xs text-white outline-none focus:border-blue-500 [color-scheme:dark]" />
            </label>
            <label className="flex items-center gap-1.5">até
              <input type="date" value={ate} min={de} max={hoje} onChange={(e) => { setAte(e.target.value); setPagina(1); }} className="h-8 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-xs text-white outline-none focus:border-blue-500 [color-scheme:dark]" />
            </label>
          </div>
        )}
      </div>

      {/* Resumo do período */}
      {resumo && intervalo && (
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { rotulo: `Corridas ${rotuloPeriodo}`, valor: total.toLocaleString("pt-BR"), cor: "#3C82FF" },
            { rotulo: "Finalizadas", valor: resumo.finalizadas.toLocaleString("pt-BR"), cor: "#00C896" },
            { rotulo: "Ganhos", valor: fmtMoeda(resumo.ganhos), cor: "#00C896" },
            { rotulo: "Distância rodada", valor: `${resumo.km.toLocaleString("pt-BR")} km`, cor: "#A855F7" },
          ].map((k) => (
            <div key={k.rotulo} className="relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${k.cor}, transparent)` }} />
              <p className="text-[11px] text-neutral-500">{k.rotulo}</p>
              <p className="text-base font-bold tabular-nums text-white">{k.valor}</p>
            </div>
          ))}
        </div>
      )}

      {!intervalo ? (
        <p className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-sm text-amber-300">Escolha a data inicial e a final (a inicial não pode ser depois da final).</p>
      ) : loading ? (
        <p className="text-sm text-neutral-500">Carregando corridas...</p>
      ) : erro ? (
        <p className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</p>
      ) : corridas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-800 py-8 text-center text-sm text-neutral-500">{periodo === "todas" ? "Nenhuma corrida encontrada para este motorista." : "Nenhuma corrida neste período."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="pb-2 pr-3">Data</th>
                <th className="pb-2 pr-3">Origem → Destino</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2 pr-3">Distância</th>
                <th className="pb-2 pr-3 text-right">Ganho</th>
                <th className="w-6 pb-2" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {corridas.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => navigate(`/corridas-tempo-real/corrida/${c.id}`)}
                  onKeyDown={(e) => { if (e.key === "Enter") navigate(`/corridas-tempo-real/corrida/${c.id}`); }}
                  tabIndex={0}
                  aria-label={`Ver detalhes da corrida de ${fmtData(c.createdAt)}`}
                  className="group cursor-pointer border-b border-neutral-900 transition-colors duration-200 last:border-0 hover:bg-[#0055FF]/[0.06] focus:bg-[#0055FF]/[0.06] focus:outline-none"
                >
                  <td className="py-2 pr-3 text-neutral-300 whitespace-nowrap">{fmtData(c.finalizadoAt ?? c.canceladoAt ?? c.createdAt)}</td>
                  <td className="py-2 pr-3 text-neutral-300 max-w-xs truncate" title={`${c.origemEndereco} → ${c.destinoEndereco}`}>
                    {c.origemEndereco} → {c.destinoEndereco}
                  </td>
                  <td className="py-2 pr-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
                  </td>
                  <td className="py-2 pr-3 text-neutral-400">{c.distanciaKm != null ? `${Number(c.distanciaKm).toFixed(1)} km` : "—"}</td>
                  <td className="py-2 pr-3 text-right font-semibold text-emerald-400">{c.status === "FINALIZADA" ? fmtMoeda(c.valorMotorista) : "—"}</td>
                  <td className="py-2 text-neutral-600 transition group-hover:translate-x-0.5 group-hover:text-[#6B9BFF]"><ChevronRight size={15} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalPaginas > 1 && (
            <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
              <span>Página {pagina} de {totalPaginas} · {total} corridas</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={pagina === 1} aria-label="Página anterior" className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
                <button type="button" onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={pagina === totalPaginas} aria-label="Próxima página" className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
              </div>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
};

const TX_TYPE_LABEL: Record<WalletTransaction["type"], string> = {
  CREDITO: "Crédito", DEBITO: "Débito", SAQUE: "Saque", ESTORNO: "Estorno",
  COMISSAO: "Corrida concluída", ROYALTY: "Royalty",
};
const TX_NEGATIVE: WalletTransaction["type"][] = ["DEBITO", "SAQUE", "ROYALTY"];

export const CarteiraSection: React.FC<{ motoristaId: string }> = ({ motoristaId }) => {
  const [resumo, setResumo] = useState<ResumoMotorista | null>(null);
  const [transacoes, setTransacoes] = useState<WalletTransaction[]>([]);
  const [erro, setErro] = useState(false);

  const { loading } = useCarregamento(() => {
    setErro(false);
    return carteirasService.resumoMotorista(motoristaId)
      .then(async (r) => {
        setResumo(r);
        const ext = await carteirasService.transacoesCarteira(r.wallet.id, 1, 10).catch(() => null);
        setTransacoes(ext?.data ?? []);
      })
      .catch(() => setErro(true));
  }, [motoristaId]);

  return (
    <SectionCard title="Carteira">
      {loading ? (
        <p className="text-sm text-neutral-500">Carregando carteira...</p>
      ) : erro || !resumo ? (
        <p className="text-sm text-neutral-500">Este motorista ainda não tem carteira (nenhuma corrida finalizada).</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <InfoCard label="Saldo Disponível" value={fmtMoeda(resumo.wallet.balance)} />
            <InfoCard label="Saldo Bloqueado" value={fmtMoeda(resumo.wallet.balanceBlocked)} />
            <InfoCard label="Total Recebido" value={fmtMoeda(resumo.totalRecebido)} />
            <InfoCard label="Total Sacado" value={fmtMoeda(resumo.totalSacado)} />
          </div>
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Últimas movimentações</h3>
            {transacoes.length === 0 ? (
              <p className="text-sm text-neutral-500">Nenhuma movimentação ainda.</p>
            ) : (
              <div className="divide-y divide-neutral-900 rounded-lg border border-neutral-800">
                {transacoes.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between px-3.5 py-2.5">
                    <div>
                      <p className="text-sm text-neutral-200">{tx.description || TX_TYPE_LABEL[tx.type]}</p>
                      <p className="text-xs text-neutral-500">{fmtData(tx.createdAt)}</p>
                    </div>
                    <p className={`text-sm font-semibold ${TX_NEGATIVE.includes(tx.type) ? "text-neutral-400" : "text-emerald-400"}`}>
                      {TX_NEGATIVE.includes(tx.type) ? "−" : "+"}{fmtMoeda(tx.amount)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </SectionCard>
  );
};

/* ─── Mini-gráficos (barras com brilho, mesma paleta categórica do sistema) ─── */

const CORES_GRAFICO = ["#3C82FF", "#00C896", "#F59E0B", "#A855F7", "#EC4899", "#38BDF8"];

const BarraProporcao: React.FC<{ pct: number; cor: string; rotulo: string }> = ({ pct, cor, rotulo }) => (
  <div className="h-2 overflow-hidden rounded-full bg-neutral-800" role="img" aria-label={rotulo}>
    <div
      className="h-full rounded-full transition-[width] duration-700 ease-out"
      style={{ width: `${Math.max(0, Math.min(100, pct || 0))}%`, background: `linear-gradient(90deg, ${cor}99, ${cor})`, boxShadow: `0 0 10px ${cor}88` }}
    />
  </div>
);

/** Semana atual × anterior: duas barras na mesma escala + variação percentual. */
const ComparativoSemanas: React.FC<{ atual: number; anterior: number }> = ({ atual, anterior }) => {
  const max = Math.max(atual, anterior, 0);
  const pct = (v: number) => (max > 0 ? (v / max) * 100 : 0);
  const variacao = anterior > 0 ? ((atual - anterior) / anterior) * 100 : null;
  const subiu = (variacao ?? 0) >= 0;
  return (
    <div className="rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-900/80 to-neutral-950 p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Semana atual × anterior</p>
        {variacao !== null && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${subiu ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"}`}>
            {subiu ? "▲" : "▼"} {Math.abs(variacao).toFixed(1)}%
          </span>
        )}
      </div>
      {[["Atual", atual, "#3C82FF"], ["Anterior", anterior, "#737373"]].map(([rotulo, valor, cor]) => (
        <div key={rotulo as string} className="mt-1.5 grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 text-xs">
          <span className="text-neutral-400">{rotulo}</span>
          <BarraProporcao pct={pct(valor as number)} cor={cor as string} rotulo={`Semana ${String(rotulo).toLowerCase()}: ${fmtMoeda(valor as number)}`} />
          <span className="font-semibold text-neutral-200">{fmtMoeda(valor as number)}</span>
        </div>
      ))}
    </div>
  );
};

const PERIOD_LABEL: Record<ResumoGanhosMotorista["period"], string> = { today: "Hoje", week: "Esta semana", month: "Este mês", custom: "Personalizado" };

export const GanhosSection: React.FC<{ motoristaId: string }> = ({ motoristaId }) => {
  const [period, setPeriod] = useState<ResumoGanhosMotorista["period"]>("week");
  const [ganhos, setGanhos] = useState<ResumoGanhosMotorista | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const hoje = dataInput(new Date());
  const [de, setDe] = useState(dataInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [ate, setAte] = useState(hoje);

  // Personalizado: mesmo cálculo de intervalo do Histórico (fuso de quem consulta, dia final inteiro).
  const intervalo = period === "custom" ? intervaloDoPeriodo("personalizado", de, ate) : null;
  const customInvalido = period === "custom" && !intervalo;
  const chave = period === "custom" ? `${intervalo?.dataInicial ?? ""}|${intervalo?.dataFinal ?? ""}` : period;

  const { loading } = useCarregamento((ativo) => {
    if (customInvalido) return;
    setErro(null);
    return buscarGanhosMotorista(motoristaId, period, intervalo ? { dataInicial: intervalo.dataInicial!, dataFinal: intervalo.dataFinal! } : undefined)
      .then((g) => { if (ativo()) setGanhos(g); })
      .catch((e) => { if (ativo()) setErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Não foi possível carregar os ganhos deste motorista."); });
  }, [motoristaId, chave]);

  return (
    <SectionCard title="Ganhos">
      <div className="mb-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["today", "week", "month", "custom"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-all duration-200 ${
                period === p ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FF66]" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {p === "custom" && <CalendarRange size={13} />} {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
            <label className="flex items-center gap-1.5">De
              <input type="date" value={de} max={ate || hoje} onChange={(e) => setDe(e.target.value)} className="h-8 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-xs text-white outline-none focus:border-blue-500 [color-scheme:dark]" />
            </label>
            <label className="flex items-center gap-1.5">até
              <input type="date" value={ate} min={de} max={hoje} onChange={(e) => setAte(e.target.value)} className="h-8 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-xs text-white outline-none focus:border-blue-500 [color-scheme:dark]" />
            </label>
          </div>
        )}
      </div>

      {customInvalido ? (
        <p className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-sm text-amber-300">Escolha a data inicial e a final (a inicial não pode ser depois da final).</p>
      ) : loading ? (
        <p className="text-sm text-neutral-500">Carregando ganhos...</p>
      ) : erro || !ganhos ? (
        <p className="text-sm text-neutral-500">{erro ?? "Não foi possível carregar os ganhos deste motorista."}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <InfoCard label="Total" value={fmtMoeda(ganhos.total)} />
            <InfoCard label="Corridas" value={ganhos.corridas} />
            <InfoCard label="Ticket Médio" value={fmtMoeda(ganhos.ticketMedio)} />
            <InfoCard label="Km Rodados" value={`${ganhos.km.toFixed(1)} km`} />
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <InfoCard label="Taxa de Cancelamento" value={`${ganhos.taxaCancelamento.toFixed(1)}%`} />
            <ComparativoSemanas atual={ganhos.comparativoSemana.atual} anterior={ganhos.comparativoSemana.anterior} />
          </div>

          {ganhos.porCategoria.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Por categoria</h3>
              <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
                {ganhos.porCategoria.map((c, i) => {
                  const cor = CORES_GRAFICO[i % CORES_GRAFICO.length];
                  return (
                    <div key={c.categoriaId} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                        <span className="flex items-center gap-2 text-neutral-200"><span className="h-2 w-2 rounded-full" style={{ background: cor, boxShadow: `0 0 8px ${cor}` }} />{c.nome}</span>
                        <span className="text-xs text-neutral-500">{c.corridas} corrida(s) · {c.pct}%</span>
                        <span className="font-semibold text-emerald-400">{fmtMoeda(c.total)}</span>
                      </div>
                      <BarraProporcao pct={Number(c.pct)} cor={cor} rotulo={`${c.nome}: ${c.pct}% dos ganhos`} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {ganhos.porServico.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Serviços personalizados</h3>
              <div className="divide-y divide-neutral-900 rounded-lg border border-neutral-800">
                {ganhos.porServico.map((s) => (
                  <div key={s.servicoId} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="text-neutral-200">{s.nome}</span>
                    <span className="text-neutral-500">{s.corridas} corrida(s)</span>
                    <span className="font-semibold text-emerald-400">{fmtMoeda(s.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
};
