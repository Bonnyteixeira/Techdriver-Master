import React, { useEffect, useState } from "react";
import { DollarSign, Wallet, Receipt, Landmark, TrendingUp, Percent, AlertTriangle } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getFinanceiro, FinanceiroData } from "../../../../services/analytics-mock.service";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const FinanceiroAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<FinanceiroData | null>(null);

  useEffect(() => {
    setLoading(true);
    getFinanceiro(rede.tenantId, rede.isMaster).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Financeiro" subtitle="Visão financeira consolidada — integrada ao Financeiro, Pagamentos e Controladoria." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
        <StatTile icon={<DollarSign size={18} />} label="Receita Bruta" value={loading ? "—" : fmtBRL(dados!.receitaBruta)} accent="text-emerald-400" />
        <StatTile icon={<Wallet size={18} />} label="Receita Líquida" value={loading ? "—" : fmtBRL(dados!.receitaLiquida)} accent="text-emerald-400" />
        <StatTile icon={<Receipt size={18} />} label="Despesas" value={loading ? "—" : fmtBRL(dados!.despesasTotal)} accent="text-rose-400" />
        <StatTile icon={<Landmark size={18} />} label="Impostos" value={loading ? "—" : fmtBRL(dados!.impostos)} accent="text-amber-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Lucro Operacional" value={loading ? "—" : fmtBRL(dados!.lucroOperacional)} accent="text-[#3C82FF]" />
        <StatTile icon={<Percent size={18} />} label="Margem Operacional" value={loading ? "—" : `${dados!.margemOperacional.toFixed(1)}%`} accent="text-sky-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Inadimplência" value={loading ? "—" : fmtBRL(dados!.inadimplencia)} accent="text-rose-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita Mensal">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaMensal} />}</SectionCard>
        <SectionCard title="Evolução Financeira" description="Receita menos despesas, por mês.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.evolucaoFinanceira} />}
        </SectionCard>
      </div>

      {rede.isMaster && (
        <div className="grid gap-4 xl:grid-cols-2">
          <SectionCard title="Receita por Franquia">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorFranquia} />}</SectionCard>
          <SectionCard title="Receita por Cidade">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaPorCidade} />}</SectionCard>
        </div>
      )}

      <SectionCard title="DRE Consolidado" description="Demonstrativo de resultado simplificado do período.">
        {loading ? <Carregando /> : (
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <tbody>
                <LinhaDre label="Receita Bruta" valor={dados!.receitaBruta} />
                <LinhaDre label="Receita Líquida (comissão da plataforma)" valor={dados!.receitaLiquida} />
                <LinhaDre label="Despesas Operacionais" valor={-dados!.despesasTotal} />
                <LinhaDre label="Impostos" valor={-dados!.impostos} />
                <LinhaDre label="Lucro Operacional" valor={dados!.lucroOperacional} destaque />
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

const LinhaDre: React.FC<{ label: string; valor: number; destaque?: boolean }> = ({ label, valor, destaque }) => (
  <tr className={`border-b border-neutral-800 last:border-0 ${destaque ? "bg-neutral-800/40" : ""}`}>
    <td className={`px-4 py-2.5 ${destaque ? "font-semibold text-white" : "text-neutral-300"}`}>{label}</td>
    <td className={`px-4 py-2.5 text-right font-semibold ${valor < 0 ? "text-rose-400" : "text-emerald-400"}`}>{fmtBRL(valor)}</td>
  </tr>
);

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default FinanceiroAnalyticsPage;
