import React, { useState } from "react";
import { Gift, DollarSign, Star, Percent } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getServicosPersonalizadosAnalytics, ServicosPersonalizadosAnalyticsData } from "../../../../services/analytics-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const ServicosPersonalizadosAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [dados, setDados] = useState<ServicosPersonalizadosAnalyticsData | null>(null);

  const { loading } = useCarregamento(() => {
    return getServicosPersonalizadosAnalytics(rede.tenantId).then(setDados);
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Serviços Personalizados" subtitle="Utilização e receita gerada pelos serviços adicionais das corridas." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Gift size={18} />} label="Serviços Contratados" value={loading ? "—" : dados!.contratados} accent="#3C82FF" />
        <StatTile icon={<DollarSign size={18} />} label="Receita dos Serviços" value={loading ? "—" : fmtBRL(dados!.receitaTotal)} accent="#34D399" />
        <StatTile icon={<Star size={18} />} label="Mais Utilizado" value={loading ? "—" : (dados!.maisUtilizado ?? "—")} accent="#FBBF24" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Utilização" value={loading ? "—" : `${dados!.taxaUtilizacao}%`} accent="#38BDF8" />
      </div>

      <SectionCard title="Receita por Serviço" accent="#0055FF">
        {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.receitaPorServico} />}
      </SectionCard>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default ServicosPersonalizadosAnalyticsPage;
