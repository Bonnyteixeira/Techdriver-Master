import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const WhiteLabel: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const base = "/expansao-vendas/white-label";

  const subtabs = [
    { label: "Clientes Ativos", to: `${base}/clientes-ativos` },
    { label: "Planos", to: `${base}/planos` },
    { label: "Suporte Dedicado", to: `${base}/suporte-dedicado` },
  ];

  return (
    <div className="p-8 text-white flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300 
          border border-neutral-700
          hover:bg-blue-700 hover:text-white hover:border-blue-600
          transition-all
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold tracking-tight">
        White Label
      </h1>

      {/* TABS DAS SUBPÁGINAS */}
      <div className="flex flex-wrap gap-3">
        {subtabs.map((tab) => {
          const active = pathname === tab.to || pathname.startsWith(tab.to + "/");

          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={`
                px-5 py-2.5 rounded-lg text-sm font-semibold border shadow transition-all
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

      {/* SUBPÁGINA RENDERIZADA */}
      <div className="mt-4">
        <Outlet />
      </div>

    </div>
  );
};

export default WhiteLabel;
