import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SubPageButton {
  id: string;
  label: string;
  route: string;
}

const subPages: SubPageButton[] = [
  { id: "em-espera", label: "Em Espera", route: "em-espera" },
  { id: "em-atendimento", label: "Em Atendimento", route: "em-atendimento" },
  { id: "finalizadas", label: "Finalizadas", route: "finalizadas" },
];

const PainelCorridasCriadasIndex: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("em-espera");

  const handleSelect = (page: SubPageButton) => {
    setActiveTab(page.id);
    navigate(page.route);
  };

  return (
    <div className="p-6">

      {/* 🔙 VOLTAR */}
      <button
        onClick={() => navigate("/central-atendimento")}
        className="flex items-center gap-2 text-slate-300 hover:text-white transition mb-6"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* 🔵 CABEÇALHO */}
      <h1 className="text-2xl font-bold text-white mb-6">
        Painel de Corridas Criadas
      </h1>

      {/* 🔵 BOTÕES DAS SUBPÁGINAS */}
      <div className="flex gap-3 border-b border-slate-800 pb-3 flex-wrap">
        {subPages.map((page) => (
          <button
            key={page.id}
            onClick={() => handleSelect(page)}
            className={`
              px-4 py-2 rounded-lg text-sm font-medium transition-all
              ${
                activeTab === page.id
                  ? "bg-blue-600 text-white"
                  : "bg-[#1A1A1A] text-slate-300 hover:bg-blue-600 hover:text-white"
              }
            `}
          >
            {page.label}
          </button>
        ))}
      </div>

      {/* 🔘 ÁREA INICIAL */}
      <div className="mt-8 text-slate-300">
        <h2 className="text-xl font-semibold">
          Selecione uma categoria acima para visualizar as corridas.
        </h2>
      </div>
    </div>
  );
};

export default PainelCorridasCriadasIndex;
