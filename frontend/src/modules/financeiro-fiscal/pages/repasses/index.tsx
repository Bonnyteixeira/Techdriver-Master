import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Repasse Motoristas", to: "/financeiro-fiscal/repasses/repasse-motoristas" },
  { label: "Repasse Franquias", to: "/financeiro-fiscal/repasses/repasse-franquias" },
  { label: "Repasse White Label", to: "/financeiro-fiscal/repasses/repasse-white-label" },
  { label: "Ajustes automáticos", to: "/financeiro-fiscal/repasses/ajustes-automaticos" },
];

const Repasses: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-8">
      {/* 🔙 Voltar (somente em subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/financeiro-fiscal/repasses")}
          className="
            flex items-center gap-2 w-fit
            px-4 py-2 rounded-xl text-sm font-semibold
            bg-neutral-800 text-neutral-300
            border border-neutral-700
            hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]
            transition-all duration-200
          "
        >
          <ArrowLeft size={18} />
          Voltar
        </button>
      )}

      {/* Título */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Repasses</h1>
        <p className="text-neutral-400 mt-1">
          Gestão de repasses para motoristas, franquias e clientes white-label.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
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
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
              }
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* Conteúdo dinâmico */}
      <Outlet />
    </div>
  );
};

export default Repasses;
