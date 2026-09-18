import React from "react";
import { MapPin, Clock, Timer, XCircle } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtNum } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, InsightFeedCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { useOperacionalInsights } from "../../engine/hooks";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";

const InsightsOperacionais: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = useOperacionalInsights(rede.tenantId);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights Operacionais" subtitle="Demanda, cobertura e eficiência da operação — Corridas, Mapa de Calor, Categorias e Veículos." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a análise operacional" moduloLabel="Corridas" />}
      {erro && <ErroColetaState dominio="Operacional" />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<MapPin size={18} />} label="Região com Maior Demanda" value={loading ? "—" : stats.enderecoTopo?.label ?? "—"} accent="text-sky-400" />
        <StatTile icon={<Clock size={18} />} label="Horário de Pico" value={loading ? "—" : stats.horaPico ? `${stats.horaPico.label}h` : "—"} accent="text-[#3C82FF]" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio até Aceite" value={loading ? "—" : stats.tempoMedioAceiteMin !== null ? `${stats.tempoMedioAceiteMin.toFixed(1)} min` : "—"} accent="text-purple-400" />
        <StatTile icon={<XCircle size={18} />} label="Taxa de Cancelamento" value={loading ? "—" : `${stats.taxaCancelamento.toFixed(1)}%`} accent={stats.taxaCancelamento > 15 ? "text-red-400" : "text-emerald-400"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Demanda por Horário">
          {/* GATE IA & INSIGHTS v2 — demandaPorHora agora vem completo (24h) e em ordem cronológica do backend; mostrar as 24 horas do dia, não truncar as primeiras 12. */}
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.demandaPorHora.map((d) => ({ ...d, label: `${d.label}h` }))} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
        <SectionCard title="Demanda por Região" description="Endereços de origem mais frequentes.">
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.demandaPorEndereco} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Demanda por Categoria de Frota">
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.demandaPorCategoriaFrota} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
        <SectionCard title="Corridas por Dia" description="Últimos 7 dias.">
          {loading ? <EmptyState label="Carregando..." /> : <MiniBarChart data={stats.corridasPorDia} formatValue={(v) => fmtNum(v)} />}
        </SectionCard>
      </div>

      <SectionCard title="Análises da IA">
        {loading ? <EmptyState label="Processando..." /> : analise.insights.length === 0 ? <EmptyState label="Nenhum insight operacional no momento." /> : (
          <div className="space-y-2.5">{analise.insights.map((i) => <InsightFeedCard key={i.id} insight={i} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsOperacionais;
