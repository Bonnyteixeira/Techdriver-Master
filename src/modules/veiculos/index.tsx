import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const tabs = [
  { label: "Cadastro Geral", path: "cadastro-geral" },
  { label: "Categorias Associadas", path: "categorias-associadas" },
  { label: "Documentação", path: "documentacao" },
  { label: "Fotos", path: "fotos" },
  { label: "Situação", path: "situacao" },
  { label: "Vistorias", path: "vistorias" },
  { label: "Histórico de Uso", path: "historico-uso" },
  { label: "Seguros & Proteção", path: "seguros-protecao" },
  { label: "Incidentes", path: "incidentes" },
];

const Veiculos: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("");

  const handleSelect = (path: string) => {
    setActiveTab(path);
    navigate(`/veiculos/${path}`);
  };

  return (
    <div className="space-y-8">

      {/* 🔵 BOTÃO VOLTAR — Apenas dentro do módulo */}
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

      {/* 🔵 TÍTULO */}
      <h1 className="text-3xl font-bold text-neutral-900">Veículos</h1>

      {/* 🔵 BOTÕES DAS SUBPÁGINAS */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <button
            key={tab.path}
            onClick={() => handleSelect(tab.path)}
            className={`
              px-4 py-2 rounded-xl text-sm font-semibold border transition-all
              ${activeTab === tab.path
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-200 text-neutral-700 border-neutral-300 hover:bg-[#E5F0FF] hover:text-[#0055FF] hover:border-[#0055FF]"
              }
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Descrição inicial */}
      <p className="text-neutral-600">
        Selecione uma funcionalidade acima para gerenciar os veículos da plataforma.
      </p>

    </div>
  );
};

export default Veiculos;
