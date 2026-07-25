import React, { useEffect, useState } from "react";
import { Megaphone, TrendingUp, Gift, Users, Award } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getMarketingAnalytics, MarketingAnalyticsData } from "../../../../services/analytics-mock.service";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const MarketingAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<MarketingAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getMarketingAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Marketing & Promoções" subtitle="Desempenho de campanhas, cashback, indicações e bônus." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Megaphone size={18} />} label="Campanhas Ativas" value={loading ? "—" : dados!.campanhasAtivas} accent="text-[#3C82FF]" />
        <StatTile icon={<TrendingUp size={18} />} label="Conversões" value={loading ? "—" : dados!.conversoes} accent="text-emerald-400" helpKey="analytics.conversoes" />
        <StatTile icon={<Gift size={18} />} label="Cashback Utilizado" value={loading ? "—" : fmtBRL(dados!.cashbackUtilizado)} accent="text-amber-400" />
        <StatTile icon={<Users size={18} />} label="Indicações Convertidas" value={loading ? "—" : dados!.indicacoesConvertidas} accent="text-purple-400" />
        <StatTile icon={<Award size={18} />} label="Bônus de Motoristas" value={loading ? "—" : dados!.bonusMotoristas} accent="text-sky-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="ROI das Campanhas" description="Receita gerada por conversão.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.roiCampanhas} />}
        </SectionCard>
        <SectionCard title="Receita Gerada por Campanha">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.receitaGerada} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default MarketingAnalyticsPage;
