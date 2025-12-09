import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const SegurosProtecao: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold 
                   bg-neutral-800 text-neutral-300 border border-neutral-700 
                   hover:bg-neutral-700 hover:text-white transition-all duration-200"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <h1 className="text-2xl font-bold">Seguros & Proteção</h1>
      <p className="text-neutral-600">Informações de seguros e proteção veicular.</p>

    </div>
  );
};

export default SegurosProtecao;
