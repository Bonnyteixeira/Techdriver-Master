import React from 'react';
import { X } from 'lucide-react';
import { FranquiaHeatStats } from '../../../services/mapa-calor.service';

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1.5 text-sm font-semibold text-neutral-200">{value}</p>
  </div>
);

export interface DetalhesRegiaoProps {
  franquia: FranquiaHeatStats;
  onClose: () => void;
}

const DetalhesRegiao: React.FC<DetalhesRegiaoProps> = ({ franquia, onClose }) => {
  return (
    <div className="absolute inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto border-l border-neutral-800 bg-neutral-950/98 p-5 shadow-2xl backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Detalhes da Franquia</p>
          <h2 className="mt-1 text-xl font-bold text-white">{franquia.nome}</h2>
        </div>
        <button
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-red-500 hover:text-white transition"
        >
          <X size={16} />
        </button>
      </div>

      {/* ESTATÍSTICAS */}
      <div className="mt-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-3">Estatísticas</h3>
        <div className="grid grid-cols-2 gap-3">
          <InfoCard label="Total de Corridas" value={franquia.corridas.toLocaleString('pt-BR')} />
          <InfoCard label="Finalizadas" value={franquia.finalizadas.toLocaleString('pt-BR')} />
          <InfoCard label="Canceladas" value={franquia.canceladas.toLocaleString('pt-BR')} />
          <InfoCard label="Taxa de Cancelamento" value={`${((franquia.canceladas / franquia.corridas) * 100 || 0).toFixed(1)}%`} />
          <InfoCard label="Motoristas Envolvidos" value={franquia.motoristasEnvolvidos.toLocaleString('pt-BR')} />
          <InfoCard label="Passageiros Envolvidos" value={franquia.passageirosEnvolvidos.toLocaleString('pt-BR')} />
        </div>
      </div>

      {/* HORÁRIOS DE PICO */}
      <div className="mt-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-3">Horários de Pico</h3>
        <div className="flex flex-wrap gap-2">
          {franquia.horariosPico.length === 0 ? (
            <p className="text-sm text-neutral-500">Sem corridas suficientes no período para apurar horário de pico.</p>
          ) : (
            franquia.horariosPico.map((h) => (
              <span key={h} className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-300">
                {h}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default DetalhesRegiao;
