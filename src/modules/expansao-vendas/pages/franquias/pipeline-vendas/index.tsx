import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const PipelineVendas: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white flex flex-col gap-8">

      {/* 🔙 VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300 
          border border-neutral-700
          hover:bg-blue-700 hover:text-white hover:border-blue-600
          transition-all duration-200
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h2 className="text-3xl font-bold tracking-tight">
        Pipeline de Vendas
      </h2>

      {/* CARD DE CONTEÚDO */}
      <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-700">
        <p className="text-neutral-300 leading-relaxed">
          Aqui ficará o funil de prospecção e acompanhamento comercial da expansão.
        </p>
      </div>

    </div>
  );
};

export default PipelineVendas;
