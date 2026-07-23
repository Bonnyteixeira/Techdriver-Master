import React, { useEffect, useState } from "react";
import { Route, Clock3, Banknote, TrendingUp, Info } from "lucide-react";
import { ServiceCategory, serviceCategoriesService } from "../../../../services/service-categories.service";
import { tarifasDinamicasStore, toMinutes } from "../../../tarifas-dinamicas/pages/data";
import { fmtBRL } from "../../../../lib/utils";
import { SectionCard } from "../../components/shared";

const DIA_POR_INDICE = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;

async function adicionalDinamicoAtual(categoriaId: string, tenantId: string | undefined, agora = new Date()): Promise<number> {
  const diaAtual = DIA_POR_INDICE[agora.getDay()];
  const minutoAtual = agora.getHours() * 60 + agora.getMinutes();
  const todas = await tarifasDinamicasStore.list(tenantId);
  const regras = todas.filter((r) => r.status === "Ativo" && r.dias.includes(diaAtual as any));
  let total = 0;
  for (const regra of regras) {
    if (regra.aplicacao === "Especificas" && !regra.categoriasIds.includes(categoriaId)) continue;
    for (const faixa of regra.horarios) {
      const inicio = toMinutes(faixa.horaInicio);
      const fim = toMinutes(faixa.horaFim);
      const dentro = inicio <= fim ? minutoAtual >= inicio && minutoAtual < fim : minutoAtual >= inicio || minutoAtual < fim;
      if (dentro) total += faixa.percentual;
    }
  }
  return total;
}

export interface EstimativaCardProps {
  categoria: ServiceCategory | null;
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  onValorCalculado?: (valor: number | null) => void;
}

const EstimativaCard: React.FC<EstimativaCardProps> = ({ categoria, distanciaKm, duracaoMinutos, onValorCalculado }) => {
  const [simulacao, setSimulacao] = useState<{ fare: number; breakdown: { baseFare: number; distanceCharge: number; timeCharge: number; minimumApplied: boolean } } | null>(null);
  const [loading, setLoading] = useState(false);
  const [adicionalPercentual, setAdicionalPercentual] = useState(0);

  useEffect(() => {
    if (!categoria) { setAdicionalPercentual(0); return; }
    let ativo = true;
    adicionalDinamicoAtual(categoria.id, categoria.tenantId).then((v) => { if (ativo) setAdicionalPercentual(v); });
    return () => { ativo = false; };
  }, [categoria, distanciaKm, duracaoMinutos]);

  useEffect(() => {
    if (!categoria || distanciaKm == null || duracaoMinutos == null) { setSimulacao(null); return; }
    setLoading(true);
    serviceCategoriesService.simulate(categoria.id, distanciaKm, duracaoMinutos)
      .then((r) => setSimulacao(r as any))
      .catch(() => setSimulacao(null))
      .finally(() => setLoading(false));
  }, [categoria, distanciaKm, duracaoMinutos]);

  const valorFinal = simulacao ? simulacao.fare * (1 + adicionalPercentual / 100) : null;

  useEffect(() => {
    onValorCalculado?.(valorFinal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valorFinal]);

  return (
    <SectionCard title="Estimativa Automática" description="Atualizada em tempo real conforme origem, destino e categoria.">
      {!categoria || distanciaKm == null || duracaoMinutos == null ? (
        <p className="py-6 text-center text-sm text-neutral-500">Selecione origem, destino e categoria para calcular a estimativa.</p>
      ) : loading ? (
        <p className="py-6 text-center text-sm text-neutral-500">Calculando...</p>
      ) : !simulacao ? (
        <p className="py-6 text-center text-sm text-red-400">Não foi possível calcular a estimativa.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Route size={14} className="mx-auto mb-1 text-[#3C82FF]" />
              <p className="text-xs text-neutral-500">Distância</p>
              <p className="text-sm font-semibold text-white">{distanciaKm.toFixed(1)} km</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Clock3 size={14} className="mx-auto mb-1 text-[#3C82FF]" />
              <p className="text-xs text-neutral-500">Tempo Estimado</p>
              <p className="text-sm font-semibold text-white">{duracaoMinutos} min</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <Banknote size={14} className="mx-auto mb-1 text-emerald-400" />
              <p className="text-xs text-neutral-500">Preço Base</p>
              <p className="text-sm font-semibold text-white">{fmtBRL(simulacao.breakdown.baseFare)}</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-center">
              <TrendingUp size={14} className={`mx-auto mb-1 ${adicionalPercentual > 0 ? "text-amber-400" : "text-neutral-600"}`} />
              <p className="text-xs text-neutral-500">Adicional Dinâmico</p>
              <p className={`text-sm font-semibold ${adicionalPercentual > 0 ? "text-amber-400" : "text-neutral-500"}`}>{adicionalPercentual > 0 ? `+${adicionalPercentual}%` : "—"}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
            <span>Preço por KM: {fmtBRL(categoria.pricePerKm)}</span>
            <span>Preço por Minuto: {fmtBRL(categoria.pricePerMinute)}</span>
            {simulacao.breakdown.minimumApplied && <span className="text-amber-400">Tarifa mínima aplicada</span>}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#0055FF]/30 bg-[#0055FF]/10 px-4 py-3">
            <span className="text-sm font-semibold text-neutral-300">Valor Estimado da Corrida</span>
            <span className="text-2xl font-bold text-white">{fmtBRL(valorFinal ?? 0)}</span>
          </div>

          {adicionalPercentual === 0 && (
            <p className="flex items-center gap-1.5 text-[11px] text-neutral-600"><Info size={12} /> Nenhuma regra de tarifa dinâmica ativa para este horário/categoria no momento.</p>
          )}
        </div>
      )}
    </SectionCard>
  );
};

export default EstimativaCard;
