import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const ComprovantesPagamentos: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6 p-2">

      {/* 🔙 VOLTAR */}
      <button
        onClick={() => navigate("/contabilidade")}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* CONTEÚDO */}
      <div
        className="
          bg-neutral-900 border border-neutral-800 rounded-xl
          p-6 shadow-lg text-neutral-300
        "
      >
        <h2 className="text-xl font-bold text-white">Comprovantes de Pagamentos</h2>

        <p className="mt-2 text-neutral-400">
          Área destinada ao upload, consulta e exportação de comprovantes
          de pagamentos da empresa, colaboradores e fornecedores.
        </p>

        <p className="mt-4 text-neutral-500 italic">
          (Em breve: uploads, filtros, exportações e organização inteligente)
        </p>
      </div>

    </div>
  );
};

export default ComprovantesPagamentos;
