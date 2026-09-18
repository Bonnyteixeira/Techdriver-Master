import React, { useEffect, useState } from "react";
import { DollarSign, Wallet, Receipt, Landmark, TrendingUp, Percent, Layers } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getFinanceiroReal, FinanceiroRealData } from "../../../../services/analytics.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

// Gate 10 (G10-03) — esta tela NÃO calcula nada. Volume transacionado, receita
// por franquia/cidade vêm de GET /analytics/financeiro (SQL agregado); o bloco
// DRE (impostos, custos, despesas, resultado, margem) vem do MESMO motor oficial
// da Controladoria que alimenta GET /controladoria/dre. Sem mock, sem reduce.
const FinanceiroAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<FinanceiroRealData | null>(null);

  useEffect(() => {
    setLoading(true);
    getFinanceiroReal(rede.tenantId)
      .then(setDados)
      .finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const dre = dados?.dre;

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="Financeiro"
        subtitle="Volume transacionado + DRE oficial da Controladoria (mesmo motor de fechamento de período)."
      />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<DollarSign size={18} />} label="Volume Transacionado (GMV)" value={loading || !dados ? "—" : fmtBRL(dados.receitaBruta)} accent="#34D399" />
        <StatTile icon={<Wallet size={18} />} label="Receita da Plataforma" value={loading || !dre ? "—" : fmtBRL(dre.receitaBrutaPlataforma)} accent="#34D399" />
        <StatTile icon={<Landmark size={18} />} label={`Impostos (${dre?.aliquotaImpostos ?? 0}%)`} value={loading || !dre ? "—" : fmtBRL(dre.impostos)} accent="#FBBF24" />
        <StatTile icon={<Wallet size={18} />} label="Receita Líquida" value={loading || !dre ? "—" : fmtBRL(dre.receitaLiquida)} accent="#34D399" />
        <StatTile icon={<Layers size={18} />} label="Custos" value={loading || !dre ? "—" : fmtBRL(dre.custos)} accent="#FB7185" />
        <StatTile icon={<Receipt size={18} />} label="Despesas" value={loading || !dre ? "—" : fmtBRL(dre.despesas)} accent="#FB7185" />
        <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={loading || !dre ? "—" : fmtBRL(dre.resultadoOperacional)} accent="#3C82FF" />
        <StatTile icon={<Percent size={18} />} label="Margem Operacional" value={loading || !dre ? "—" : `${dre.margemOperacional.toFixed(1)}%`} accent="#38BDF8" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Receita Mensal" description="Volume transacionado aprovado, últimos 6 meses." accent="#0055FF">
          {loading || !dados ? <Carregando /> : <AnalyticsBarChart data={dados.receitaMensal} />}
        </SectionCard>
        {rede.isMaster ? (
          <SectionCard title="Receita por Franquia" accent="#A855F7">
            {loading || !dados ? <Carregando /> : <AnalyticsBarChart data={dados.receitaPorFranquia} />}
          </SectionCard>
        ) : (
          <SectionCard title="Receita por Cidade" accent="#00C896">
            {loading || !dados ? <Carregando /> : <AnalyticsBarChart data={dados.receitaPorCidade} />}
          </SectionCard>
        )}
      </div>

      {rede.isMaster && (
        <SectionCard title="Receita por Cidade" accent="#00C896">
          {loading || !dados ? <Carregando /> : <AnalyticsBarChart data={dados.receitaPorCidade} />}
        </SectionCard>
      )}

      <SectionCard
        title="DRE Consolidado"
        description={dre ? `Demonstrativo oficial — período ${dre.periodo}, regime de ${dre.regime}, escopo ${dre.escopo === "REDE" ? "rede" : "franquia"}.` : "Demonstrativo de resultado oficial do período."}
        accent="#F59E0B"
      >
        {loading || !dre ? (
          <Carregando />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <tbody>
                <LinhaDre label="Receita Bruta da Plataforma" valor={dre.receitaBrutaPlataforma} />
                {dre.linhas.map((l, i) => (
                  <LinhaDre key={`${l.conta}-${i}`} label={l.conta} valor={l.valor} />
                ))}
                <LinhaDre label="(=) Receita Líquida" valor={dre.receitaLiquida} />
                <LinhaDre label="(-) Custos" valor={-dre.custos} />
                <LinhaDre label="(-) Despesas" valor={-dre.despesas} />
                <LinhaDre label="(=) Resultado Operacional" valor={dre.resultadoOperacional} destaque />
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
