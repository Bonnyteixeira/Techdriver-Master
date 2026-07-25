import React, { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Clock, MapPin, Navigation, Timer, XCircle } from "lucide-react";
import { estatisticasCorridas, listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { corridasAgendadasService } from "../../../services/corridas-mock.service";
import { CorridasTopNav, CorridasPageHeader, StatTile, STATUS_LABEL } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";

const PERIODOS = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"] as const;
type Periodo = typeof PERIODOS[number];

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

function bucketize(datas: Date[], filtro: Periodo): { label: string; count: number }[] {
  const agora = new Date();
  if (filtro === "Hoje") {
    return Array.from({ length: 6 }).map((_, i) => {
      const inicio = i * 4, fim = inicio + 4;
      const count = datas.filter((d) => d.toDateString() === agora.toDateString() && d.getHours() >= inicio && d.getHours() < fim).length;
      return { label: `${String(inicio).padStart(2, "0")}h`, count };
    });
  }
  if (filtro === "7 Dias" || filtro === "30 Dias") {
    const dias = filtro === "7 Dias" ? 7 : 30;
    return Array.from({ length: dias }).map((_, i) => {
      const dia = new Date(agora); dia.setDate(agora.getDate() - (dias - 1 - i));
      const count = datas.filter((d) => d.toDateString() === dia.toDateString()).length;
      return { label: dia.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), count };
    });
  }
  if (filtro === "90 Dias") {
    return Array.from({ length: 13 }).map((_, i) => {
      const fimSemana = new Date(agora); fimSemana.setDate(agora.getDate() - (12 - i) * 7);
      const inicioSemana = new Date(fimSemana); inicioSemana.setDate(fimSemana.getDate() - 6);
      const count = datas.filter((d) => d >= inicioSemana && d <= fimSemana).length;
      return { label: fimSemana.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), count };
    });
  }
  return Array.from({ length: 12 }).map((_, i) => {
    const mes = new Date(agora.getFullYear(), agora.getMonth() - (11 - i), 1);
    const count = datas.filter((d) => d.getFullYear() === mes.getFullYear() && d.getMonth() === mes.getMonth()).length;
    return { label: mes.toLocaleDateString("pt-BR", { month: "short" }), count };
  });
}

const BarChart: React.FC<{ dados: { label: string; count: number }[] }> = ({ dados }) => {
  const max = Math.max(1, ...dados.map((d) => d.count));
  return (
    <div className="flex h-40 items-end gap-1.5 overflow-x-auto">
      {dados.map((d) => (
        <div key={d.label} className="flex min-w-[22px] flex-1 flex-col items-center gap-1.5">
          <div className="flex h-32 w-full items-end">
            <div className="w-full rounded-t-sm bg-[#0055FF] transition-all" style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 3 : 0 }} title={`${d.label}: ${d.count}`} />
          </div>
          <span className="whitespace-nowrap text-[9px] text-neutral-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
};

const HorizontalBar: React.FC<{ label: string; value: number; max: number; color: string }> = ({ label, value, max, color }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-neutral-300">{label}</span>
      <span className="font-semibold text-white">{value}</span>
    </div>
    <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
      <div className="h-full rounded-full" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%`, backgroundColor: color }} />
    </div>
  </div>
);

const CorridasDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [amostra, setAmostra] = useState<Corrida[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [stats, setStats] = useState({ total: 0, emAndamento: 0, finalizadas: 0, canceladas: 0, receitaTotal: 0 });
  const [agendadasCount, setAgendadasCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("7 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      estatisticasCorridas(rede.tenantId),
      listarCorridas({ tenantId: rede.tenantId, limit: 100 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
      corridasAgendadasService.list(rede.tenantId),
    ])
      .then(([statsRes, corridasRes, veiculosRes, agendadas]) => {
        setStats(statsRes);
        setAmostra(corridasRes.data);
        setVeiculos(veiculosRes.data);
        setAgendadasCount(agendadas.filter((a) => a.status === "AGENDADA" || a.status === "CONFIRMADA").length);
      })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const corridasHoje = useMemo(() => amostra.filter((c) => new Date(c.createdAt).toDateString() === new Date().toDateString()).length, [amostra]);

  const tempoMedioAtendimento = useMemo(() => {
    const comAceite = amostra.filter((c) => c.aceitoAt);
    if (comAceite.length === 0) return 0;
    const total = comAceite.reduce((s, c) => s + (new Date(c.aceitoAt!).getTime() - new Date(c.createdAt).getTime()), 0);
    return Math.round(total / comAceite.length / 60000);
  }, [amostra]);

  const tempoMedioViagem = useMemo(() => {
    const finalizadas = amostra.filter((c) => c.duracaoMinutos != null);
    if (finalizadas.length === 0) return 0;
    return Math.round(finalizadas.reduce((s, c) => s + (c.duracaoMinutos ?? 0), 0) / finalizadas.length);
  }, [amostra]);

  const porCategoria = useMemo(() => {
    const agrupado: Record<VeiculoCategoria, number> = { ECONOMICO: 0, CONFORTO: 0, PREMIUM: 0, SUV: 0, VAN: 0, MOTO: 0 };
    amostra.forEach((c) => {
      const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
      if (veiculo) agrupado[veiculo.categoria] += 1;
    });
    return agrupado;
  }, [amostra, veiculoPorId]);

  const porStatus = useMemo(() => {
    const agrupado = {} as Record<CorridaStatus, number>;
    (Object.keys(STATUS_LABEL) as CorridaStatus[]).forEach((s) => { agrupado[s] = 0; });
    amostra.forEach((c) => { agrupado[c.status] += 1; });
    return agrupado;
  }, [amostra]);

  const cadastrosBucket = useMemo(() => bucketize(amostra.map((c) => new Date(c.createdAt)), periodo), [amostra, periodo]);
  const maxCategoria = Math.max(1, ...Object.values(porCategoria));
  const maxStatus = Math.max(1, ...Object.values(porStatus));

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Corridas" subtitle="Central operacional de monitoramento da rede." />
      <CorridasTopNav />
      <RedeVisaoBar />

      {/* CARDS SUPERIORES */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Navigation size={16} />} label="Total de Corridas" value={loading ? "—" : stats.total} accent="text-[#0055FF]" />
        <StatTile icon={<Calendar size={16} />} label="Corridas Hoje" value={loading ? "—" : corridasHoje} accent="text-sky-400" />
        <StatTile icon={<Clock size={16} />} label="Em Andamento" value={loading ? "—" : stats.emAndamento} accent="text-amber-400" />
        <StatTile icon={<CheckCircle2 size={16} />} label="Finalizadas" value={loading ? "—" : stats.finalizadas} accent="text-emerald-400" />
        <StatTile icon={<XCircle size={16} />} label="Canceladas" value={loading ? "—" : stats.canceladas} accent="text-red-400" helpKey="corridas.canceladas" />
        <StatTile icon={<Calendar size={16} />} label="Agendadas" value={loading ? "—" : agendadasCount} accent="text-purple-400" />
        <StatTile icon={<Timer size={16} />} label="Tempo Médio de Atendimento" value={loading ? "—" : `${tempoMedioAtendimento} min`} accent="text-orange-400" />
        <StatTile icon={<MapPin size={16} />} label="Tempo Médio de Viagem" value={loading ? "—" : `${tempoMedioViagem} min`} accent="text-cyan-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* GRÁFICO 01 */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-200">Corridas por Período</h2>
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto">
              {PERIODOS.map((p) => (
                <button key={p} onClick={() => setPeriodo(p)} className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${periodo === p ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>{p}</button>
              ))}
            </div>
          </div>
          <div className="mt-4"><BarChart dados={cadastrosBucket} /></div>
          <p className="mt-2 text-[10px] text-neutral-600">Baseado nas últimas 100 corridas carregadas.</p>
        </div>

        {/* GRÁFICO 02 */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200">Corridas por Categoria</h2>
          <div className="mt-4 space-y-3">
            {(Object.keys(porCategoria) as VeiculoCategoria[]).map((cat, i) => (
              <HorizontalBar key={cat} label={CATEGORIA_LABEL[cat]} value={porCategoria[cat]} max={maxCategoria} color={["#0055FF", "#00C896", "#F59E0B", "#A855F7", "#EC4899", "#38BDF8"][i]} />
            ))}
          </div>
        </div>
      </div>

      {/* GRÁFICO 03 */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-200">Status das Corridas</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {(Object.keys(STATUS_LABEL) as CorridaStatus[]).map((s, i) => (
            <HorizontalBar key={s} label={STATUS_LABEL[s]} value={porStatus[s]} max={maxStatus} color={["#9CA3AF", "#F59E0B", "#38BDF8", "#38BDF8", "#A855F7", "#0055FF", "#00C896", "#EF4444"][i]} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default CorridasDashboard;
