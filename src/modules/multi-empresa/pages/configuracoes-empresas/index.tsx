import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const ConfiguracoesEmpresas: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 flex flex-col gap-6">

      <button
        onClick={() => navigate("/multi-empresa")}
        className="
          flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300 border border-neutral-700
          hover:bg-neutral-700 hover:text-white transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Configurações das Empresas</h1>
        <p className="text-neutral-400 mt-1">
          Definições gerais, parâmetros operacionais e configurações específicas de cada empresa.
        </p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-lg text-neutral-300">
        (Em breve: parâmetros, logs, integrações e permissões)
      </div>
    </div>
  );
};

export default ConfiguracoesEmpresas;
