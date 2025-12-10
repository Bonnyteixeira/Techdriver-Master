import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const MotoristasAtivos: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate("/auditoria-corridas")}
        className="flex items-center gap-2 text-slate-300 hover:text-white transition mb-6"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* Cabeçalho */}
      <h1 className="text-2xl font-semibold text-white mb-6">
        Motoristas Ativos
      </h1>

      {/* Conteúdo */}
      <div className="text-slate-300">
        {/* Conteúdo futuro da página */}
      </div>

    </div>
  );
};

export default MotoristasAtivos;
