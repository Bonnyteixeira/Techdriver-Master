import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Car, Users, Activity } from "lucide-react";

const IndicadoresMobilidade: React.FC = () => {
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
        Indicadores de Mobilidade
      </h2>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md flex flex-col gap-2">
          <div className="flex items-center gap-2 text-neutral-300">
            <Car size={18} className="text-sky-400" />
            <span className="text-sm font-medium">Corridas do dia</span>
          </div>
          <p className="text-3xl font-bold text-sky-400">3.482</p>
          <span className="text-xs text-neutral-500">Atualizado em tempo real</span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md flex flex-col gap-2">
          <div className="flex items-center gap-2 text-neutral-300">
            <Users size={18} className="text-emerald-400" />
            <span className="text-sm font-medium">Motoristas online</span>
          </div>
          <p className="text-3xl font-bold text-emerald-400">896</p>
          <span className="text-xs text-neutral-500">De 1.247 ativos na base</span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md flex flex-col gap-2">
          <div className="flex items-center gap-2 text-neutral-300">
            <Activity size={18} className="text-amber-300" />
            <span className="text-sm font-medium">Ganhos totais (hoje)</span>
          </div>
          <p className="text-3xl font-bold text-amber-300">R$ 184.900,00</p>
          <span className="text-xs text-neutral-500">Consolidado em todas as operações</span>
        </div>
      </div>
    </div>
  );
};

export default IndicadoresMobilidade;
