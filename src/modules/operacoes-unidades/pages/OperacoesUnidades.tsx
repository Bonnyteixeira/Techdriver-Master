import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Unidades Próprias", to: "/operacoes-unidades/unidades-proprias" },
  { label: "Suporte Master", to: "/operacoes-unidades/suporte-master" },
  { label: "Monitoramento", to: "/operacoes-unidades/monitoramento" },
  { label: "Configurações da Unidade", to: "/operacoes-unidades/configuracoes-unidade" },
];

const OperacoesUnidades: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Detecta se está em subpágina
  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-10">

      {/* 🔙 BOTÃO VOLTAR (somente em subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/operacoes-unidades")}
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

      {/* TÍTULO PRINCIPAL */}
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Operações & Unidades</h1>
        <p className="text-neutral-400 mt-1">
          Controle total das unidades da rede TechDriver e suas operações.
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

      {/* 🌐 CONTEÚDO DINÂMICO */}
      {isInSubpage && <Outlet />}

    </div>
  );
};

export default OperacoesUnidades;
