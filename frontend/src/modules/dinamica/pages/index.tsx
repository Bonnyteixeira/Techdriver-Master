import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const DinamicaMain = () => {
  const navigate = useNavigate();
  const [active, setActive] = useState("");

  const tabs = [
    { id: "heatmap", label: "Heatmap de Demanda", path: "/dinamica/heatmap-demanda" },
    { id: "multiplicadores", label: "Multiplicadores", path: "/dinamica/multiplicadores" },
    { id: "regras-auto", label: "Regras Automáticas", path: "/dinamica/regras-automaticas" },
    { id: "eventos", label: "Eventos Especiais", path: "/dinamica/eventos-especiais" },
    { id: "ia-logs", label: "Logs de IA", path: "/dinamica/ia-logs" },
  ];

  return (
    <div className="p-6 space-y-6 text-white">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-[#0055FF] rounded-lg hover:bg-[#1A6BFF] transition-all flex items-center gap-2 text-white"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <h1 className="text-3xl font-bold">Dinâmica</h1>

      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActive(tab.id);
              navigate(tab.path);
            }}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-all border ${
              active === tab.id
                ? "bg-[#0055FF] text-white border-[#0047DD] shadow"
                : "bg-neutral-800 text-neutral-200 border-neutral-600 hover:bg-[#1A6BFF] hover:text-white hover:border-[#3C82FF]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6 p-6 border border-neutral-700 rounded-lg bg-neutral-900 text-neutral-300">
        Selecione uma opção acima para gerenciar a dinâmica da plataforma.
      </div>
    </div>
  );
};

export default DinamicaMain;
