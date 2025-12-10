// src/modules/seguranca-risco/pages/index.tsx
import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SubPageButton {
  id: string;
  label: string;
  route: string;
}

const subPages: SubPageButton[] = [
  { id: "fraude", label: "Fraude", route: "fraude" },
  { id: "riscos", label: "Riscos", route: "riscos" },
  { id: "relatorios-incidentes", label: "Relatórios de Incidentes", route: "relatorios-incidentes" },
  { id: "verificacao-facial", label: "Verificação Facial", route: "verificacao-facial" },
];

const ModuleIndex: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("fraude");

  const handleSelect = (page: SubPageButton) => {
    setActiveTab(page.id);
    navigate(page.route);
  };

  return (
    <div className="p-6">

      {/* 🔙 BOTÃO VOLTAR – SOMENTE DENTRO DO MÓDULO */}
      <button
        className="flex items-center gap-2 text-slate-300 hover:text-white transition"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* 🔵 BARRA DE BOTÕES DAS SUBPÁGINAS */}
      <div className="flex gap-3 mt-6 border-b border-slate-800 pb-3">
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

      {/* ⚫ ÁREA INTERNA DO MÓDULO */}
      <div className="mt-8 text-slate-200">
        <h2 className="text-xl font-semibold">Selecione uma subpágina</h2>
      </div>
    </div>
  );
};

export default ModuleIndex;
