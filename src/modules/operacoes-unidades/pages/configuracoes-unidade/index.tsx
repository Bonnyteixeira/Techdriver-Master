import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const ConfiguracoesUnidade: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-8">

      <button
        onClick={() => navigate("/operacoes-unidades")}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações da Unidade</h1>
        <p className="text-neutral-400 mt-1">Preferências, integrações e parâmetros da unidade operacional.</p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8">
        <p className="text-neutral-400">
          Área destinada às configurações específicas da unidade como horários, regras de operação, integrações e usuários locais.
        </p>
      </div>

    </div>
  );
};

export default ConfiguracoesUnidade;
