import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const AvaliacaoExperiencia: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white space-y-6">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl
        bg-neutral-800 text-neutral-300 border border-neutral-700
        hover:bg-neutral-700 hover:text-white transition"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <h2 className="text-3xl font-bold">Avaliação & Experiência</h2>

      <p className="text-neutral-400">
        Avaliações enviadas pelos passageiros sobre suas viagens.
      </p>
    </div>
  );
};

export default AvaliacaoExperiencia;
