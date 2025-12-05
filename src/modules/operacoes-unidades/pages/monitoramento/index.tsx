import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Status das plataformas", to: "status-plataformas" },
  { label: "Logs", to: "logs" },
  { label: "Alertas técnicos", to: "alertas-tecnicos" },
];

const Monitoramento: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Verifica se está dentro de alguma subpágina
  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR (somente subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/operacoes-unidades/monitoramento")}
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
      )}

      {/* 🔵 TÍTULO PRINCIPAL */}
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Monitoramento</h2>
        <p className="text-neutral-400 mt-1">
          Acompanhamento técnico das plataformas, alertas e logs operacionais.
        </p>
      </div>

      {/* 🔵 TABS DAS SUBPÁGINAS */}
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
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
              }
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* 🔵 ÁREA DINÂMICA PARA SUBPÁGINAS */}
      <Outlet />
    </div>
  );
};

export default Monitoramento;
