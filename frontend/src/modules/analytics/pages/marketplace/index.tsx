import React, { useEffect, useState } from "react";
import { ShoppingCart, Package, Wrench, Percent } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getMarketplaceAnalytics, MarketplaceAnalyticsData } from "../../../../services/analytics-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const MarketplaceAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<MarketplaceAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getMarketplaceAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Marketplace" subtitle="Vendas, produtos, serviços, parceiros e comissões do Marketplace TechDriver." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<ShoppingCart size={18} />} label="Pedidos" value={loading ? "—" : dados!.pedidos} accent="#3C82FF" />
        <StatTile icon={<Package size={18} />} label="Produtos Ativos" value={loading ? "—" : dados!.produtos} accent="#38BDF8" />
        <StatTile icon={<Wrench size={18} />} label="Serviços Ativos" value={loading ? "—" : dados!.servicos} accent="#C084FC" />
        <StatTile icon={<Percent size={18} />} label="Comissões" value={loading ? "—" : fmtBRL(dados!.comissoes)} accent="#FBBF24" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Vendas por Categoria" accent="#0055FF">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.vendasPorCategoria} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Receita por Produto/Serviço" accent="#F59E0B">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.receitaPorProduto} />}</SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default MarketplaceAnalyticsPage;
