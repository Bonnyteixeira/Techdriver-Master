import React, { useEffect, useState } from "react";
import { Users, UserCheck, Wifi, Percent, XCircle, Star } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getMotoristasAnalytics, MotoristasAnalyticsData } from "../../../../services/analytics.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const MotoristasAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<MotoristasAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getMotoristasAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Motoristas" subtitle="Indicadores e rankings de performance da frota de motoristas." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Users size={18} />} label="Ativos" value={loading ? "—" : dados!.ativos} accent="#34D399" />
        <StatTile icon={<UserCheck size={18} />} label="Inativos" value={loading ? "—" : dados!.inativos} accent="#A3A3A3" />
        <StatTile icon={<Wifi size={18} />} label="Online" value={loading ? "—" : dados!.online} accent="#3C82FF" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Aceitação" value={loading ? "—" : `${dados!.taxaAceitacao.toFixed(1)}%`} accent="#38BDF8" />
        <StatTile icon={<XCircle size={18} />} label="Taxa de Cancelamento" value={loading ? "—" : `${dados!.taxaCancelamento.toFixed(1)}%`} accent="#FB7185" />
        <StatTile icon={<Star size={18} />} label="Avaliação Média" value={loading ? "—" : dados!.avaliacaoMedia.toFixed(2)} accent="#FBBF24" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Top Motoristas — Maior Faturamento" accent="#34D399">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.topFaturamento} />}</SectionCard>
        <SectionCard title="Top Motoristas — Maior Quantidade de Corridas" accent="#0055FF">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.topCorridas} formatValue={(v) => `${v} corridas`} />}</SectionCard>
      </div>

      <SectionCard title="Top Motoristas — Melhores Avaliações" accent="#FBBF24">
        {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.topAvaliacoes} formatValue={(v) => v.toFixed(1)} />}
      </SectionCard>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default MotoristasAnalyticsPage;
