import React, { useMemo, useState } from "react";
import { Brain, Sparkles, AlertOctagon, Rocket, Building2, Banknote, Cpu, ListChecks, TrendingUp, TrendingDown, Minus, ShieldAlert, Activity, Car, Scale, Users, UserRound } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtNum } from "../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, EmptyState, ErroColetaState } from "../components/shared";
import { ScoreRing, RadarSaude } from "../components/health-charts";
import {
  useOperacionalInsights, useFinanceiroInsights, useComercialInsights, useMotoristasInsights,
  usePassageirosInsights, useJuridicoInsights,
} from "../engine/hooks";
import { combinarAnalises, ordenarPorPrioridade } from "../engine/rules";
import { calcularScoreSaude } from "../engine/health-score";
import { useTendencias } from "../engine/tendencias";
import { ClassificacaoSaude } from "../engine/types";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";

// Mesma paleta de ScoreRing (components/health-charts.tsx) — cor única por
// classificação, usada no preenchimento da área do radar.
const CLASSIFICACAO_HEX: Record<ClassificacaoSaude, string> = {
  "Excelente": "#34D399", "Bom": "#38BDF8", "Atenção": "#FBBF24", "Crítico": "#F87171",
};

// Mesma identidade de cor E ícone por domínio já usada em CategoriaBadge
// (components/shared.tsx) — cada dimensão do score mantém a cor/ícone com que
// já aparece no resto do módulo (Financeiro=verde/Banknote, Operacional=azul/
// Car, etc.), e o cartão segue a mesma anatomia de MetricTrendCard (ícone em
// badge colorido + label maiúsculo) do Dashboard Corporativo.
const DIMENSAO_HEX: Record<string, string> = {
  "Financeiro": "#34D399", "Operacional": "#38BDF8", "Jurídico": "#C084FC", "Motoristas": "#22D3EE", "Passageiros": "#F472B6",
};
const DIMENSAO_ICONE: Record<string, React.ReactNode> = {
  "Financeiro": <Banknote size={14} />, "Operacional": <Car size={14} />, "Jurídico": <Scale size={14} />,
  "Motoristas": <Users size={14} />, "Passageiros": <UserRound size={14} />,
};

const JANELAS: (30 | 90 | 180)[] = [30, 90, 180];

const IaInsightsDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [janela, setJanela] = useState<30 | 90 | 180>(30);

  const operacional = useOperacionalInsights(rede.tenantId);
  const financeiro = useFinanceiroInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const comercial = useComercialInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const motoristas = useMotoristasInsights(rede.tenantId);
  const passageiros = usePassageirosInsights(rede.tenantId);
  const juridico = useJuridicoInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const { tendencias, loading: loadingTendencias } = useTendencias(rede.tenantId, janela);

  const carregando = operacional.loading || financeiro.loading || comercial.loading || motoristas.loading || passageiros.loading || juridico.loading;
  const algumErro = operacional.erro || financeiro.erro || comercial.erro || motoristas.erro || passageiros.erro || juridico.erro;

  const analise = useMemo(
    () => combinarAnalises(operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise),
    [operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise],
  );

  const feed = useMemo(() => ordenarPorPrioridade(analise.insights), [analise.insights]);

  const alertasCriticos = analise.alertas.filter((a) => a.nivel === "CRITICA").length;
  const recomendacoesAtivas = analise.insights.filter((i) => i.prioridade === "ALTA" || i.prioridade === "CRITICA").length + analise.oportunidades.length;
  const tendenciasBaixas = analise.insights.filter((i) => i.prioridade === "BAIXA").length;
  const analisesProcessadas = analise.insights.length + analise.alertas.length + analise.oportunidades.length;

  const franquiasEmAtencao = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return null;
    const nomes = new Set<string>();
    analise.alertas.filter((a) => (a.nivel === "CRITICA" || a.nivel === "ALTA") && a.tenantNome).forEach((a) => nomes.add(a.tenantNome!));
    return nomes.size;
  }, [analise.alertas, rede.isMaster, rede.tenantId]);

  // Score de Saúde só faz sentido pra UMA operação (franquia própria, ou uma
  // franquia específica selecionada pela Matriz) — "saúde da rede inteira"
  // como um número só esconderia mais do que mostraria; a Matriz sem franquia
  // selecionada já tem o ranking por franquia em Insights Comerciais.
  const mostrarScoreSaude = !rede.isMaster || !!rede.tenantId;
  const scoreSaude = useMemo(
    () => calcularScoreSaude(operacional.stats, financeiro.stats, juridico.stats, motoristas.stats, passageiros.stats, comercial.stats),
    [operacional.stats, financeiro.stats, juridico.stats, motoristas.stats, passageiros.stats, comercial.stats],
  );

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="IA & Insights" subtitle="Centro de inteligência operacional — dados da rede transformados em decisões." />
      <IaTopNav />
      <RedeVisaoBar />
      {algumErro && <ErroColetaState />}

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
        <StatTile icon={<TrendingUp size={18} />} label="Tendências Identificadas" value={carregando ? "—" : fmtNum(tendenciasBaixas)} accent="text-[#3C82FF]" />
      </div>

      {mostrarScoreSaude && (
        <SectionCard title="Score de Saúde da Franquia" description="Nota única 0–100 combinando Financeiro, Operacional, Jurídico, Motoristas e Passageiros — regra determinística, sem IA generativa.">
          {carregando ? <EmptyState label="Calculando..." /> : (
            <div className="grid gap-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
              <div className="flex justify-center">
                <ScoreRing total={scoreSaude.total} classificacao={scoreSaude.classificacao} />
              </div>
              <div className="flex justify-center">
                <RadarSaude dimensoes={scoreSaude.dimensoes} cor={CLASSIFICACAO_HEX[scoreSaude.classificacao]} />
              </div>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1 lg:gap-2.5">
                {scoreSaude.dimensoes.map((d) => {
                  const cor = DIMENSAO_HEX[d.nome];
                  return (
                    <div key={d.nome} className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3 transition-colors duration-200 hover:border-neutral-700">
                      <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${cor}1A`, color: cor }}>
                            {DIMENSAO_ICONE[d.nome]}
                          </span>
                          <p className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">{d.nome}</p>
                        </div>
                        <span
                          className="inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ borderColor: `${cor}55`, backgroundColor: `${cor}1A`, color: cor }}
                        >
                          peso {d.peso}
                        </span>
                      </div>
                      <p className="mt-2 text-2xl font-bold leading-none text-white">{Math.round(d.pontuacao)}<span className="text-xs font-medium text-neutral-500">/100</span></p>
                      <p className="mt-1.5 truncate text-[11px] text-neutral-500" title={d.motivo}>{d.motivo}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard
        title="Tendências"
        description="Séries reais (semanal para corridas, mensal para receita) — sem previsão estatística, só comparação com a janela anterior equivalente."
        actions={
          <div className="flex gap-1.5">
            {JANELAS.map((j) => (
              <button
                key={j}
                onClick={() => setJanela(j)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${janela === j ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
              >
                {j}d
              </button>
            ))}
          </div>
        }
      >
        {loadingTendencias ? <EmptyState label="Calculando..." /> : tendencias.length === 0 ? (
          <EmptyState label="Nenhum domínio com tendência habilitado para esta operação." />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {tendencias.map((t) => {
              const cor = t.indicador === "Receita Mensal" ? "#34D399" : "#38BDF8";
              return (
                <div key={t.indicador} className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3.5 transition-colors duration-200 hover:border-neutral-700">
                  <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 text-sm font-semibold text-white">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${cor}1A`, color: cor }}>
                        <Activity size={14} />
                      </span>
                      {t.indicador}
                    </p>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
                        t.direcao === "CRESCIMENTO" ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300"
                        : t.direcao === "QUEDA" ? "border-red-800/40 bg-red-500/10 text-red-300"
                        : "border-neutral-700 bg-neutral-800/60 text-neutral-400"
                      }`}
                    >
                      {t.direcao === "CRESCIMENTO" ? <TrendingUp size={11} /> : t.direcao === "QUEDA" ? <TrendingDown size={11} /> : <Minus size={11} />}
                      {t.variacaoPct !== null ? `${t.variacaoPct >= 0 ? "+" : ""}${t.variacaoPct.toFixed(1)}%` : "—"}
                    </span>
                  </div>
                  {t.risco && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-400"><ShieldAlert size={11} /> Risco {t.risco === "OPERACIONAL" ? "operacional" : "financeiro"}</p>
                  )}
                  <p className="mt-1 text-xs text-neutral-500">{t.comentario}</p>
                  <div className="mt-3">
                    <TimeSeriesPanel
                      data={t.serie.map((p) => ({ label: p.data.slice(5), value: p.valor }))}
                      color={cor}
                      formatValue={(v) => (t.indicador === "Receita Mensal" ? fmtBRL(v) : fmtNum(v))}
                      altura={160}
                      rotuloMedia={t.indicador === "Receita Mensal" ? "Média mensal" : "Média semanal"}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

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
