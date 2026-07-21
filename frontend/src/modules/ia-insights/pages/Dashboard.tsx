import React, { useMemo } from "react";
import { Brain, Sparkles, AlertOctagon, Rocket, Building2, Banknote, Cpu, ListChecks, TrendingUp } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtNum } from "../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, EmptyState } from "../components/shared";
import {
  useOperacionalInsights, useFinanceiroInsights, useComercialInsights, useMotoristasInsights,
  usePassageirosInsights, useJuridicoInsights,
} from "../engine/hooks";
import { combinarAnalises, ordenarPorPrioridade } from "../engine/rules";

const IaInsightsDashboard: React.FC = () => {
  const rede = useRedeVisao();

  const operacional = useOperacionalInsights(rede.tenantId);
  const financeiro = useFinanceiroInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const comercial = useComercialInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const motoristas = useMotoristasInsights(rede.tenantId);
  const passageiros = usePassageirosInsights(rede.tenantId);
  const juridico = useJuridicoInsights(rede.tenantId, rede.isMaster, rede.tenants);

  const carregando = operacional.loading || financeiro.loading || comercial.loading || motoristas.loading || passageiros.loading || juridico.loading;

  const analise = useMemo(
    () => combinarAnalises(operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise),
    [operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise],
  );

  const feed = useMemo(() => ordenarPorPrioridade(analise.insights), [analise.insights]);

  const alertasCriticos = analise.alertas.filter((a) => a.nivel === "CRITICA").length;
  const recomendacoesAtivas = analise.insights.filter((i) => i.prioridade === "ALTA" || i.prioridade === "CRITICA").length + analise.oportunidades.length;
  const tendencias = analise.insights.filter((i) => i.prioridade === "BAIXA").length;
  const analisesProcessadas = analise.insights.length + analise.alertas.length + analise.oportunidades.length;

  const franquiasEmAtencao = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return null;
    const nomes = new Set<string>();
    analise.alertas.filter((a) => (a.nivel === "CRITICA" || a.nivel === "ALTA") && a.tenantNome).forEach((a) => nomes.add(a.tenantNome!));
    return nomes.size;
  }, [analise.alertas, rede.isMaster, rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="IA & Insights" subtitle="Centro de inteligência operacional — dados da rede transformados em decisões." />
      <IaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Sparkles size={18} />} label="Insights Gerados" value={carregando ? "—" : fmtNum(analise.insights.length)} accent="text-[#3C82FF]" />
        <StatTile icon={<AlertOctagon size={18} />} label="Alertas Críticos" value={carregando ? "—" : fmtNum(alertasCriticos)} accent="text-red-400" />
        <StatTile icon={<Rocket size={18} />} label="Oportunidades Detectadas" value={carregando ? "—" : fmtNum(analise.oportunidades.length)} accent="text-emerald-400" />
        {franquiasEmAtencao !== null && (
          <StatTile icon={<Building2 size={18} />} label="Franquias em Atenção" value={carregando ? "—" : fmtNum(franquiasEmAtencao)} accent="text-amber-400" />
        )}
        <StatTile icon={<Banknote size={18} />} label="Resultado Financeiro do Mês" value={carregando ? "—" : fmtBRL(financeiro.stats.lucroOperacional)} accent={financeiro.stats.lucroOperacional >= 0 ? "text-emerald-400" : "text-red-400"} />
        <StatTile icon={<Cpu size={18} />} label="Análises Processadas" value={carregando ? "—" : fmtNum(analisesProcessadas)} accent="text-purple-400" />
        <StatTile icon={<ListChecks size={18} />} label="Recomendações Ativas" value={carregando ? "—" : fmtNum(recomendacoesAtivas)} accent="text-sky-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Tendências Identificadas" value={carregando ? "—" : fmtNum(tendencias)} accent="text-[#3C82FF]" />
      </div>

      <SectionCard title="Feed Inteligente" description="Insights gerados automaticamente a partir dos dados da operação, ordenados por prioridade.">
        {carregando ? (
          <EmptyState label="Processando dados da operação..." />
        ) : feed.length === 0 ? (
          <div className="flex items-center gap-2 py-8 text-sm text-neutral-500">
            <Brain size={16} /> Nenhum insight relevante no momento — a operação está estável.
          </div>
        ) : (
          <div className="space-y-2.5">
            {feed.slice(0, 20).map((insight) => <InsightFeedCard key={insight.id} insight={insight} />)}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default IaInsightsDashboard;
