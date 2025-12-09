import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CriarCategoria: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-6 space-y-6 text-white">

      {/* 🔹 Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] text-white rounded-lg 
          hover:bg-[#1A6BFF] transition-all flex items-center gap-2
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* 🔹 Título */}
      <h1 className="text-2xl font-bold text-white">Criar Categoria</h1>

      {/* 🔹 Descrição */}
      <p className="text-neutral-400 text-sm">
        Adicione uma nova categoria à plataforma.
      </p>

      {/* 🔹 Card base DARK */}
      <div className="bg-neutral-900 p-6 border border-neutral-700 rounded-xl text-neutral-300">
        Formulário de criação de categoria ficará aqui.
      </div>
    </div>
  );
};

export default CriarCategoria;
