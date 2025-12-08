import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const MarketingCorporativo: React.FC = () => {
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
      <h1 className="text-3xl font-bold tracking-tight">
        Marketing Corporativo
      </h1>

      {/* CONTEÚDO */}
      <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-700 space-y-4">
        <p className="text-neutral-300 leading-relaxed">
          Área de gestão de campanhas, tráfego e comunicação da empresa.
        </p>

        <ul className="space-y-2 text-neutral-300">
          <li className="p-3 bg-neutral-800 border border-neutral-700 rounded-xl">
            • Branding e identidade visual
          </li>
          <li className="p-3 bg-neutral-800 border border-neutral-700 rounded-xl">
            • Campanhas de aquisição
          </li>
          <li className="p-3 bg-neutral-800 border border-neutral-700 rounded-xl">
            • Gestão de anúncios
          </li>
        </ul>
      </div>

    </div>
  );
};

export default MarketingCorporativo;
