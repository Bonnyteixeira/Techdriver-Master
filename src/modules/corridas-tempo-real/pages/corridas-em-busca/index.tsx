import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CorridasEmBusca: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 text-white space-y-4">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] rounded-lg 
          hover:bg-[#1A6BFF] transition-all 
          flex items-center gap-2 text-white
        "
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      <h1 className="text-2xl font-bold">Corridas em Busca</h1>

      <div className="mt-4 p-6 bg-neutral-900 border border-neutral-700 rounded-lg text-neutral-300">
        Área destinada ao monitoramento das corridas que estão buscando motorista.
      </div>

    </div>
  );
};

export default CorridasEmBusca;
