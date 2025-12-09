import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const TrajetoAoVivo: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 text-white space-y-4">

      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] rounded-lg 
          hover:bg-[#1A6BFF] transition-all flex items-center gap-2 text-white
        "
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      <h1 className="text-2xl font-bold">Trajeto ao Vivo</h1>

      <div className="mt-4 p-6 bg-neutral-900 border border-neutral-700 rounded-lg text-neutral-300">
        Acompanhe o trajeto dos motoristas e passageiros em tempo real.
      </div>

    </div>
  );
};

export default TrajetoAoVivo;
