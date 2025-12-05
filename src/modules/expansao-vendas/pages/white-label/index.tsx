import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

// 🔵 SUBTABS DO MÓDULO WHITE LABEL
const subtabs = [
  { label: "Clientes Ativos", to: "clientes-ativos" },
  { label: "Planos", to: "planos" },
  { label: "Suporte Dedicado", to: "suporte-dedicado" },
];

const WhiteLabel: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR */}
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
      <h1 className="text-3xl font-bold tracking-tight">
        White Label
      </h1>

      {/* 🔵 TABS DAS SUBPÁGINAS */}
      <div className="flex flex-wrap gap-3">
        {subtabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `
              px-5 py-2.5 rounded-xl text-sm font-semibold 
              border shadow-md transition-all duration-200
              ${
                isActive
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_12px_#3C82FFAA]"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700"
              }
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* 🔵 ÁREA QUE RENDERIZA A SUBPÁGINA ATIVA */}
      <div className="mt-4">
        <Outlet />
      </div>

    </div>
  );
};

export default WhiteLabel;
