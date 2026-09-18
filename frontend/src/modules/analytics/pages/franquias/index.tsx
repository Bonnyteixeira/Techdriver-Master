import React, { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getFranquiasAnalytics, FranquiasAnalyticsData } from "../../../../services/analytics.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, SomenteMatrizAviso, StatTile } from "../../components/shared";

const FranquiasAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<FranquiasAnalyticsData | null>(null);

  useEffect(() => {
    if (!rede.isMaster) { setLoading(false); return; }
    setLoading(true);
    getFranquiasAnalytics().then(setDados).finally(() => setLoading(false));
  }, [rede.isMaster]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Franquias" subtitle="Desempenho comparado de toda a rede de franquias." />
      <AnalyticsTopNav />

      {!rede.isMaster ? <SomenteMatrizAviso recurso="A Análise de Franquias" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile icon={<Building2 size={18} />} label="Franquias Ativas" value={loading ? "—" : dados!.franquiasAtivas} accent="#3C82FF" />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Receita por Franquia" accent="#00C896">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.receitaPorFranquia} />}</SectionCard>
            <SectionCard title="Corridas por Franquia" accent="#A855F7">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.corridasPorFranquia} formatValue={(v) => `${v}`} />}</SectionCard>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Motoristas por Franquia" accent="#38BDF8">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.motoristasPorFranquia} formatValue={(v) => `${v}`} />}</SectionCard>
            <SectionCard title="Passageiros por Franquia" accent="#C084FC">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.passageirosPorFranquia} formatValue={(v) => `${v}`} />}</SectionCard>
          </div>
        </>
      )}
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default FranquiasAnalyticsPage;
