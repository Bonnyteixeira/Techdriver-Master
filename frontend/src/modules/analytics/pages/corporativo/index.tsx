import React, { useEffect, useState } from "react";
import { Building2, Users, Briefcase, DollarSign, Layers } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getCorporativoAnalytics, CorporativoAnalyticsData } from "../../../../services/analytics-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const CorporativoAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<CorporativoAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getCorporativoAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Corporativo" subtitle="Indicadores de empresas conveniadas e uso corporativo da plataforma." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Building2 size={18} />} label="Empresas Conveniadas" value={loading ? "—" : dados!.empresasConveniadas} accent="#3C82FF" />
        <StatTile icon={<Users size={18} />} label="Funcionários Ativos" value={loading ? "—" : dados!.funcionariosAtivos} accent="#38BDF8" />
        <StatTile icon={<Briefcase size={18} />} label="Corridas Corporativas" value={loading ? "—" : dados!.corridasCorporativas} accent="#C084FC" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Corporativa" value={loading ? "—" : fmtBRL(dados!.receitaCorporativa)} accent="#34D399" />
        <StatTile icon={<Layers size={18} />} label="Centros de Custo" value={loading ? "—" : dados!.centrosCusto} accent="#FBBF24" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita por Empresa" accent="#0055FF">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.receitaPorEmpresa} />}</SectionCard>
        <SectionCard title="Empresas Mais Ativas" description="Ranking por volume de corridas corporativas." accent="#C084FC">
          {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.empresasMaisAtivas} formatValue={(v) => `${v} corridas`} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default CorporativoAnalyticsPage;
