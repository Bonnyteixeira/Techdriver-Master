import React, { useEffect, useState } from "react";
import { Route, Clock3, Banknote, TrendingUp, Info } from "lucide-react";
import { estimarCorrida, EstimativaCorrida } from "../../../../services/corridas.service";
import { fmtBRL } from "../../../../lib/utils";
import { SectionCard } from "../../components/shared";
import { EnderecoState } from "./types";

export interface EstimativaCardProps {
  tenantId: string | undefined;
  categoriaId: string;
  origem: EnderecoState;
  destino: EnderecoState;
  serviceOptionIds?: string[];
  onValorCalculado?: (valor: number | null) => void;
}

// A estimativa é AUTORITATIVA e vem 100% do servidor (POST /corridas/estimar →
// PricingEngine). Este card só exibe — nunca calcula tarifa nem adicional
// dinâmico no cliente (auditoria A-A1). O mesmo valor é recalculado no servidor
// ao registrar o atendimento; divergência exibido×faturado aparece no Histórico.
const EstimativaCard: React.FC<EstimativaCardProps> = ({ tenantId, categoriaId, origem, destino, serviceOptionIds, onValorCalculado }) => {
  const [est, setEst] = useState<EstimativaCorrida | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState(false);

  const pronto = !!tenantId && !!categoriaId && origem.lat != null && origem.lng != null && destino.lat != null && destino.lng != null;

  useEffect(() => {
    if (!pronto) { setEst(null); onValorCalculado?.(null); return; }
    let ativo = true;
    setLoading(true);
    setErro(false);
    estimarCorrida({
      tenantId: tenantId as string,
      origemLat: origem.lat as number, origemLng: origem.lng as number,
      destinoLat: destino.lat as number, destinoLng: destino.lng as number,
      categoriaId,
      serviceOptionIds,
    })
      .then((r) => { if (ativo) { setEst(r); onValorCalculado?.(r.total); } })
      .catch(() => { if (ativo) { setEst(null); setErro(true); onValorCalculado?.(null); } })
      .finally(() => { if (ativo) setLoading(false); });
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, tenantId, categoriaId, origem.lat, origem.lng, destino.lat, destino.lng, JSON.stringify(serviceOptionIds ?? [])]);

  return (
    <SectionCard title="Estimativa Automática" description="Calculada pelo servidor (PricingEngine) — inclui tarifa dinâmica e serviços." accent>
      {!pronto ? (
        <p className="py-6 text-center text-sm text-neutral-500">Selecione origem, destino e categoria para calcular a estimativa.</p>
      ) : loading ? (
        <p className="py-6 text-center text-sm text-neutral-500">Calculando...</p>
      ) : erro || !est ? (
        <p className="py-6 text-center text-sm text-red-400">Não foi possível calcular a estimativa.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Route size={14} className="mx-auto mb-1 text-[#3C82FF]" />
              <p className="text-xs text-neutral-500">Distância</p>
              <p className="text-sm font-semibold text-white">{est.distanciaKm.toFixed(1)} km</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Clock3 size={14} className="mx-auto mb-1 text-[#3C82FF]" />
              <p className="text-xs text-neutral-500">Tempo Estimado</p>
              <p className="text-sm font-semibold text-white">{est.tempoMin} min</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Banknote size={14} className="mx-auto mb-1 text-emerald-400" />
              <p className="text-xs text-neutral-500">Tarifa Base</p>
              <p className="text-sm font-semibold text-white">{fmtBRL(est.tarifaBase)}</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <TrendingUp size={14} className={`mx-auto mb-1 ${est.acrescimoPercentual > 0 || est.acrescimoFixo > 0 ? "text-amber-400" : "text-neutral-600"}`} />
              <p className="text-xs text-neutral-500">Tarifa Dinâmica</p>
              <p className={`text-sm font-semibold ${est.acrescimoPercentual > 0 || est.acrescimoFixo > 0 ? "text-amber-400" : "text-neutral-500"}`}>
                {est.acrescimoPercentual > 0 ? `+${est.acrescimoPercentual}%` : ""}
                {est.acrescimoFixo > 0 ? ` +${fmtBRL(est.acrescimoFixo)}` : ""}
                {est.acrescimoPercentual === 0 && est.acrescimoFixo === 0 ? "—" : ""}
              </p>
            </div>
          </div>

          {est.totalServicos > 0 && (
            <p className="text-xs text-neutral-500">Serviços adicionais: {fmtBRL(est.totalServicos)}</p>
          )}

          <div className="flex items-center justify-between rounded-lg border border-[#0055FF]/30 bg-[#0055FF]/10 px-4 py-3">
            <span className="text-sm font-semibold text-neutral-300">Valor Estimado da Corrida</span>
            <span className="text-2xl font-bold text-white">{fmtBRL(est.total)}</span>
          </div>

          {est.acrescimoPercentual === 0 && est.acrescimoFixo === 0 && (
            <p className="flex items-center gap-1.5 text-[11px] text-neutral-600"><Info size={12} /> Nenhuma regra de tarifa dinâmica ativa para este horário/categoria no momento.</p>
          )}
        </div>
      )}
    </SectionCard>
  );
};

export default EstimativaCard;
