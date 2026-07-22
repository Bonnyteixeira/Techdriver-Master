import React, { useEffect, useState } from "react";
import { ListChecks, CheckCircle2, Flag, XCircle, Clock, Hourglass, Timer } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getOperacional, OperacionalData } from "../../../../services/analytics-mock.service";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const OperacionalPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<OperacionalData | null>(null);

  useEffect(() => {
    setLoading(true);
    getOperacional(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Operacional" subtitle="Monitoramento do fluxo operacional da rede em tempo real." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
        <StatTile icon={<ListChecks size={18} />} label="Solicitadas" value={loading ? "—" : dados!.solicitadas} accent="text-[#3C82FF]" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Aceitas" value={loading ? "—" : dados!.aceitas} accent="text-emerald-400" />
        <StatTile icon={<Flag size={18} />} label="Concluídas" value={loading ? "—" : dados!.concluidas} accent="text-emerald-400" />
        <StatTile icon={<XCircle size={18} />} label="Canceladas" value={loading ? "—" : dados!.canceladas} accent="text-rose-400" />
        <StatTile icon={<Clock size={18} />} label="Tempo de Atendimento" value={loading ? "—" : `${dados!.tempoAtendimento.toFixed(1)} min`} accent="text-amber-400" />
        <StatTile icon={<Hourglass size={18} />} label="Tempo de Espera" value={loading ? "—" : `${dados!.tempoEspera.toFixed(1)} min`} accent="text-amber-400" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio de Viagem" value={loading ? "—" : `${dados!.tempoMedioViagem.toFixed(1)} min`} accent="text-sky-400" />
      </div>

      <SectionCard title="Fluxo Operacional" description="Distribuição das corridas por status atual.">
        {loading ? <Carregando /> : <MiniBarChart data={dados!.fluxoOperacional} formatValue={(v) => `${v}`} />}
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Aceitação por Hora" description="Percentual de corridas aceitas por horário de solicitação.">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.aceitacaoPorHora} formatValue={(v) => `${v}%`} />}
        </SectionCard>
        <SectionCard title="Cancelamentos por Motivo">
          {loading ? <Carregando /> : <MiniBarChart data={dados!.cancelamentosPorMotivo} formatValue={(v) => `${v}`} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default OperacionalPage;
