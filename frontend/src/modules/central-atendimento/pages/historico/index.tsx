import React, { useMemo, useState } from "react";
import { Download, ClipboardList, Headset, Phone, MessageCircle, CheckCircle2, TrendingUp, PieChart, CalendarRange, User, Search } from "lucide-react";
import { centralAtendimentoService, Atendimento, DashboardCentral, PeriodoDashboard, exportarAtendimentosCsv } from "../../../../services/central-atendimento.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import { TimeSeriesPanel } from "../../../dashboard-corporativo/components/TrendChart";
import {
  CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CanalBadge, CorridaAtendimentoStatusBadge, CANAL_COR,
  SectionCard, StatTile, BarraEmpilhada, Avatar, LinhaEstado, Paginacao, tabelaCls, btnSecundario, DemoBadge, ACCENT,
} from "../../components/shared";
import { DEMO_ATIVO, demoDashboard, demoListarAtendimentos } from "../../components/demo-data";
import { useCarregamento } from "../../../../hooks/useCarregamento";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PERIODOS: Periodo[] = ["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"];
const PAGE_SIZE = 15;
const JANELA_DIAS: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
/** Agregado do servidor usado nos indicadores — "Todos" usa a maior janela disponível. */
const PERIODO_AGREGADO: Record<Periodo, PeriodoDashboard> = { "Todos": "12 Meses", "Hoje": "Hoje", "7 Dias": "7 Dias", "30 Dias": "30 Dias", "90 Dias": "90 Dias" };

function isoDaysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const HistoricoAtendimentos: React.FC = () => {
  const rede = useRedeVisao();
  const [rows, setRows] = useState<Atendimento[]>([]);
  const [total, setTotal] = useState(0);
  const [agregado, setAgregado] = useState<DashboardCentral | null>(null);

  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [clienteFiltro, setClienteFiltro] = useState("");
  const [telefoneFiltro, setTelefoneFiltro] = useState("");
  const [pagina, setPagina] = useState(1);

  // Filtro/franquia novos sempre voltam para a página 1 — ajuste no próprio render,
  // antes da busca, em vez de um effect que buscava a página velha primeiro.
  const escopoFiltros = JSON.stringify([periodo, clienteFiltro, telefoneFiltro, rede.tenantId]);
  const [escopoPaginado, setEscopoPaginado] = useState(escopoFiltros);
  if (escopoPaginado !== escopoFiltros) {
    setEscopoPaginado(escopoFiltros);
    setPagina(1);
  }

  const { loading } = useCarregamento(() => {
    const dias = JANELA_DIAS[periodo];
    const params = {
      tenantId: rede.tenantId,
      clienteNome: clienteFiltro.trim() || undefined,
      clienteTelefone: telefoneFiltro.trim() || undefined,
      dataInicial: dias != null ? isoDaysAgo(dias) : undefined,
      page: pagina,
      limit: PAGE_SIZE,
    };
    if (DEMO_ATIVO) {
      const r = demoListarAtendimentos(params);
      setRows(r.data);
      setTotal(r.meta.total);
      return Promise.resolve();
    }
    return centralAtendimentoService.listarAtendimentos(params).then((r) => { setRows(r.data); setTotal(r.meta.total); });
  }, [rede.tenantId, periodo, clienteFiltro, telefoneFiltro, pagina]);

  // Indicadores do período: só dependem de franquia + período (não da página nem da busca).
  const { loading: loadingAgregado } = useCarregamento(() => {
    const p = PERIODO_AGREGADO[periodo];
    if (DEMO_ATIVO) {
      setAgregado(demoDashboard(p));
      return Promise.resolve();
    }
    return centralAtendimentoService.dashboard(rede.tenantId, p).then(setAgregado).catch(() => setAgregado(null));
  }, [rede.tenantId, periodo]);

  const deltaValor = (a: Atendimento): number | null => {
    if (a.valorFaturado == null || !a.valorEstimado) return null;
    return a.valorFaturado - a.valorEstimado;
  };

  const janelaFiltro = useMemo(() => {
    const dias = JANELA_DIAS[periodo];
    return { dataInicial: dias != null ? isoDaysAgo(dias) : undefined };
  }, [periodo]);

  const canal = (c: "TELEFONE" | "WHATSAPP") => agregado?.solicitacoesPorCanal.find((r) => r.canal === c)?.total ?? 0;
  const rotuloPeriodo = periodo === "Todos" ? "últimos 12 meses" : periodo === "Hoje" ? "hoje" : `últimos ${periodo.toLowerCase()}`;
  const valAg = (n: number | undefined) => (loadingAgregado || !agregado ? "—" : (n ?? 0).toLocaleString("pt-BR"));
  const temFiltro = periodo !== "30 Dias" || !!clienteFiltro || !!telefoneFiltro;

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<ClipboardList size={20} />}
        title="Histórico de Atendimentos"
        subtitle="Registro completo de todas as solicitações da Central."
        actions={
          <button onClick={() => void exportarAtendimentosCsv("atendimentos", { tenantId: rede.tenantId, ...janelaFiltro })} disabled={DEMO_ATIVO} className={`${btnSecundario} disabled:opacity-50`}>
            <Download size={15} /> Exportar
          </button>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Headset size={18} />} label="Atendimentos" value={loading ? "—" : total.toLocaleString("pt-BR")} sub="no filtro atual" accent={ACCENT} />
        <StatTile icon={<Phone size={18} />} label="Por Telefone" value={valAg(canal("TELEFONE"))} sub={rotuloPeriodo} accent={CANAL_COR.TELEFONE} />
        <StatTile icon={<MessageCircle size={18} />} label="Por WhatsApp" value={valAg(canal("WHATSAPP"))} sub={rotuloPeriodo} accent={CANAL_COR.WHATSAPP} />
        <StatTile icon={<CheckCircle2 size={18} />} label="Corridas Finalizadas" value={valAg(agregado?.indicadores.corridasFinalizadas)} sub={rotuloPeriodo} accent="#A855F7" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <SectionCard className="xl:col-span-3" title="Volume de Atendimentos" description={`Solicitações registradas — ${rotuloPeriodo}.`} accent={ACCENT} secondary="#38BDF8" icon={<TrendingUp size={16} />}>
          {loadingAgregado
            ? <p className="py-16 text-center text-sm text-neutral-500">Carregando...</p>
            : <TimeSeriesPanel data={agregado?.serie ?? []} color={ACCENT} altura={170} formatValue={(v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} rotuloMedia="Média" emptyLabel="Sem atendimentos no período." />}
        </SectionCard>
        <SectionCard className="xl:col-span-2" title="Canais" description={`Participação de cada canal — ${rotuloPeriodo}.`} accent="#00C896" secondary={ACCENT} icon={<PieChart size={16} />}>
          {loadingAgregado ? <p className="py-16 text-center text-sm text-neutral-500">Carregando...</p> : (
            <div className="space-y-5">
              <BarraEmpilhada partes={[
                { label: "Telefone", valor: canal("TELEFONE"), cor: CANAL_COR.TELEFONE },
                { label: "WhatsApp", valor: canal("WHATSAPP"), cor: CANAL_COR.WHATSAPP },
              ]} />
              <div className="grid grid-cols-2 gap-2.5">
                {(["TELEFONE", "WHATSAPP"] as const).map((c) => {
                  const soma = canal("TELEFONE") + canal("WHATSAPP");
                  const pct = soma > 0 ? (canal(c) / soma) * 100 : 0;
                  return (
                    <div key={c} className="rounded-lg border border-neutral-800/80 bg-neutral-950/50 px-3 py-2.5">
                      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                        {c === "TELEFONE" ? <Phone size={11} /> : <MessageCircle size={11} />} {c === "TELEFONE" ? "Telefone" : "WhatsApp"}
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums" style={{ color: CANAL_COR[c] }}>{pct.toFixed(0)}%</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <FilterBar columns={3} accent={ACCENT} active={temFiltro} onClear={() => { setPeriodo("30 Dias"); setClienteFiltro(""); setTelefoneFiltro(""); }}>
        <FilterField label="Período" icon={<CalendarRange size={13} />}>
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
            {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </FilterField>
        <FilterField label="Cliente" icon={<User size={13} />} chevron={false}>
          <input value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)} placeholder="Nome..." />
        </FilterField>
        <FilterField label="Telefone" icon={<Search size={13} />} chevron={false}>
          <input value={telefoneFiltro} onChange={(e) => setTelefoneFiltro(e.target.value)} placeholder="Dígitos..." />
        </FilterField>
      </FilterBar>

      <SectionCard flush title="Registro de Atendimentos" description={`${total.toLocaleString("pt-BR")} atendimento(s) no filtro atual`} accent={ACCENT} secondary="#A855F7" icon={<ClipboardList size={16} />}>
        <div className={tabelaCls.wrap}>
          <table className={tabelaCls.table}>
            <thead className={tabelaCls.thead}>
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Operador</th>
                <th className="px-4 py-3">Corrida</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Estimado</th>
                <th className="px-4 py-3 text-right">Faturado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <LinhaEstado colSpan={8} loading />
              ) : rows.length === 0 ? (
                <LinhaEstado colSpan={8}>Nenhum atendimento encontrado.</LinhaEstado>
              ) : rows.map((a) => {
                const delta = deltaValor(a);
                return (
                  <tr key={a.id} className={tabelaCls.tr}>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle text-xs tabular-nums text-neutral-400">{fmtDateTime(a.criadoEm)}</td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <Avatar nome={a.clienteNome} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{a.clienteNome}</p>
                          <p className="text-[11px] text-neutral-500">{a.clienteTelefone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle"><CanalBadge canal={a.canal} /></td>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle text-neutral-300">{a.operadorNome ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle"><span className="whitespace-nowrap rounded-md border border-neutral-800 bg-neutral-950/60 px-2 py-1 font-mono text-[11px] font-semibold text-neutral-400">#{a.corridaId.slice(0, 8).toUpperCase()}</span></td>
                    <td className="px-4 py-2.5 align-middle">
                      {a.corridaStatus
                        ? <CorridaAtendimentoStatusBadge status={a.corridaStatus} />
                        : a.tipoDestino === "AGENDAMENTO"
                          ? <span className="inline-flex rounded-full border border-purple-800/40 bg-purple-500/10 px-2.5 py-0.5 text-xs font-semibold text-purple-300">Agendada</span>
                          : a.status === "CANCELADO"
                            ? <span className="inline-flex rounded-full border border-red-800/40 bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-300">Cancelado</span>
                            : "—"}
                    </td>
                    <td className="px-4 py-2.5 align-middle text-right tabular-nums text-neutral-400">{fmtBRL(a.valorEstimado)}</td>
                    <td className="px-4 py-2.5 align-middle text-right">
                      <p className="font-semibold tabular-nums text-white">{a.valorFaturado != null ? fmtBRL(a.valorFaturado) : "—"}</p>
                      {delta != null && Math.abs(delta) >= 0.01 && (
                        <p className={`text-[11px] tabular-nums ${delta > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                          {delta > 0 ? "+" : ""}{fmtBRL(delta)} vs. estimado
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && <Paginacao pagina={pagina} totalItens={total} porPagina={PAGE_SIZE} onChange={setPagina} rotulo="atendimentos" />}
      </SectionCard>
    </div>
  );
};

export default HistoricoAtendimentos;
