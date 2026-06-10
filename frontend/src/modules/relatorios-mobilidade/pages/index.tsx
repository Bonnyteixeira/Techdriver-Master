// src/modules/relatorios-mobilidade/pages/index.tsx
import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SubPageButton {
  id: string;
  label: string;
  route: string;
}

// 🔵 LISTA DAS SUBPÁGINAS
const subPages: SubPageButton[] = [
  { id: "motoristas-ativos", label: "Motoristas Ativos", route: "motoristas-ativos" },
  { id: "passageiros-ativos", label: "Passageiros Ativos", route: "passageiros-ativos" },
  { id: "tempo-espera", label: "Tempo de Espera", route: "tempo-espera" },
  { id: "oferta-demanda", label: "Oferta × Demanda", route: "oferta-demanda" },
  { id: "dinamica", label: "Dinâmica", route: "dinamica" },
  { id: "categorias-mais-usadas", label: "Categorias Mais Usadas", route: "categorias-mais-usadas" },
  { id: "regioes-mais-quentes", label: "Regiões Mais Quentes", route: "regioes-mais-quentes" },
];

const RelatoriosMobilidadeIndex: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("motoristas-ativos");

  const handleSelect = (page: SubPageButton) => {
    setActiveTab(page.id);
    navigate(page.route);
  };

  return (
    <div className="p-6">

      {/* 🔙 BOTÃO VOLTAR — SOMENTE DENTRO DO MÓDULO */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 
          text-slate-300 hover:text-white 
          transition mb-6
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* 🔵 CABEÇALHO */}
      <h1 className="text-2xl font-bold text-white mb-6">
        Relatórios de Mobilidade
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

      {/* 🔸 ÁREA INICIAL */}
      <div className="mt-8 text-slate-300">
        <h2 className="text-xl font-semibold">
          Selecione um relatório acima para visualizar os dados
        </h2>
      </div>
    </div>
  );
};

export default RelatoriosMobilidadeIndex;
