import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ResumoFinanceiro: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6">
      {/* BOTÃO VOLTAR */}
      <button
        onClick={() => navigate("/dashboard-corporativo")}
        className="
          inline-flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300 
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar para o Dashboard
      </button>

      {/* TÍTULO */}
      <h2 className="text-2xl font-bold tracking-tight">
        Resumo Financeiro
      </h2>

      {/* CONTEÚDO PRINCIPAL */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md">
          <h3 className="text-sm font-medium text-neutral-400 mb-2">
            Receita Total (30 dias)
          </h3>
          <p className="text-2xl font-bold text-emerald-400">
            R$ 1.250.000,00
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md">
          <h3 className="text-sm font-medium text-neutral-400 mb-2">
            Lucro Líquido (30 dias)
          </h3>
          <p className="text-2xl font-bold text-sky-400">
            R$ 420.000,00
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md">
          <h3 className="text-sm font-medium text-neutral-400 mb-2">
            CAC Médio
          </h3>
          <p className="text-2xl font-bold text-amber-400">
            R$ 48,90
          </p>
        </div>
      </div>
    </div>
  );
};

export default ResumoFinanceiro;
