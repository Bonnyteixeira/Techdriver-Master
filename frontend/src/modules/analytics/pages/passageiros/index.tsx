import React, { useEffect, useState } from "react";
import { UserCircle, UserPlus, UserMinus, Receipt } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getPassageirosAnalytics, PassageirosAnalyticsData } from "../../../../services/analytics.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const PassageirosAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<PassageirosAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getPassageirosAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Passageiros" subtitle="Crescimento, retenção e frequência de uso da base de passageiros." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<UserCircle size={18} />} label="Ativos" value={loading ? "—" : dados!.ativos} accent="#34D399" />
        <StatTile icon={<UserPlus size={18} />} label="Novos Cadastros (mês)" value={loading ? "—" : dados!.novosCadastros} accent="#3C82FF" />
        <StatTile icon={<UserMinus size={18} />} label="Inativos" value={loading ? "—" : dados!.inativos} accent="#A3A3A3" />
        <StatTile icon={<Receipt size={18} />} label="Ticket Médio" value={loading ? "—" : fmtBRL(dados!.ticketMedio)} accent="#FBBF24" helpKey="analytics.ticket_medio" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Crescimento da Base" description="Novos cadastros por mês." accent="#0055FF">
          {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.crescimentoBase} formatValue={(v) => `${v}`} />}
        </SectionCard>
        <SectionCard title="Frequência de Uso" description="Distribuição de passageiros por faixa de corridas realizadas." accent="#C084FC">
          {loading ? <Carregando /> : <AnalyticsBarChart data={dados!.frequenciaUso} formatValue={(v) => `${v} passageiros`} />}
        </SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default PassageirosAnalyticsPage;
