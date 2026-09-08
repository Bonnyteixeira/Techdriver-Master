import React from "react";
import { Banknote, TrendingDown, TrendingUp, Percent, Wallet as WalletIcon, ReceiptText } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { useFinanceiroInsights } from "../../engine/hooks";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";

const InsightsFinanceiros: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = useFinanceiroInsights(rede.tenantId, rede.isMaster, rede.tenants);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights Financeiros" subtitle="Leitura estratégica de Financeiro, Pagamentos, Controladoria e DRE." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a análise financeira" moduloLabel="Controladoria" />}
      {erro && <ErroColetaState dominio="Financeiro" />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita Total do Mês" value={loading ? "—" : fmtBRL(stats.receitaMes)} accent="text-emerald-400" />
        <StatTile icon={<ReceiptText size={18} />} label="Despesas Totais do Mês" value={loading ? "—" : fmtBRL(stats.despesaMes)} accent="text-red-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Lucro Operacional" value={loading ? "—" : fmtBRL(stats.lucroOperacional)} accent={stats.lucroOperacional >= 0 ? "text-[#3C82FF]" : "text-red-400"} />
        <StatTile icon={<Percent size={18} />} label="Margem Operacional" value={loading ? "—" : `${stats.margemLiquida.toFixed(1)}%`} accent="text-amber-400" />
        <StatTile icon={<WalletIcon size={18} />} label="Fluxo de Caixa" value={loading ? "—" : fmtBRL(stats.fluxoCaixa)} accent={stats.fluxoCaixa >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<TrendingDown size={18} />} label="Despesas — Mês Anterior" value={loading ? "—" : fmtBRL(stats.despesaMesAnterior)} accent="text-neutral-400" />
      </div>

      <SectionCard title="Receita x Despesa" description="Mês atual comparado ao anterior.">
        {loading ? <EmptyState label="Carregando..." /> : (
          <MiniBarChart data={[
            { label: "Receita — Mês Atual", value: stats.receitaMes, color: "#10B981" },
            { label: "Receita — Mês Anterior", value: stats.receitaMesAnterior, color: "#0EA5E9" },
            { label: "Despesa — Mês Atual", value: stats.despesaMes, color: "#EF4444" },
            { label: "Despesa — Mês Anterior", value: stats.despesaMesAnterior, color: "#F59E0B" },
          ]} />
        )}
      </SectionCard>

      <SectionCard title="Análises da IA" description="Leitura automática de tendências financeiras.">
        {loading ? <EmptyState label="Processando..." /> : analise.insights.length === 0 ? <EmptyState label="Nenhum insight financeiro no momento." /> : (
          <div className="space-y-2.5">{analise.insights.map((i) => <InsightFeedCard key={i.id} insight={i} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsFinanceiros;
