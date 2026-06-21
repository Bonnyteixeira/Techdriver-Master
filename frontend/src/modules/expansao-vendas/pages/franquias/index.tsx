import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Franquias: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const base = "/expansao-vendas/franquias";

  const tabs = [
    { label: "Pipeline de Vendas", to: `${base}/pipeline-vendas` },
    { label: "Cadastro", to: `${base}/cadastro` },
    { label: "Cobranças", to: `${base}/cobrancas` },
    { label: "Performance", to: `${base}/performance` },
    { label: "Royalty", to: `${base}/royalty` },
  ];

  return (
    <div className="p-8 text-white flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR (somente dentro do módulo) */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300 
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold tracking-tight">Franquias</h1>

      {/* 🔵 MENU SUPERIOR */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => {
          const active = pathname === tab.to || pathname.startsWith(tab.to + "/");

          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={`
                px-5 py-2.5 rounded-lg text-sm font-semibold border transition-all shadow
                ${
                  active
                    ? "bg-blue-600 text-white border-blue-600 shadow-[0_0_12px_#3C82FFAA]"
                    : "bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-blue-700 hover:text-white hover:border-blue-600"
                }
              `}
            >
              {tab.label}
            </NavLink>
          );
        })}
      </div>

      {/* RENDERIZAÇÃO DAS SUBPÁGINAS */}
      <div className="mt-4">
        <Outlet />
      </div>

    </div>
  );
};

export default Franquias;
