import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const Planos: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300
          border border-neutral-700
          hover:bg-blue-700 hover:text-white hover:border-blue-600
          transition-all duration-200
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h2 className="text-3xl font-bold tracking-tight">
        Planos
      </h2>

      {/* DESCRIÇÃO */}
      <p className="text-neutral-300 leading-relaxed max-w-2xl">
        Gerencie os planos da plataforma White Label, como valores, benefícios,
        limites de uso, integrações e recursos adicionais.
      </p>

      {/* CARD PRINCIPAL */}
      <div
        className="
          w-full bg-neutral-900 border border-neutral-700 
          p-8 rounded-2xl shadow-xl text-neutral-300
        "
      >
        <h3 className="text-xl font-semibold mb-4 text-white">
          Estrutura de Planos
        </h3>

        <ul className="space-y-3 text-sm">
          <li>• Plano Basic — recursos essenciais</li>
          <li>• Plano Pro — recursos intermediários</li>
          <li>• Plano Enterprise — soluções avançadas</li>
          <li>• Adicionais e complementos — integração sob demanda</li>
        </ul>
      </div>

    </div>
  );
};

export default Planos;
