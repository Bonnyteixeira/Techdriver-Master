import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Pipeline de Vendas", to: "pipeline-vendas" },
  { label: "Cadastro", to: "cadastro" },
  { label: "Cobranças", to: "cobrancas" },
  { label: "Performance", to: "performance" },
];

const Franquias: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-8">

      {/* Botão voltar */}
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

      {/* Título */}
      <h1 className="text-4xl font-bold tracking-tight">
        Franquias
      </h1>

      {/* Tabs */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `
                px-5 py-2.5 rounded-xl text-sm font-semibold 
                border transition-all duration-200 shadow-md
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

      {/* Render da subpágina */}
      <div className="mt-4">
        <Outlet />
      </div>
    </div>
  );
};

export default Franquias;
