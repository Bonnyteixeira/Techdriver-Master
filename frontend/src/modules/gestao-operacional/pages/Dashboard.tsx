import React, { useEffect, useState } from "react";
import { Wallet, Users, Building2, Landmark, Clock3, CheckCircle2, Repeat, AlertTriangle, CalendarCheck, CalendarClock, TrendingUp } from "lucide-react";
import { dashboardOperacionalService, IndicadoresOperacionais, SeriesOperacionais } from "../../../services/gestao-operacional.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import MiniBarChart from "../../financeiro/components/MiniBarChart";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, fmtBRL } from "../components/shared";

const ultimos7 = (serie: { data: string; valor: number }[]) =>
  serie.slice(-7).map((s) => ({ label: new Date(s.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), value: s.valor }));

const GestaoOperacionalDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [indicadores, setIndicadores] = useState<IndicadoresOperacionais | null>(null);
  const [series, setSeries] = useState<SeriesOperacionais | null>(null);
  const [loading, setLoading] = useState(true);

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
            <StatTile icon={<Wallet size={16} />} label="Saldo Total Operacional" value={fmtBRL(indicadores.saldoTotalOperacional)} accent="text-[#0055FF]" />
            <StatTile icon={<Users size={16} />} label="Saldo Motoristas" value={fmtBRL(indicadores.saldoMotoristas)} accent="text-emerald-400" />
            <StatTile icon={<Building2 size={16} />} label="Saldo Franquia" value={fmtBRL(indicadores.saldoFranquia)} accent="text-amber-400" />
            <StatTile icon={<Landmark size={16} />} label="Saldo Matriz" value={fmtBRL(indicadores.saldoMatriz)} accent="text-purple-400" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile icon={<Clock3 size={16} />} label="Saques Pendentes" value={fmtBRL(indicadores.saquesPendentes.valor)} sub={`${indicadores.saquesPendentes.quantidade} solicitação(ões)`} accent="text-amber-400" />
            <StatTile icon={<CheckCircle2 size={16} />} label="Saques Processados" value={fmtBRL(indicadores.saquesProcessados.valor)} sub={`${indicadores.saquesProcessados.quantidade} pago(s)`} accent="text-emerald-400" />
            <StatTile icon={<Repeat size={16} />} label="Assinaturas Ativas" value={indicadores.assinaturasAtivas} accent="text-[#0055FF]" />
            <StatTile icon={<AlertTriangle size={16} />} label="Assinaturas Inadimplentes" value={indicadores.assinaturasInadimplentes} accent="text-red-400" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile icon={<CalendarCheck size={16} />} label="Diárias Pagas" value={fmtBRL(indicadores.diariasPagas.valor)} sub={`${indicadores.diariasPagas.quantidade} diária(s)`} accent="text-emerald-400" />
            <StatTile icon={<CalendarClock size={16} />} label="Diárias Pendentes" value={fmtBRL(indicadores.diariasPendentes.valor)} sub={`${indicadores.diariasPendentes.quantidade} diária(s)`} accent="text-amber-400" />
            <StatTile icon={<TrendingUp size={16} />} label="Receita Operacional" value={fmtBRL(indicadores.receitaOperacional)} accent="text-[#0055FF]" />
            <StatTile icon={<TrendingUp size={16} />} label="Receita Franquia / Matriz" value={`${fmtBRL(indicadores.receitaFranquia)} / ${fmtBRL(indicadores.receitaMatriz)}`} accent="text-purple-400" />
          </div>

          {series && (
            <div className="grid gap-4 md:grid-cols-2">
              <SectionCard title="Receita por Período" description="Últimos 7 dias">
                <MiniBarChart data={ultimos7(series.receitaPorPeriodo)} />
              </SectionCard>
              <SectionCard title="Saques por Período" description="Últimos 7 dias">
                <MiniBarChart data={ultimos7(series.saquesPorPeriodo)} />
              </SectionCard>
              <SectionCard title="Repasses por Período" description="Últimos 7 dias">
                <MiniBarChart data={ultimos7(series.repassesPorPeriodo)} />
              </SectionCard>
              <SectionCard title="Diárias por Período" description="Últimos 7 dias">
                <MiniBarChart data={ultimos7(series.diariasPorPeriodo)} />
              </SectionCard>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default GestaoOperacionalDashboard;
