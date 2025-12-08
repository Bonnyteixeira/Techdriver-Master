import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Avaliacoes: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold text-white mb-8">
        Avaliações de Motoristas
      </h1>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 shadow-md">
        <p className="text-neutral-300">Conteúdo da página "Avaliações"</p>
      </div>

    </div>
  );
};

export default Avaliacoes;
