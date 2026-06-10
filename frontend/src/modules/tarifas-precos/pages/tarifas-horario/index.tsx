import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const TarifasHorario: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 space-y-6 text-white">

      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-[#0055FF] text-white rounded-lg hover:bg-[#1A6BFF] transition-all flex items-center gap-2"
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      <h1 className="text-2xl font-bold">Tarifas por Horário</h1>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 text-neutral-300">
        Configure tarifas dinâmicas baseadas em horários e períodos do dia.
      </div>

    </div>
  );
};

export default TarifasHorario;
