import React, { useEffect, useState } from "react";
import { Car, CheckCircle2, XCircle, CalendarClock, Briefcase, Gift } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getCorridasAnalytics, CorridasAnalyticsData } from "../../../../services/analytics-mock.service";
import MiniBarChart from "../../../financeiro/components/MiniBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const CorridasAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<CorridasAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getCorridasAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Corridas" subtitle="Análise detalhada do volume e comportamento das corridas da rede." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Car size={18} />} label="Total de Corridas" value={loading ? "—" : dados!.total} accent="text-[#3C82FF]" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Concluídas" value={loading ? "—" : dados!.concluidas} accent="text-emerald-400" />
        <StatTile icon={<XCircle size={18} />} label="Canceladas" value={loading ? "—" : dados!.canceladas} accent="text-rose-400" />
        <StatTile icon={<CalendarClock size={18} />} label="Agendadas" value={loading ? "—" : dados!.agendadas} accent="text-amber-400" />
        <StatTile icon={<Briefcase size={18} />} label="Corporativas" value={loading ? "—" : dados!.corporativas} accent="text-purple-400" />
        <StatTile icon={<Gift size={18} />} label="Com Serviços Personalizados" value={loading ? "—" : dados!.comServicosPersonalizados} accent="text-sky-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Corridas por Horário">{loading ? <Carregando /> : <MiniBarChart data={dados!.porHorario} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Corridas por Dia da Semana">{loading ? <Carregando /> : <MiniBarChart data={dados!.porDiaSemana} formatValue={(v) => `${v}`} />}</SectionCard>
      </div>

      <SectionCard title="Corridas por Forma de Pagamento">
        {loading ? <Carregando /> : <MiniBarChart data={dados!.porFormaPagamento} formatValue={(v) => `${v}`} />}
      </SectionCard>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default CorridasAnalyticsPage;
