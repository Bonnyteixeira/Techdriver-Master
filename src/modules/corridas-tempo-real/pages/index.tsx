import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CorridasTempoRealIndex: React.FC = () => {
  const navigate = useNavigate();
  const [active, setActive] = useState("");

  const tabs = [
    { id: "busca", label: "Corridas em Busca", path: "/corridas-tempo-real/corridas-em-busca" },
    { id: "andamento", label: "Corridas em Andamento", path: "/corridas-tempo-real/corridas-em-andamento" },
    { id: "cancelamentos", label: "Cancelamentos", path: "/corridas-tempo-real/cancelamentos" },
    { id: "transferencias", label: "Transferências", path: "/corridas-tempo-real/transferencias" },
    { id: "trajeto", label: "Trajeto ao Vivo", path: "/corridas-tempo-real/trajeto-ao-vivo" },
  ];

  return (
    <div className="p-6 space-y-6 text-white">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] rounded-lg 
          hover:bg-[#1A6BFF] transition-all 
          flex items-center gap-2 text-white
        "
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      {/* Título */}
      <h1 className="text-3xl font-bold text-white">Corridas em Tempo Real</h1>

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
                  ? "bg-[#0055FF] border-[#0047DD] text-white shadow"
                  : "bg-neutral-800 border-neutral-600 text-neutral-200 hover:bg-[#1A6BFF] hover:text-white hover:border-[#3C82FF]"
              }
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Placeholder Inicial */}
      <div className="mt-6 p-6 border border-neutral-700 rounded-lg bg-neutral-900 text-neutral-300">
        Selecione uma das opções acima para acompanhar as corridas em tempo real.
      </div>

    </div>
  );
};

export default CorridasTempoRealIndex;
