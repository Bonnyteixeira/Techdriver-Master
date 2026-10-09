import React, { useState } from "react";
import { LayoutDashboard, Headset, Send, Route, CheckCircle2, CalendarClock, Users, Clock3 } from "lucide-react";
import { centralAtendimentoService, DashboardCentral, PeriodoDashboard } from "../../../services/central-atendimento.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard, StatTile, PeriodoPills, CANAL_COR, DemoBadge } from "../components/shared";
import { DEMO_ATIVO, demoDashboard } from "../components/demo-data";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import { DonutBreakdown } from "../../../components/ui/donut-breakdown";
import { useCarregamento } from "../../../hooks/useCarregamento";

const PERIODOS: PeriodoDashboard[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];
const CANAL_LABEL: Record<string, string> = { TELEFONE: "Telefone", WHATSAPP: "WhatsApp" };

const CentralAtendimentoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [dash, setDash] = useState<DashboardCentral | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<PeriodoDashboard>("30 Dias");

  const { loading } = useCarregamento(() => {
    setErro(null);
    if (DEMO_ATIVO) {
      setDash(demoDashboard(periodo));
      return Promise.resolve();
    }
    return centralAtendimentoService
      .dashboard(rede.tenantId, periodo)
      .then(setDash)
      .catch(() => setErro("Não foi possível carregar os indicadores."));
  }, [rede.tenantId, periodo]);

  const ind = dash?.indicadores;
  const serie: BarDatum[] = (dash?.serie ?? []).map((p) => ({ label: p.label, value: p.value }));
  const graficoCanal: BarDatum[] = (dash?.solicitacoesPorCanal ?? []).map((r) => ({
    label: CANAL_LABEL[r.canal] ?? r.canal,
    value: r.total,
    color: CANAL_COR[r.canal],
  }));
  const graficoCategoria: BarDatum[] = (dash?.corridasPorCategoria ?? []).map((r) => ({ label: r.categoria, value: r.total }));

  const val = (n: number | null | undefined) => (loading ? "—" : n == null ? "—" : n.toLocaleString("pt-BR"));

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<LayoutDashboard size={20} />}
        title="Dashboard"
        subtitle="Visão geral da operação da Central de Atendimento."
      />
      <CentralAtendimentoTopNav />
      {erro && (
        <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>
      )}
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Headset size={18} />} label="Atendimentos Hoje" value={val(ind?.atendimentosHoje)} accent="#3C82FF" />
        <StatTile icon={<Send size={18} />} label="Corridas Solicitadas" value={val(ind?.corridasSolicitadas)} accent="#F59E0B" />
        <StatTile icon={<Route size={18} />} label="Corridas em Andamento" value={val(ind?.corridasEmAndamento)} accent="#38BDF8" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Corridas Finalizadas" value={val(ind?.corridasFinalizadas)} accent="#00C896" />
        <StatTile icon={<CalendarClock size={18} />} label="Corridas Agendadas" value={val(ind?.corridasAgendadas)} accent="#A855F7" />
        <StatTile icon={<Users size={18} />} label="Clientes Frequentes" value={val(ind?.clientesFrequentes)} accent="#EC4899" />
        <StatTile
          icon={<Clock3 size={18} />}
          label="Tempo Médio de Atendimento"
          value={loading ? "—" : ind?.tempoMedioMinutos != null ? `${ind.tempoMedioMinutos.toFixed(0)} min` : "—"}
          accent="#F97316"
        />
      </div>

      {/* 3 cards de gráfico empilhados full-width (pedido do usuário via peer). */}
      <SectionCard
        title="Atendimentos por Período"
        description="Volume de solicitações registradas ao longo do tempo — agregação feita no servidor."
        accent
      >
        <PeriodoPills opcoes={PERIODOS} valor={periodo} onChange={(v) => setPeriodo(v as PeriodoDashboard)} />
        <div className="mt-3.5">
          {loading
            ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
            : <TimeSeriesPanel data={serie} color="#3C82FF" formatValue={(v) => v.toLocaleString("pt-BR")} rotuloMedia="Média" emptyLabel="Sem atendimentos no período." />}
        </div>
      </SectionCard>

      <SectionCard title="Solicitações por Canal" description="Participação de cada canal no total de atendimentos." accent="#00C896">
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <DonutBreakdown data={graficoCanal} unidade="solicitações" leaderNoun="Canal" formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "solicitação" : "solicitações"}`} emptyLabel="Nenhuma solicitação registrada." />}
      </SectionCard>

      <SectionCard title="Corridas por Categoria" description="Distribuição dos atendimentos entre as categorias de serviço." accent="#A855F7">
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <DonutBreakdown data={graficoCategoria} unidade="corridas" leaderNoun="Categoria" formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "corrida" : "corridas"}`} emptyLabel="Nenhum atendimento registrado." />}
      </SectionCard>
    </div>
  );
};

export default CentralAtendimentoDashboard;
