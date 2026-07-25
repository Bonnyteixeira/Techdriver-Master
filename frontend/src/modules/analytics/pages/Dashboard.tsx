import React, { useEffect, useState } from "react";
import {
  Car, Users, UserCircle, DollarSign, Wallet, Receipt, Percent, XCircle, Clock, Timer,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { getExecutivo, ExecutivoData } from "../../../services/analytics.service";
import MiniBarChart from "../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../components/shared";

const AnalyticsDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<ExecutivoData | null>(null);

  useEffect(() => {
    setLoading(true);
    getExecutivo(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Dashboard Executivo" subtitle="Business Intelligence consolidado da rede TechDriver — indicadores estratégicos, operacionais, financeiros e comerciais." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Car size={18} />} label="Corridas Hoje" value={loading ? "—" : dados!.corridasHoje} accent="text-[#3C82FF]" />
        <StatTile icon={<Car size={18} />} label="Corridas no Mês" value={loading ? "—" : dados!.corridasMes} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading ? "—" : dados!.motoristasAtivos} accent="text-sky-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Online" value={loading ? "—" : dados!.motoristasOnline} accent="text-emerald-400" />
        <StatTile icon={<UserCircle size={18} />} label="Passageiros Ativos" value={loading ? "—" : dados!.passageirosAtivos} accent="text-purple-400" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Bruta" value={loading ? "—" : fmtBRL(dados!.receitaBruta)} accent="text-emerald-400" />
        <StatTile icon={<Wallet size={18} />} label="Receita Líquida" value={loading ? "—" : fmtBRL(dados!.receitaLiquida)} accent="text-emerald-400" />
        <StatTile icon={<Receipt size={18} />} label="Ticket Médio" value={loading ? "—" : fmtBRL(dados!.ticketMedio)} accent="text-amber-400" helpKey="analytics.ticket_medio" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Aceitação" value={loading ? "—" : `${dados!.taxaAceitacao.toFixed(1)}%`} accent="text-[#3C82FF]" />
        <StatTile icon={<XCircle size={18} />} label="Taxa de Cancelamento" value={loading ? "—" : `${dados!.taxaCancelamento.toFixed(1)}%`} accent="text-rose-400" />
        <StatTile icon={<Clock size={18} />} label="Tempo Médio de Espera" value={loading ? "—" : `${dados!.tempoMedioEspera.toFixed(1)} min`} accent="text-amber-400" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio de Corrida" value={loading ? "—" : `${dados!.tempoMedioCorrida.toFixed(1)} min`} accent="text-sky-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Corridas por Hora" description="Distribuição de corridas solicitadas ao longo do dia.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.corridasPorHora} formatValue={(v) => `${v}`} />}
        </SectionCard>
        <SectionCard title="Corridas por Dia" description="Últimos 14 dias.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.corridasPorDia} formatValue={(v) => `${v}`} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita por Dia" description="Últimos 14 dias.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorDia} />}
        </SectionCard>
        <SectionCard title="Comparativo Mensal" description="Receita aprovada por mês.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.comparativoMensal} />}
        </SectionCard>
      </div>

      {rede.isMaster && (
        <div className="grid gap-4 xl:grid-cols-2">
          <SectionCard title="Receita por Cidade">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorCidade} />}</SectionCard>
          <SectionCard title="Receita por Franquia">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorFranquia} />}</SectionCard>
        </div>
      )}

      <SectionCard title="Formas de Pagamento Mais Utilizadas">
        {loading ? <Carregando /> : <MiniBarChart data={dados!.formasPagamento} formatValue={(v) => `${v} corridas`} />}
      </SectionCard>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default AnalyticsDashboard;
