import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CriarCorridaManualmente: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6">
      <button
        onClick={() => navigate("/central-atendimento")}
        className="flex items-center gap-2 text-slate-300 hover:text-white transition mb-6"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      <h1 className="text-2xl font-bold text-white mb-6">Criar Corrida Manualmente</h1>

      <div className="text-slate-300">Selecione uma etapa no menu.</div>
    </div>
  );
};

export default CriarCorridaManualmente;
