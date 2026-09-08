import React from "react";
import { UserCheck, UserX, FileWarning, Star } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtNum } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, OportunidadeCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { useMotoristasInsights } from "../../engine/hooks";

const InsightsMotoristas: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = useMotoristasInsights(rede.tenantId);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights de Motoristas" subtitle="Frota, documentação e desempenho — Motoristas, Veículos e Documentação." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a análise de motoristas" moduloLabel="Motoristas" />}
      {erro && <ErroColetaState dominio="Motoristas" />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<UserCheck size={18} />} label="Motoristas Ativos" value={loading ? "—" : fmtNum(stats.ativos)} accent="text-emerald-400" />
        <StatTile icon={<UserX size={18} />} label="Motoristas Inativos" value={loading ? "—" : fmtNum(stats.inativos)} accent="text-red-400" />
        <StatTile icon={<FileWarning size={18} />} label="Documentação Vencendo" value={loading ? "—" : fmtNum(stats.documentacaoVencendo.length)} accent="text-amber-400" />
        <StatTile icon={<Star size={18} />} label="Melhor Avaliação" value={loading ? "—" : stats.melhoresAvaliacoes[0] ? `${stats.melhoresAvaliacoes[0].rating.toFixed(1)} ★` : "—"} accent="text-yellow-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Melhores Avaliações">
          {loading ? <EmptyState label="Carregando..." /> : stats.melhoresAvaliacoes.length === 0 ? <EmptyState label="Sem avaliações suficientes." /> : (
            <ul className="space-y-2 text-sm">
              {stats.melhoresAvaliacoes.map((m) => (
                <li key={m.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                  <span className="font-medium text-white">{m.nome}</span>
                  <span className="flex items-center gap-1 font-semibold text-yellow-400"><Star size={13} /> {m.rating.toFixed(1)}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Maior Taxa de Cancelamento" description="Motoristas com no mínimo 3 corridas atribuídas.">
          {loading ? <EmptyState label="Carregando..." /> : stats.maiorCancelamento.length === 0 ? <EmptyState label="Sem dados suficientes no período." /> : (
            <ul className="space-y-2 text-sm">
              {stats.maiorCancelamento.map((m) => (
                <li key={m.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                  <span className="font-medium text-white">{m.nome}</span>
                  <span className="font-semibold text-red-400">{m.taxa.toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Documentação Próxima do Vencimento">
        {loading ? <EmptyState label="Carregando..." /> : stats.documentacaoVencendo.length === 0 ? <EmptyState label="Nenhuma pendência de documentação." /> : (
          <ul className="space-y-2 text-sm">
            {stats.documentacaoVencendo.map((m, i) => (
              <li key={i} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                <span className="font-medium text-white">{m.nome}</span>
                <span className="text-amber-400">{m.detalhe}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Recomendações">
        {loading ? <EmptyState label="Processando..." /> : analise.oportunidades.length === 0 ? <EmptyState label="Nenhuma recomendação no momento." /> : (
          <div className="grid gap-3 md:grid-cols-2">{analise.oportunidades.map((o) => <OportunidadeCard key={o.id} oportunidade={o} />)}</div>
        )}
      </SectionCard>

      <SectionCard title="Análises da IA">
        {loading ? <EmptyState label="Processando..." /> : analise.insights.length === 0 ? <EmptyState label="Nenhum insight no momento." /> : (
          <div className="space-y-2.5">{analise.insights.map((i) => <InsightFeedCard key={i.id} insight={i} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsMotoristas;
