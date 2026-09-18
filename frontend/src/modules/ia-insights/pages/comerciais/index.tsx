import React, { useMemo } from "react";
import { Trophy, TrendingDown, Rocket, Building2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, OportunidadeCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { useComercialInsights } from "../../engine/hooks";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";

const InsightsComerciais: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = useComercialInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const visaoDeRede = rede.isMaster && !rede.tenantId;

  const ordenadas = useMemo(() => [...stats.franquias].sort((a, b) => b.receitaMes - a.receitaMes), [stats.franquias]);
  const crescimento = ordenadas.filter((f) => f.variacaoPct >= 20);
  const queda = ordenadas.filter((f) => f.variacaoPct <= -20);

  const graficoReceitaPorUnidade = ordenadas.slice(0, 10).map((f) => ({ label: f.nome, value: f.receitaMes, color: "#0055FF" }));

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights Comerciais" subtitle="Desempenho e potencial de expansão da rede de Franquias." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a análise comercial" moduloLabel="Financeiro" />}
      {erro && <ErroColetaState dominio="Comercial" />}

      {!visaoDeRede && ordenadas.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile icon={<Building2 size={18} />} label="Receita do Mês" value={loading ? "—" : fmtBRL(ordenadas[0].receitaMes)} accent="text-emerald-400" />
          <StatTile icon={<TrendingDown size={18} />} label="Variação vs. Mês Anterior" value={loading ? "—" : `${ordenadas[0].variacaoPct >= 0 ? "+" : ""}${ordenadas[0].variacaoPct.toFixed(1)}%`} accent={ordenadas[0].variacaoPct >= 0 ? "text-emerald-400" : "text-red-400"} />
        </div>
      )}

      {visaoDeRede && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile icon={<Trophy size={18} />} label="Melhor Desempenho" value={loading ? "—" : ordenadas[0]?.nome ?? "—"} accent="text-emerald-400" />
            <StatTile icon={<TrendingDown size={18} />} label="Menor Desempenho" value={loading ? "—" : ordenadas[ordenadas.length - 1]?.nome ?? "—"} accent="text-red-400" />
            <StatTile icon={<Rocket size={18} />} label="Cidades com Potencial de Reativação" value={loading ? "—" : stats.cidadesInativas.length} accent="text-amber-400" />
          </div>

          <SectionCard title="Receita por Unidade" description="Franquias ordenadas por receita do mês.">
            {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={graficoReceitaPorUnidade} />}
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Franquias em Crescimento" description="Receita ≥ 20% acima do mês anterior.">
              {loading ? <EmptyState label="Carregando..." /> : crescimento.length === 0 ? <EmptyState label="Nenhuma franquia em crescimento acelerado." /> : (
                <ul className="space-y-2 text-sm">
                  {crescimento.map((f) => (
                    <li key={f.tenantId} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                      <span className="font-medium text-white">{f.nome}</span>
                      <span className="font-semibold text-emerald-400">+{f.variacaoPct.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
            <SectionCard title="Franquias em Queda" description="Receita ≤ 20% abaixo do mês anterior.">
              {loading ? <EmptyState label="Carregando..." /> : queda.length === 0 ? <EmptyState label="Nenhuma franquia em queda relevante." /> : (
                <ul className="space-y-2 text-sm">
                  {queda.map((f) => (
                    <li key={f.tenantId} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                      <span className="font-medium text-white">{f.nome}</span>
                      <span className="font-semibold text-red-400">{f.variacaoPct.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </>
      )}

      <SectionCard title="Oportunidades Comerciais">
        {loading ? <EmptyState label="Processando..." /> : analise.oportunidades.length === 0 ? <EmptyState label="Nenhuma oportunidade identificada no momento." /> : (
          <div className="grid gap-3 md:grid-cols-2">{analise.oportunidades.map((o) => <OportunidadeCard key={o.id} oportunidade={o} />)}</div>
        )}
      </SectionCard>

      <SectionCard title="Análises da IA">
        {loading ? <EmptyState label="Processando..." /> : analise.insights.length === 0 ? <EmptyState label="Nenhum insight comercial no momento." /> : (
          <div className="space-y-2.5">{analise.insights.map((i) => <InsightFeedCard key={i.id} insight={i} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsComerciais;
