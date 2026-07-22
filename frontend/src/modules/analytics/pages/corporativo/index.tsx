import React, { useEffect, useState } from "react";
import { Building2, Users, Briefcase, DollarSign, Layers } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getCorporativoAnalytics, CorporativoAnalyticsData } from "../../../../services/analytics-mock.service";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";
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
        <StatTile icon={<Building2 size={18} />} label="Empresas Conveniadas" value={loading ? "—" : dados!.empresasConveniadas} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Funcionários Ativos" value={loading ? "—" : dados!.funcionariosAtivos} accent="text-sky-400" />
        <StatTile icon={<Briefcase size={18} />} label="Corridas Corporativas" value={loading ? "—" : dados!.corridasCorporativas} accent="text-purple-400" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Corporativa" value={loading ? "—" : fmtBRL(dados!.receitaCorporativa)} accent="text-emerald-400" />
        <StatTile icon={<Layers size={18} />} label="Centros de Custo" value={loading ? "—" : dados!.centrosCusto} accent="text-amber-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita por Empresa">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorEmpresa} />}</SectionCard>
        <SectionCard title="Empresas Mais Ativas" description="Ranking por volume de corridas corporativas.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.empresasMaisAtivas} formatValue={(v) => `${v} corridas`} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default CorporativoAnalyticsPage;
