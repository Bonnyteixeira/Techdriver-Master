import React, { useState } from "react";
import { AlertTriangle, Car, CheckCircle2, DollarSign, LineChart, Percent, Receipt, Shield, TrendingUp, Users } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getAiInsights, AiInsights } from "../../../../services/ai.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const IaOperacionalPage: React.FC = () => {
  const rede = useRedeVisao();
  const [dados, setDados] = useState<AiInsights | null>(null);

  const { loading } = useCarregamento(() => {
    return getAiInsights(rede.tenantId).then(setDados);
  }, [rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader
        title="IA Operacional"
        subtitle="Recomendações geradas por análise automática dos dados reais da operação — sempre auditável, nunca simulado."
      />
      <AnalyticsTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Car size={18} />} label="Corridas Analisadas" value={loading || !dados ? "—" : dados.corridas.total} accent="#3C82FF" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Total" value={loading || !dados ? "—" : fmtBRL(dados.corridas.receitaTotal)} accent="#34D399" />
        <StatTile icon={<Receipt size={18} />} label="Ticket Médio" value={loading || !dados ? "—" : fmtBRL(dados.corridas.ticketMedio)} accent="#FBBF24" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Cancelamento" value={loading || !dados ? "—" : `${dados.corridas.taxaCancelamento.toFixed(1)}%`} accent="#FB7185" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading || !dados ? "—" : `${dados.motoristas.ativos}/${dados.motoristas.total}`} accent="#38BDF8" />
        <StatTile icon={<TrendingUp size={18} />} label="Avaliação Média" value={loading || !dados || dados.motoristas.avaliacaoMedia === null ? "—" : dados.motoristas.avaliacaoMedia.toFixed(1)} accent="#C084FC" />
      </div>

      <SectionCard
        title="Recomendações da IA"
        description="Geradas por regra de negócio sobre os indicadores acima (taxa de cancelamento, % de motoristas ativos, avaliação média) — mesma engine analítica do módulo de IA (backend/src/ai), não é um chat."
        accent="#C084FC"
      >
        {loading || !dados ? (
          <p className="py-8 text-center text-sm text-neutral-500">Analisando dados...</p>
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

      <SectionCard
        title="Uso da IA na Plataforma"
        description="Quantidade de análises automatizadas já realizadas pelos outros módulos de IA — Score de Risco (Segurança) e Precificação Dinâmica — sempre registradas em log auditável (GET /ai/logs)."
        accent="#0055FF"
      >
        <div className="grid grid-cols-2 gap-3">
          <StatTile icon={<Shield size={18} />} label="Análises de Fraude" value={loading || !dados ? "—" : dados.ia.analisesFraude} accent="#F87171" />
          <StatTile icon={<LineChart size={18} />} label="Análises de Precificação" value={loading || !dados ? "—" : dados.ia.analisesPrecificacao} accent="#38BDF8" />
        </div>
      </SectionCard>

      {dados && <p className="text-right text-xs text-neutral-600">Gerado em {fmtDateTime(dados.generatedAt)}</p>}
    </div>
  );
};

export default IaOperacionalPage;
