import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const MarketingCorporativo: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6">

      {/* BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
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

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold tracking-tight">
        Marketing Corporativo
      </h1>

      {/* CONTEÚDO */}
      <div className="mt-2 text-neutral-300 space-y-3">
        <p className="text-sm opacity-80">
          Área de gestão de campanhas, tráfego e comunicação da empresa.
        </p>

        <ul className="space-y-2">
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
