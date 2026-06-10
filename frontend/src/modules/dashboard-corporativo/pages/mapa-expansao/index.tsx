import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const MapaExpansao: React.FC = () => {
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
        Mapa de Expansão da Rede
      </h2>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Ranking de Franquias */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md">
          <h3 className="text-sm font-semibold text-neutral-300 mb-4">
            Ranking de Franquias (por faturamento)
          </h3>
          <ul className="space-y-2 text-sm text-neutral-300">
            <li className="flex justify-between">
              <span>São Paulo - Matriz</span>
              <span className="font-semibold text-emerald-400">R$ 320k</span>
            </li>
            <li className="flex justify-between">
              <span>Rio de Janeiro - Zona Sul</span>
              <span className="font-semibold text-emerald-400">R$ 240k</span>
            </li>
            <li className="flex justify-between">
              <span>Belo Horizonte - Centro</span>
              <span className="font-semibold text-emerald-400">R$ 180k</span>
            </li>
          </ul>
        </div>

        {/* Taxa Mensal de Crescimento */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md">
          <h3 className="text-sm font-semibold text-neutral-300 mb-4">
            Taxa Mensal de Crescimento
          </h3>
          <p className="text-sm text-neutral-400 mb-2">
            Crescimento médio da operação:
          </p>
          <p className="text-3xl font-bold text-sky-400 mb-4">
            +12,4% / mês
          </p>
          <p className="text-xs text-neutral-500">
            Baseado na expansão de unidades ativas, volume de corridas e receita bruta consolidada.
          </p>
        </div>
      </div>
    </div>
  );
};

export default MapaExpansao;
