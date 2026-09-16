import React, { useEffect, useState } from "react";
import { Wallet, Users, Building2, Landmark, Clock3, CheckCircle2, Repeat, AlertTriangle, CalendarCheck, CalendarClock, TrendingUp } from "lucide-react";
import { dashboardOperacionalService, IndicadoresOperacionais, SeriesOperacionais } from "../../../services/gestao-operacional.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import { SeletorPeriodo } from "../../dashboard-corporativo/components/shared";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, fmtBRL } from "../components/shared";

const PERIODO_OPCOES = [
  { value: "7", label: "7 dias" },
  { value: "15", label: "15 dias" },
  { value: "30", label: "30 dias" },
];

const ultimosN = (serie: { data: string; valor: number }[], n: number) =>
  serie.slice(-n).map((s) => ({ label: new Date(s.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), value: s.valor }));

const GestaoOperacionalDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [indicadores, setIndicadores] = useState<IndicadoresOperacionais | null>(null);
  const [series, setSeries] = useState<SeriesOperacionais | null>(null);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState(7);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      dashboardOperacionalService.indicadores(rede.tenantId),
      dashboardOperacionalService.series(rede.tenantId),
    ]).then(([i, s]) => { setIndicadores(i); setSeries(s); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Gestão Operacional" subtitle="Como o dinheiro recebido é distribuído — quem recebe, quanto, quando e como." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      {loading || !indicadores ? (
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile icon={<Wallet size={16} />} label="Saldo Total Operacional" value={fmtBRL(indicadores.saldoTotalOperacional)} accent="#0055FF" />
            <StatTile icon={<Users size={16} />} label="Saldo Motoristas" value={fmtBRL(indicadores.saldoMotoristas)} accent="#34D399" />
            <StatTile icon={<Building2 size={16} />} label="Saldo Franquia" value={fmtBRL(indicadores.saldoFranquia)} accent="#FBBF24" />
            <StatTile icon={<Landmark size={16} />} label="Saldo Matriz" value={fmtBRL(indicadores.saldoMatriz)} accent="#C084FC" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile icon={<Clock3 size={16} />} label="Saques Pendentes" value={fmtBRL(indicadores.saquesPendentes.valor)} sub={`${indicadores.saquesPendentes.quantidade} solicitação(ões)`} accent="#FBBF24" />
            <StatTile icon={<CheckCircle2 size={16} />} label="Saques Processados" value={fmtBRL(indicadores.saquesProcessados.valor)} sub={`${indicadores.saquesProcessados.quantidade} pago(s)`} accent="#34D399" />
            <StatTile icon={<Repeat size={16} />} label="Assinaturas Ativas" value={indicadores.assinaturasAtivas} accent="#0055FF" />
            <StatTile icon={<AlertTriangle size={16} />} label="Assinaturas Inadimplentes" value={indicadores.assinaturasInadimplentes} accent="#F87171" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile icon={<CalendarCheck size={16} />} label="Diárias Pagas" value={fmtBRL(indicadores.diariasPagas.valor)} sub={`${indicadores.diariasPagas.quantidade} diária(s)`} accent="#34D399" />
            <StatTile icon={<CalendarClock size={16} />} label="Diárias Pendentes" value={fmtBRL(indicadores.diariasPendentes.valor)} sub={`${indicadores.diariasPendentes.quantidade} diária(s)`} accent="#FBBF24" />
            <StatTile icon={<TrendingUp size={16} />} label="Receita Operacional" value={fmtBRL(indicadores.receitaOperacional)} accent="#0055FF" />
            <StatTile icon={<TrendingUp size={16} />} label="Receita Franquia / Matriz" value={`${fmtBRL(indicadores.receitaFranquia)} / ${fmtBRL(indicadores.receitaMatriz)}`} accent="#C084FC" />
          </div>

          {series && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Período dos Gráficos</p>
                <SeletorPeriodo opcoes={PERIODO_OPCOES} valor={String(periodo)} onChange={(v) => setPeriodo(Number(v))} />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <SectionCard title="Receita por Período" description={`Últimos ${periodo} dias`} accent="#3C82FF">
                  <TimeSeriesPanel data={ultimosN(series.receitaPorPeriodo, periodo)} color="#3C82FF" formatValue={fmtBRL} emptyLabel="Sem receita no período." />
                </SectionCard>
                <SectionCard title="Saques por Período" description={`Últimos ${periodo} dias`} accent="#FBBF24">
                  <TimeSeriesPanel data={ultimosN(series.saquesPorPeriodo, periodo)} color="#FBBF24" formatValue={fmtBRL} emptyLabel="Sem saques no período." />
                </SectionCard>
                <SectionCard title="Repasses por Período" description={`Últimos ${periodo} dias`} accent="#34D399">
                  <TimeSeriesPanel data={ultimosN(series.repassesPorPeriodo, periodo)} color="#34D399" formatValue={fmtBRL} emptyLabel="Sem repasses no período." />
                </SectionCard>
                <SectionCard title="Diárias por Período" description={`Últimos ${periodo} dias`} accent="#C084FC">
                  <TimeSeriesPanel data={ultimosN(series.diariasPorPeriodo, periodo)} color="#C084FC" formatValue={fmtBRL} emptyLabel="Sem diárias no período." />
                </SectionCard>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default GestaoOperacionalDashboard;
