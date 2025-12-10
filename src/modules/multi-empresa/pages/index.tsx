import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/* 🔵 Subpáginas do módulo Multi-Empresa */
const tabs = [
  { label: "Empresas Cadastradas", to: "empresas-cadastradas" },
  { label: "Configurações das Empresas", to: "configuracoes-empresas" },
  { label: "Acessos & Permissões", to: "acessos-permissoes" },
  { label: "Integrações Múltiplas", to: "integracoes-multiplas" },
  { label: "Relatórios Gerenciais", to: "relatorios-gerenciais" },
];

const MultiEmpresa: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Detecta se está em uma subpágina
  const isInSubpage = tabs.some((tab) =>
    location.pathname.includes(`/multi-empresa/${tab.to}`)
  );

  return (
    <div className="flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR — aparece apenas dentro das subpáginas */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/multi-empresa")}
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
        <h2 className="text-3xl font-bold tracking-tight">Multi-Empresa</h2>
        <p className="text-neutral-400 mt-1">
          Gerencie múltiplas empresas, acessos, permissões e integrações de forma centralizada.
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

      {/* 🔵 ÁREA DINÂMICA — Renderiza subpáginas */}
      <Outlet />
    </div>
  );
};

export default MultiEmpresa;
