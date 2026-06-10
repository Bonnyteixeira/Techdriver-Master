// unidades-proprias/index.tsx
import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Painel da Unidade", to: "/operacoes-unidades/unidades-proprias/painel-unidade" },
  { label: "Relatórios", to: "/operacoes-unidades/unidades-proprias/relatorios-unidade" },
  { label: "Comparativos", to: "/operacoes-unidades/unidades-proprias/comparativos-unidade" },
];

const UnidadesProprias: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isInSubpage = tabs.some(tab => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-8">

      {/* BOTÃO VOLTAR */}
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
        <h1 className="text-3xl font-bold tracking-tight">Unidades Próprias</h1>
        <p className="text-neutral-400 mt-1">Gestão operacional das unidades próprias do grupo.</p>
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

      {/* SUBPÁGINAS */}
      <Outlet />

    </div>
  );
};

export default UnidadesProprias;
