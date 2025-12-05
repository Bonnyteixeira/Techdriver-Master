import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const IntegracoesContabeis: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-8">

      {/* BOTÃO VOLTAR */}
      <button
        onClick={() => navigate("/financeiro-fiscal/fiscal-contabil")}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300
          border border-neutral-700
          hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* TÍTULO */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Integrações Contábeis</h1>
        <p className="text-neutral-400 mt-1">
          Conexão com sistemas contábeis externos e automações fiscais.
        </p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8">
        <p className="text-neutral-400">
          Aqui você poderá configurar integrações com sistemas como Domínio,
          Omie, Conta Azul, Prosoft, Fortes e muito mais — incluindo exportação
          automática de XML, relatórios fiscais e conciliações.
        </p>
      </div>

    </div>
  );
};

export default IntegracoesContabeis;
