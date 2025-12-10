import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const Fraude: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">

      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-[#0055FF] text-white rounded-lg
        hover:bg-[#1A6BFF] transition-all flex items-center gap-2"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <h1 className="text-2xl font-bold text-white">Fraude</h1>

      <p className="text-neutral-400 text-sm">
        Monitoramento e análise de atividades suspeitas na plataforma.
      </p>

      <div className="bg-neutral-900 p-6 border border-neutral-700 rounded-xl shadow text-neutral-300">
        Área de detecção de fraude ficará aqui.
      </div>
    </div>
  );
};

export default Fraude;
