import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const TarifasPrecos: React.FC = () => {
  const navigate = useNavigate();
  const [active, setActive] = useState<string>("");

  const tabs = [
    { id: "tarifas-base", label: "Tarifas Base", path: "/tarifas-precos/tarifas-base" },
    { id: "tarifas-cidade", label: "Tarifas por Cidade", path: "/tarifas-precos/tarifas-cidade" },
    { id: "tarifas-regiao", label: "Tarifas por Região", path: "/tarifas-precos/tarifas-regiao" },
    { id: "tarifas-horario", label: "Tarifas por Horário", path: "/tarifas-precos/tarifas-horario" },
    { id: "tarifas-especiais", label: "Tarifas Especiais", path: "/tarifas-precos/tarifas-especiais" },
  ];

  return (
    <div className="p-6 space-y-6 text-white">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] rounded-lg
          hover:bg-[#1A6BFF] transition-all flex items-center gap-2
          text-white
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* Título */}
      <h1 className="text-3xl font-bold text-white">Tarifas & Preços</h1>

      {/* Botões das Subpáginas */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActive(tab.id);
              navigate(tab.path);
            }}
            className={`
              px-4 py-2 rounded-lg font-semibold text-sm transition-all border
              ${
                active === tab.id
                  ? "bg-[#0055FF] text-white border-[#0047DD]"
                  : "bg-neutral-800 text-neutral-200 border-neutral-600 hover:bg-[#1A6BFF] hover:text-white"
              }
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Placeholder inicial */}
      <div className="mt-6 p-6 border border-neutral-700 rounded-lg bg-neutral-900 text-neutral-300">
        Selecione uma das opções acima para gerenciar as tarifas e preços da plataforma.
      </div>
    </div>
  );
};

export default TarifasPrecos;
