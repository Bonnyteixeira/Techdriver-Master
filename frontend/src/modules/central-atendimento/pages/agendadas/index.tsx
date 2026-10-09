import React, { useMemo, useState } from "react";
import { Download, Edit2, Eye, XCircle, CalendarClock, CalendarCheck2, CalendarDays, UserX, BarChart3, Layers, Search, ListChecks, MapPin, Flag, Clock3, CarFront } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { corridasAgendadasService, CorridaAgendada, StatusAgendamento } from "../../../../services/corridas-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import {
  CentralAtendimentoPageHeader, CentralAtendimentoTopNav, exportarCsv, SectionCard, StatTile, DistribuicaoBarras, Avatar, IconAction, LinhaEstado,
  Paginacao, usePaginacao, tabelaCls, btnSecundario, corDoIndice, DemoBadge, ACCENT,
} from "../../components/shared";
import { DEMO_ATIVO, DEMO_AGENDADAS } from "../../components/demo-data";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const STATUS_CFG: Record<StatusAgendamento, { label: string; cls: string }> = {
  AGENDADA: { label: "Agendada", cls: "text-neutral-300 bg-neutral-800 border-neutral-700" },
  CONFIRMADA: { label: "Confirmada", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  EM_EXECUCAO: { label: "Em Execução", cls: "text-[#3C82FF] bg-blue-500/10 border-blue-800/40" },
  FINALIZADA: { label: "Finalizada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
const STATUS_LISTA = Object.keys(STATUS_CFG) as StatusAgendamento[];

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtData = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR");

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none";

/** Colunas verticais dos próximos 7 dias — gráfico em CSS puro, mesmo brilho dos painéis. */
const ProximosDias: React.FC<{ dias: { label: string; sub: string; valor: number; hoje: boolean }[] }> = ({ dias }) => {
  const max = Math.max(1, ...dias.map((d) => d.valor));
  return (
    <div className="flex h-48 items-end gap-2.5 pt-2">
      {dias.map((d) => {
        const pct = (d.valor / max) * 100;
        const cor = d.hoje ? "#A855F7" : ACCENT;
        return (
          <div key={d.sub} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className="text-xs font-bold tabular-nums text-white">{d.valor}</span>
            <div className="relative flex w-full max-w-[46px] flex-1 items-end overflow-hidden rounded-lg bg-neutral-800/50">
              <div
                className="w-full rounded-lg transition-all duration-500 group-hover:brightness-125"
                style={{ height: `${d.valor > 0 ? Math.max(6, pct) : 0}%`, background: `linear-gradient(180deg, ${cor}, ${cor}55)`, boxShadow: `0 0 16px -2px ${cor}88, inset 0 1px 0 #ffffff33` }}
              />
            </div>
            <span className={`text-[11px] font-semibold uppercase tracking-wide ${d.hoje ? "text-purple-300" : "text-neutral-400"}`}>{d.label}</span>
            <span className="-mt-1 text-[10px] tabular-nums text-neutral-600">{d.sub}</span>
          </div>
        );
      })}
    </div>
  );
};

const Info: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode; className?: string }> = ({ icon, label, children, className }) => (
  <div className={`rounded-lg border border-neutral-800/80 bg-neutral-950/50 px-3 py-2.5 ${className ?? ""}`}>
    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">{icon} {label}</p>
    <div className="mt-1 text-sm text-white">{children}</div>
  </div>
);

const CentralAgendadas: React.FC = () => {
  const rede = useRedeVisao();
  const [agendadas, setAgendadas] = useState<CorridaAgendada[]>([]);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [editando, setEditando] = useState<CorridaAgendada | null>(null);
  const [visualizando, setVisualizando] = useState<CorridaAgendada | null>(null);
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<StatusAgendamento | "ATIVAS">("ATIVAS");

  const { loading, recarregar: carregar } = useCarregamento(() => {
    if (DEMO_ATIVO) {
      setAgendadas(DEMO_AGENDADAS);
      return Promise.resolve();
    }
    return corridasAgendadasService.list(rede.tenantId).then(setAgendadas);
  }, [rede.tenantId]);

  const hoje = isoLocal(new Date());
  const ativas = useMemo(() => agendadas.filter((a) => a.status !== "CANCELADA"), [agendadas]);
  const pendentes = useMemo(() => agendadas.filter((a) => (a.status === "AGENDADA" || a.status === "CONFIRMADA") && a.data >= hoje), [agendadas, hoje]);

  const filtrados = useMemo(() => agendadas.filter((a) => {
    if (statusFiltro === "ATIVAS" ? a.status === "CANCELADA" : a.status !== statusFiltro) return false;
    if (busca) {
      const q = busca.toLowerCase();
      if (!a.passageiroNome.toLowerCase().includes(q) && !a.origem.toLowerCase().includes(q) && !a.destino.toLowerCase().includes(q)) return false;
    }
    return true;
  }), [agendadas, statusFiltro, busca]);
  const pag = usePaginacao(filtrados, 10);

  const proximosDias = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = isoLocal(d);
    return {
      label: i === 0 ? "Hoje" : d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      sub: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      valor: pendentes.filter((a) => a.data === iso).length + agendadas.filter((a) => a.data === iso && a.status === "EM_EXECUCAO").length,
      hoje: i === 0,
    };
  }), [pendentes, agendadas]);

  const porCategoria = useMemo(() => {
    const m = new Map<string, number>();
    pendentes.forEach((a) => m.set(a.categoria, (m.get(a.categoria) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, valor], i) => ({ label, valor, cor: corDoIndice(i) }));
  }, [pendentes]);

  const avisar = (texto: string) => { setMensagem(texto); setTimeout(() => setMensagem(null), 3000); };

  const cancelar = async (id: string) => {
    if (DEMO_ATIVO) return avisar("Modo demonstração — nenhuma alteração foi gravada.");
    await corridasAgendadasService.update(id, { status: "CANCELADA" });
    avisar("Agendamento cancelado.");
    carregar();
  };

  const salvarEdicao = async () => {
    if (!editando) return;
    if (DEMO_ATIVO) { setEditando(null); return avisar("Modo demonstração — nenhuma alteração foi gravada."); }
    await corridasAgendadasService.update(editando.id, { data: editando.data, hora: editando.hora, origem: editando.origem, destino: editando.destino });
    avisar("Agendamento atualizado.");
    setEditando(null);
    carregar();
  };

  const linhas = () => ativas.map((a) => [fmtData(a.data), a.hora, a.passageiroNome, a.origem, a.destino, a.categoria, STATUS_CFG[a.status].label]);
  const header = ["Data", "Hora", "Passageiro", "Origem", "Destino", "Categoria", "Status"];
  const val = (n: number) => (loading ? "—" : n.toLocaleString("pt-BR"));
  const temFiltro = statusFiltro !== "ATIVAS" || !!busca;

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<CalendarClock size={20} />}
        title="Corridas Agendadas"
        subtitle="Solicitações programadas para uma data e hora futuras."
        actions={<button onClick={() => exportarCsv("corridas-agendadas", header, linhas())} className={btnSecundario}><Download size={15} /> Exportar</button>}
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<CalendarDays size={18} />} label="Próximas Corridas" value={val(pendentes.length)} sub="agendadas + confirmadas" accent={ACCENT} />
        <StatTile icon={<CalendarCheck2 size={18} />} label="Confirmadas" value={val(pendentes.filter((a) => a.status === "CONFIRMADA").length)} sub="com motorista definido" accent="#00C896" />
        <StatTile icon={<Clock3 size={18} />} label="Para Hoje" value={val(proximosDias[0]?.valor ?? 0)} sub={new Date().toLocaleDateString("pt-BR")} accent="#A855F7" />
        <StatTile icon={<UserX size={18} />} label="Sem Motorista" value={val(pendentes.filter((a) => !a.motoristaNome).length)} sub="aguardando confirmação" accent="#F59E0B" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <SectionCard className="xl:col-span-3" title="Próximos 7 Dias" description="Corridas programadas por dia — hoje em destaque." accent={ACCENT} secondary="#A855F7" icon={<BarChart3 size={16} />}>
          {loading ? <p className="py-16 text-center text-sm text-neutral-500">Carregando...</p> : <ProximosDias dias={proximosDias} />}
        </SectionCard>
        <SectionCard className="xl:col-span-2" title="Por Categoria" description="Agendamentos pendentes por categoria de serviço." accent="#A855F7" secondary="#EC4899" icon={<Layers size={16} />}>
          {loading ? <p className="py-16 text-center text-sm text-neutral-500">Carregando...</p> : <DistribuicaoBarras linhas={porCategoria} unidade={["corrida", "corridas"]} vazio="Nenhum agendamento pendente." />}
        </SectionCard>
      </div>

      <FilterBar columns={2} accent={ACCENT} active={temFiltro} onClear={() => { setBusca(""); setStatusFiltro("ATIVAS"); }}>
        <FilterField label="Passageiro ou endereço" icon={<Search size={13} />} chevron={false}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." />
        </FilterField>
        <FilterField label="Status" icon={<ListChecks size={13} />}>
          <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)}>
            <option value="ATIVAS">Todas (exceto canceladas)</option>
            {STATUS_LISTA.map((s) => <option key={s} value={s}>{STATUS_CFG[s].label}</option>)}
          </select>
        </FilterField>
      </FilterBar>

      <SectionCard flush title="Agenda" description={`${filtrados.length.toLocaleString("pt-BR")} agendamento(s) no filtro atual`} accent={ACCENT} secondary="#00C896" icon={<CalendarClock size={16} />}>
        <div className={tabelaCls.wrap}>
          <table className={tabelaCls.table}>
            <thead className={tabelaCls.thead}>
              <tr>
                <th className="px-4 py-3">Quando</th>
                <th className="px-4 py-3">Passageiro</th>
                <th className="px-4 py-3">Trajeto</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Motorista</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <LinhaEstado colSpan={7} loading />
              ) : pag.itens.length === 0 ? (
                <LinhaEstado colSpan={7}>Nenhuma corrida agendada.</LinhaEstado>
              ) : pag.itens.map((a) => {
                const ehHoje = a.data === hoje;
                return (
                  <tr key={a.id} className={tabelaCls.tr}>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <span className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border leading-none ${ehHoje ? "border-purple-700/50 bg-purple-500/10 text-purple-200" : "border-neutral-800 bg-neutral-950/60 text-neutral-200"}`}>
                          <span className="text-sm font-bold tabular-nums">{a.data.slice(8, 10)}</span>
                          <span className="mt-0.5 text-[9px] uppercase tracking-wide text-neutral-500">{new Date(`${a.data}T00:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
                        </span>
                        <div>
                          <p className="font-semibold tabular-nums text-white">{a.hora}</p>
                          <p className="text-[11px] text-neutral-500">{ehHoje ? "Hoje" : new Date(`${a.data}T00:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5"><Avatar nome={a.passageiroNome} /><span className="whitespace-nowrap font-semibold text-white">{a.passageiroNome}</span></div>
                    </td>
                    <td className="max-w-[210px] px-4 py-2.5 align-middle">
                      <div className="space-y-1 text-xs">
                        <p className="flex items-center gap-1.5 truncate text-neutral-300" title={a.origem}><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00C896] shadow-[0_0_6px_#00C896]" /> {a.origem}</p>
                        <p className="flex items-center gap-1.5 truncate text-neutral-400" title={a.destino}><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3C82FF] shadow-[0_0_6px_#3C82FF]" /> {a.destino}</p>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{a.categoria}</td>
                    <td className="px-4 py-2.5 align-middle">
                      {a.motoristaNome
                        ? <span className="flex items-center gap-2 whitespace-nowrap text-neutral-300"><Avatar nome={a.motoristaNome} size={24} /> {a.motoristaNome}</span>
                        : <span className="text-xs italic text-neutral-500">A definir</span>}
                    </td>
                    <td className="px-4 py-2.5 align-middle"><span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[a.status].cls}`}>{STATUS_CFG[a.status].label}</span></td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex justify-end gap-1.5">
                        <IconAction title="Detalhes" onClick={() => setVisualizando(a)}><Eye size={14} /></IconAction>
                        {(a.status === "AGENDADA" || a.status === "CONFIRMADA") && (
                          <>
                            <IconAction title="Editar" onClick={() => setEditando(a)}><Edit2 size={14} /></IconAction>
                            <IconAction title="Cancelar agendamento" tone="red" onClick={() => void cancelar(a.id)}><XCircle size={14} /></IconAction>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="agendamentos" />}
      </SectionCard>

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Agendamento</DialogTitle></DialogHeader>
          {editando && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
                <input type="date" value={editando.data} onChange={(e) => setEditando({ ...editando, data: e.target.value })} className={inputCls} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Hora</label>
                <input type="time" value={editando.hora} onChange={(e) => setEditando({ ...editando, hora: e.target.value })} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Origem</label>
                <input value={editando.origem} onChange={(e) => setEditando({ ...editando, origem: e.target.value })} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Destino</label>
                <input value={editando.destino} onChange={(e) => setEditando({ ...editando, destino: e.target.value })} className={inputCls} />
              </div>
            </div>
          )}
          <DialogFooter>
            <button type="button" onClick={() => setEditando(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">Cancelar</button>
            <button type="button" onClick={() => void salvarEdicao()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">Salvar Alterações</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!visualizando} onOpenChange={(o) => !o && setVisualizando(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Detalhes do Agendamento</DialogTitle></DialogHeader>
          {visualizando && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3">
                <div className="flex items-center gap-3">
                  <Avatar nome={visualizando.passageiroNome} size={40} />
                  <div>
                    <p className="font-semibold text-white">{visualizando.passageiroNome}</p>
                    <p className="text-xs text-neutral-500">{fmtData(visualizando.data)} às {visualizando.hora}</p>
                  </div>
                </div>
                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[visualizando.status].cls}`}>{STATUS_CFG[visualizando.status].label}</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Info icon={<MapPin size={11} />} label="Origem" className="sm:col-span-2">{visualizando.origem}</Info>
                <Info icon={<Flag size={11} />} label="Destino" className="sm:col-span-2">{visualizando.destino}</Info>
                <Info icon={<Layers size={11} />} label="Categoria">{visualizando.categoria}</Info>
                <Info icon={<CarFront size={11} />} label="Motorista">{visualizando.motoristaNome ?? <span className="text-neutral-500">A definir</span>}</Info>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentralAgendadas;
