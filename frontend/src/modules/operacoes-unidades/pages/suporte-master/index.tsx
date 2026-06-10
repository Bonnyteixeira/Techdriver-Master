// suporte-master/index.tsx
import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Tickets", to: "/operacoes-unidades/suporte-master/tickets" },
  { label: "Base de Conhecimento", to: "/operacoes-unidades/suporte-master/base-conhecimento" },
  { label: "SLA", to: "/operacoes-unidades/suporte-master/sla" },
];

const SuporteMaster: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isInSubpage = tabs.some(tab => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-8">

      {/* VOLTAR */}
      <button
        onClick={() => navigate("/operacoes-unidades")}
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

      {/* TÍTULO */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Suporte Master</h1>
        <p className="text-neutral-400 mt-1">Gestão de tickets, SLAs e conhecimento operacional.</p>
      </div>

      {/* TABS */}
      <div className="flex flex-wrap gap-3">
        {tabs.map(tab => (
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
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
              }
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      <Outlet />
    </div>
  );
};

export default SuporteMaster;
