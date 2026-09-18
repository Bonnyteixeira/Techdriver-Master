import React, { useEffect, useState } from "react";
import { Car, CheckCircle2, XCircle, CalendarClock, Briefcase, Gift } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getCorridasReal, CorridasRealData } from "../../../../services/analytics.service";
import { corridasAgendadasService } from "../../../../services/corridas-mock.service";
import { corridasCorporativasService } from "../../../../services/corporativo-mock.service";
import { servicosPersonalizadosService, resumoServicos } from "../../../../services/servicos-personalizados-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

interface Extras {
  agendadas: number;
  corporativas: number;
  comServicosPersonalizados: number;
}

// Agendadas/Corporativas/Serviços Personalizados ainda não têm entidade
// própria no backend — únicas partes não-reais desta tela.
async function carregarExtras(tenantId: string | undefined): Promise<Extras> {
  const [agendadas, corporativas, resumoServ] = await Promise.all([
    corridasAgendadasService.list(tenantId),
    corridasCorporativasService.list(tenantId),
    servicosPersonalizadosService.list(tenantId).then(resumoServicos),
  ]);
  return { agendadas: agendadas.length, corporativas: corporativas.length, comServicosPersonalizados: resumoServ.corridasComServicos };
}

const CorridasAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<CorridasRealData | null>(null);
  const [extras, setExtras] = useState<Extras | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([getCorridasReal(rede.tenantId), carregarExtras(rede.tenantId)])
      .then(([real, ext]) => { setDados(real); setExtras(ext); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Corridas" subtitle="Análise detalhada do volume e comportamento das corridas da rede." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Car size={18} />} label="Total de Corridas" value={loading ? "—" : dados!.total} accent="#3C82FF" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Concluídas" value={loading ? "—" : dados!.concluidas} accent="#34D399" />
        <StatTile icon={<XCircle size={18} />} label="Canceladas" value={loading ? "—" : dados!.canceladas} accent="#FB7185" />
        <StatTile icon={<CalendarClock size={18} />} label="Agendadas" value={loading ? "—" : extras!.agendadas} accent="#FBBF24" />
        <StatTile icon={<Briefcase size={18} />} label="Corporativas" value={loading ? "—" : extras!.corporativas} accent="#C084FC" />
        <StatTile icon={<Gift size={18} />} label="Com Serviços Personalizados" value={loading ? "—" : extras!.comServicosPersonalizados} accent="#38BDF8" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Corridas por Horário" accent="#0055FF">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.porHorario} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Corridas por Dia da Semana" accent="#A855F7">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.porDiaSemana} formatValue={(v) => `${v}`} />}</SectionCard>
      </div>

      <SectionCard title="Corridas por Forma de Pagamento" accent="#00C896">
        {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.porFormaPagamento} formatValue={(v) => `${v}`} />}
      </SectionCard>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default CorridasAnalyticsPage;
