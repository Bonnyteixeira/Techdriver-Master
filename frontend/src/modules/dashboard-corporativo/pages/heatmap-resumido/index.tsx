import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const HeatmapResumido: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6">
      {/* BOTÃO VOLTAR */}
      <button
        onClick={() => navigate("/dashboard-corporativo")}
        className="
          inline-flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300 
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar para o Dashboard
      </button>

      {/* TÍTULO */}
      <h2 className="text-2xl font-bold tracking-tight">
        Heatmap Resumido da Operação
      </h2>

      {/* MAPA DE CALOR FAKE (PLACEHOLDER) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-md">
        <p className="text-sm text-neutral-400 mb-4">
          Visão resumida das regiões com maior concentração de corridas nas últimas 24h.
        </p>

        <div className="w-full h-80 rounded-2xl bg-gradient-to-br from-slate-100 via-amber-200 to-rose-200 relative overflow-hidden">
          {/* “manchas de calor” simples em overlay */}
          <div className="absolute -left-10 top-10 w-40 h-40 bg-red-500/40 blur-3xl"></div>
          <div className="absolute right-0 bottom-5 w-52 h-52 bg-orange-400/40 blur-3xl"></div>
          <div className="absolute left-1/2 top-1/2 w-48 h-48 bg-yellow-300/40 -translate-x-1/2 -translate-y-1/2 blur-3xl"></div>

          <div className="absolute bottom-4 right-4 px-3 py-1.5 rounded-full bg-white/70 text-[10px] font-semibold text-neutral-700 shadow-sm">
            Mapa ilustrativo – integração real com dados da operação no backend
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeatmapResumido;
