import React, { useEffect, useState } from "react";
import { AlertTriangle, Car, CheckCircle2, DollarSign, LineChart, Percent, Receipt, Shield, TrendingUp, Users } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getAiInsights, AiInsights } from "../../../../services/ai.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, StatTile } from "../../components/shared";

const IaOperacionalPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [dados, setDados] = useState<AiInsights | null>(null);

  useEffect(() => {
    setLoading(true);
    getAiInsights(rede.tenantId).then(setDados).finally(() => setLoading(false));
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
        <StatTile icon={<Car size={18} />} label="Corridas Analisadas" value={loading || !dados ? "—" : dados.corridas.total} accent="text-[#3C82FF]" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Total" value={loading || !dados ? "—" : fmtBRL(dados.corridas.receitaTotal)} accent="text-emerald-400" />
        <StatTile icon={<Receipt size={18} />} label="Ticket Médio" value={loading || !dados ? "—" : fmtBRL(dados.corridas.ticketMedio)} accent="text-amber-400" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Cancelamento" value={loading || !dados ? "—" : `${dados.corridas.taxaCancelamento.toFixed(1)}%`} accent="text-rose-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading || !dados ? "—" : `${dados.motoristas.ativos}/${dados.motoristas.total}`} accent="text-sky-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Avaliação Média" value={loading || !dados ? "—" : dados.motoristas.avaliacaoMedia.toFixed(1)} accent="text-purple-400" />
      </div>

      <SectionCard
        title="Recomendações da IA"
        description="Geradas por regra de negócio sobre os indicadores acima (taxa de cancelamento, % de motoristas ativos, avaliação média) — mesma engine analítica do módulo de IA (backend/src/ai), não é um chat."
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
      >
        <div className="grid grid-cols-2 gap-3">
          <StatTile icon={<Shield size={18} />} label="Análises de Fraude" value={loading || !dados ? "—" : dados.ia.analisesFraude} accent="text-red-400" />
          <StatTile icon={<LineChart size={18} />} label="Análises de Precificação" value={loading || !dados ? "—" : dados.ia.analisesPrecificacao} accent="text-sky-400" />
        </div>
      </SectionCard>

      {dados && <p className="text-right text-xs text-neutral-600">Gerado em {fmtDateTime(dados.generatedAt)}</p>}
    </div>
  );
};

export default IaOperacionalPage;
