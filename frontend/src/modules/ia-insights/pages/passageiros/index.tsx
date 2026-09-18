import React from "react";
import { UserCheck, Repeat, UserPlus, UserX, Percent } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtNum } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { usePassageirosInsights } from "../../engine/hooks";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";

const InsightsPassageiros: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = usePassageirosInsights(rede.tenantId);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights de Passageiros" subtitle="Comportamento de uso — Passageiros, Corridas e Avaliações." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a análise de passageiros" moduloLabel="Passageiros" />}
      {erro && <ErroColetaState dominio="Passageiros" />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<UserCheck size={18} />} label="Usuários Ativos" value={loading ? "—" : fmtNum(stats.ativos)} accent="text-emerald-400" />
        <StatTile icon={<Repeat size={18} />} label="Usuários Recorrentes" value={loading ? "—" : fmtNum(stats.recorrentes)} accent="text-sky-400" />
        <StatTile icon={<UserPlus size={18} />} label="Novos Usuários (mês)" value={loading ? "—" : fmtNum(stats.novos)} accent="text-[#3C82FF]" />
        <StatTile icon={<UserX size={18} />} label="Usuários Inativos" value={loading ? "—" : fmtNum(stats.inativos)} accent="text-red-400" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Retenção" value={loading ? "—" : `${stats.taxaRetencao.toFixed(1)}%`} accent="text-amber-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Concentração por Região" description="Cidade cadastrada pelo passageiro.">
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.concentracaoPorCidade} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
        <SectionCard title="Horários Preferenciais" description="Distribuição de corridas solicitadas por hora.">
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.horariosPreferenciais.map((d) => ({ ...d, label: `${d.label}h` }))} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
      </div>

      <SectionCard title="Análises da IA">
        {loading ? <EmptyState label="Processando..." /> : analise.insights.length === 0 ? <EmptyState label="Nenhum insight no momento." /> : (
          <div className="space-y-2.5">{analise.insights.map((i) => <InsightFeedCard key={i.id} insight={i} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsPassageiros;
