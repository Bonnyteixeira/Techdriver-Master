import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const RegrasAutomaticas: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 space-y-6 text-white">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] rounded-lg
          hover:bg-[#1A6BFF] transition-all flex items-center gap-2
          text-white
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <h1 className="text-3xl font-bold">Regras Automáticas</h1>

      <div className="mt-6 p-6 border border-neutral-700 rounded-lg bg-neutral-900 text-neutral-300">
        Configuração das regras automáticas de dinâmica...
      </div>

    </div>
  );
};

export default RegrasAutomaticas;
