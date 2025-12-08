import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const NotificarPassageiros: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">
      {/* VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Notificar passageiros</h1>

      {/* CONTEÚDO */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Envie avisos importantes ou campanhas específicas para passageiros.
        </p>
      </div>
    </div>
  );
};

export default NotificarPassageiros;
