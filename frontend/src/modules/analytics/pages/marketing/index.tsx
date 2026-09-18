import React, { useEffect, useState } from "react";
import { Megaphone, TrendingUp, Gift, Users, Award } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getMarketingAnalytics, MarketingAnalyticsData } from "../../../../services/analytics-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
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
        <StatTile icon={<Megaphone size={18} />} label="Campanhas Ativas" value={loading ? "—" : dados!.campanhasAtivas} accent="#3C82FF" />
        <StatTile icon={<TrendingUp size={18} />} label="Conversões" value={loading ? "—" : dados!.conversoes} accent="#34D399" helpKey="analytics.conversoes" />
        <StatTile icon={<Gift size={18} />} label="Cashback Utilizado" value={loading ? "—" : fmtBRL(dados!.cashbackUtilizado)} accent="#FBBF24" />
        <StatTile icon={<Users size={18} />} label="Indicações Convertidas" value={loading ? "—" : dados!.indicacoesConvertidas} accent="#C084FC" />
        <StatTile icon={<Award size={18} />} label="Bônus de Motoristas" value={loading ? "—" : dados!.bonusMotoristas} accent="#38BDF8" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="ROI das Campanhas" description="Receita gerada por conversão." accent="#0055FF">
          {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.roiCampanhas} />}
        </SectionCard>
        <SectionCard title="Receita Gerada por Campanha" accent="#00C896">
          {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.receitaGerada} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default MarketingAnalyticsPage;
