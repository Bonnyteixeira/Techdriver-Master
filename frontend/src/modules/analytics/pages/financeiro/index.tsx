import React, { useEffect, useState } from "react";
import { DollarSign, Wallet, Receipt, Landmark, TrendingUp, Percent, AlertTriangle } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getFinanceiroReal, FinanceiroRealData } from "../../../../services/analytics.service";
import { despesasService } from "../../../../services/controladoria-mock.service";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

interface DespesasResumo {
  despesasTotal: number;
  impostos: number;
  inadimplencia: number;
  evolucaoFinanceira: BarDatum[];
}

// Despesas ainda não têm entidade própria no backend (Controladoria segue
// mock) — a única parte não-real desta tela. O resto (receita, receita por
// franquia/cidade) vem de analytics.service.ts (real, SQL agregado).
async function carregarDespesas(tenantId: string | undefined, receitaMensal: BarDatum[]): Promise<DespesasResumo> {
  const despesas = await despesasService.list(tenantId);
  const pagas = despesas.filter((d) => d.status === "PAGO");
  const despesasTotal = pagas.reduce((acc, d) => acc + d.valor, 0);
  const impostos = pagas.filter((d) => d.categoria.toLowerCase().includes("imposto")).reduce((acc, d) => acc + d.valor, 0);
  const inadimplencia = despesas.filter((d) => d.status === "VENCIDO").reduce((acc, d) => acc + d.valor, 0);

  const despesaMensal = new Map<string, number>();
  pagas.forEach((d) => {
    const chave = new Date(d.dataPagamento ?? d.competencia).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    despesaMensal.set(chave, (despesaMensal.get(chave) ?? 0) + d.valor);
  });
  const receitaMensalMap = new Map(receitaMensal.map((r) => [r.label, r.value]));
  const meses = Array.from(new Set([...receitaMensalMap.keys(), ...despesaMensal.keys()])).slice(-6);
  const evolucaoFinanceira: BarDatum[] = meses.map((m) => ({ label: m, value: (receitaMensalMap.get(m) ?? 0) - (despesaMensal.get(m) ?? 0), color: "#00C896" }));

  return { despesasTotal, impostos, inadimplencia, evolucaoFinanceira };
}

const FinanceiroAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<FinanceiroRealData | null>(null);
  const [despesas, setDespesas] = useState<DespesasResumo | null>(null);

  useEffect(() => {
    setLoading(true);
    getFinanceiroReal(rede.tenantId).then(async (real) => {
      setDados(real);
      setDespesas(await carregarDespesas(rede.tenantId, real.receitaMensal));
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const receitaLiquida = dados?.receitaLiquida ?? 0;
  const despesasTotal = despesas?.despesasTotal ?? 0;
  const impostos = despesas?.impostos ?? 0;
  const lucroOperacional = receitaLiquida - despesasTotal;
  const margemOperacional = dados?.receitaBruta ? (lucroOperacional / dados.receitaBruta) * 100 : 0;

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Financeiro" subtitle="Visão financeira consolidada — integrada ao Financeiro, Pagamentos e Controladoria." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
        <StatTile icon={<DollarSign size={18} />} label="Receita Bruta" value={loading ? "—" : fmtBRL(dados!.receitaBruta)} accent="text-emerald-400" />
        <StatTile icon={<Wallet size={18} />} label="Receita Líquida" value={loading ? "—" : fmtBRL(receitaLiquida)} accent="text-emerald-400" />
        <StatTile icon={<Receipt size={18} />} label="Despesas" value={loading ? "—" : fmtBRL(despesasTotal)} accent="text-rose-400" />
        <StatTile icon={<Landmark size={18} />} label="Impostos" value={loading ? "—" : fmtBRL(impostos)} accent="text-amber-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Lucro Operacional" value={loading ? "—" : fmtBRL(lucroOperacional)} accent="text-[#3C82FF]" />
        <StatTile icon={<Percent size={18} />} label="Margem Operacional" value={loading ? "—" : `${margemOperacional.toFixed(1)}%`} accent="text-sky-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Inadimplência" value={loading ? "—" : fmtBRL(despesas?.inadimplencia ?? 0)} accent="text-rose-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita Mensal">{loading ? <Carregando /> : <MiniBarChart data={dados!.receitaMensal} />}</SectionCard>
        <SectionCard title="Evolução Financeira" description="Receita menos despesas, por mês.">
          {loading ? <Carregando /> : <MiniBarChart data={despesas!.evolucaoFinanceira} />}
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
                <LinhaDre label="Receita Líquida (comissão da plataforma)" valor={receitaLiquida} />
                <LinhaDre label="Despesas Operacionais" valor={-despesasTotal} />
                <LinhaDre label="Impostos" valor={-impostos} />
                <LinhaDre label="Lucro Operacional" valor={lucroOperacional} destaque />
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
