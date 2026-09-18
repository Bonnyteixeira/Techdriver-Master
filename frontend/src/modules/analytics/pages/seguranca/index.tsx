import React, { useEffect, useState } from "react";
import { AlertTriangle, FileWarning, Lock, ShieldAlert, Siren } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getSegurancaAnalytics, SegurancaAnalyticsData } from "../../../../services/analytics-mock.service";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const SegurancaAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<SegurancaAnalyticsData | null>(null);

  useEffect(() => {
    setLoading(true);
    getSegurancaAnalytics(rede.tenantId).then(setDados).finally(() => setLoading(false));
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Segurança" subtitle="Ocorrências, incidentes, fraudes e bloqueios registrados na rede." />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<FileWarning size={18} />} label="Ocorrências" value={loading ? "—" : dados!.ocorrencias} accent="#FBBF24" />
        <StatTile icon={<ShieldAlert size={18} />} label="Incidentes" value={loading ? "—" : dados!.incidentes} accent="#FB7185" />
        <StatTile icon={<Lock size={18} />} label="Bloqueios Ativos" value={loading ? "—" : dados!.bloqueios} accent="#A3A3A3" />
        <StatTile icon={<AlertTriangle size={18} />} label="Fraudes Detectadas" value={loading ? "—" : dados!.fraudesDetectadas} accent="#FB7185" />
        <StatTile icon={<Siren size={18} />} label="Botões de Pânico Acionados" value={loading ? "—" : dados!.panicoAcionado} accent="#EF4444" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Ocorrências por Região" accent="#FBBF24">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.ocorrenciasPorRegiao} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Incidentes por Nível de Risco" accent="#FB7185">{loading ? <Carregando /> : <AnalyticsBarChart data={dados!.incidentesPorCategoria} formatValue={(v) => `${v}`} />}</SectionCard>
      </div>
    </div>
  );
};

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

export default SegurancaAnalyticsPage;
