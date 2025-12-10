// src/modules/central-atendimento/pages/index.tsx
import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SubPageButton {
  id: string;
  label: string;
  route: string;
}

const subPages: SubPageButton[] = [
  { id: "painel-atendimento", label: "Painel de Atendimento", route: "painel-atendimento" },
  { id: "criar-corrida-manualmente", label: "Criar Corrida Manualmente", route: "criar-corrida-manualmente" },
  { id: "painel-corridas-criadas", label: "Painel de Corridas Criadas", route: "painel-corridas-criadas" },
  { id: "operadores", label: "Operadores", route: "operadores" },
  { id: "historico-chamadas", label: "Histórico de Chamadas", route: "historico-chamadas" },
];

const CentralAtendimentoIndex: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("painel-atendimento");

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

      {/* 🔵 CABEÇALHO DO MÓDULO */}
      <h1 className="text-2xl font-bold text-white mb-6">
        Central de Atendimento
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

      {/* ÁREA DE CONTEÚDO INICIAL */}
      <div className="mt-8 text-slate-300">
        <h2 className="text-xl font-semibold">
          Selecione uma função acima para iniciar o atendimento
        </h2>
      </div>
    </div>
  );
};

export default CentralAtendimentoIndex;
