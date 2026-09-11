import React, { useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Hexagon, Percent, TrendingUp, Users } from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { urbanIntelligenceService, InsightsUrbanos } from "../../../../services/urban-intelligence.service";
import { CiuPageHeader, CiuTopNav, SectionCard, StatTile } from "../../components/shared";

const InsightsUrbanosPage: React.FC = () => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<InsightsUrbanos | null>(null);

  useEffect(() => {
    setLoading(true);
    urbanIntelligenceService.getInsights(tenantId).then(setDados).catch(() => setDados(null)).finally(() => setLoading(false));
  }, [tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader title="Insights Urbanos" subtitle="Correlação entre eventos, áreas operacionais e demanda — sobre a mesma engine analítica de IA & Insights." />
      <CiuTopNav />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Percent size={18} />} label="Taxa de Cancelamento" value={loading || !dados ? "—" : `${dados.corridas.taxaCancelamento.toFixed(1)}%`} accent="#FB7185" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading || !dados ? "—" : `${dados.motoristas.ativos}/${dados.motoristas.total}`} accent="#38BDF8" />
        <StatTile icon={<TrendingUp size={18} />} label="Avaliação Média" value={loading || !dados ? "—" : dados.motoristas.avaliacaoMedia.toFixed(1)} accent="#C084FC" />
        <StatTile icon={<CalendarClock size={18} />} label="Eventos Ativos" value={loading || !dados ? "—" : dados.urbano.eventosAtivos} accent="#F59E0B" />
      </div>

      <SectionCard
        title="Correlações Urbanas"
        description="Eventos de alto impacto e cobertura de áreas operacionais, cruzados com os indicadores acima."
        accent
      >
        {loading || !dados ? (
          <p className="py-8 text-center text-sm text-neutral-500">Analisando dados...</p>
        ) : dados.urbano.correlacoes.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            <CheckCircle2 size={16} /> Nenhum ponto de atenção identificado.
          </div>
        ) : (
          <div className="space-y-2">
            {dados.urbano.correlacoes.map((texto, i) => (
              <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-800/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {texto}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recomendações da IA (base)" description="Mesma engine de IA Operacional (backend/src/ai), regra determinística sobre os dados reais." accent="#A855F7">
        {loading || !dados ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : dados.insights.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            <CheckCircle2 size={16} /> Nenhum ponto de atenção identificado nos indicadores monitorados.
          </div>
        ) : (
          <div className="space-y-2">
            {dados.insights.map((texto, i) => (
              <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-800/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {texto}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Cobertura de Áreas Operacionais" description="Zonas com impacto tarifário/distribuição configuradas nesta rede." accent="#00C896">
        <StatTile icon={<Hexagon size={18} />} label="Áreas Operacionais Ativas" value={loading || !dados ? "—" : dados.urbano.areasOperacionaisAtivas} accent="#FB923C" />
      </SectionCard>
    </div>
  );
};

export default InsightsUrbanosPage;
