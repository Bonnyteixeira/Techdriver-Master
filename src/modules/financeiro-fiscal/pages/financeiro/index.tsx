import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Fluxo de Caixa", to: "/financeiro-fiscal/financeiro/fluxo-caixa" },
  { label: "Contas a Pagar / Receber", to: "/financeiro-fiscal/financeiro/contas-pagar-receber" },
  { label: "DRE e Balanço", to: "/financeiro-fiscal/financeiro/dre-balanco" },
  { label: "Projeções", to: "/financeiro-fiscal/financeiro/projecoes" },
  { label: "Faturamento Geral", to: "/financeiro-fiscal/financeiro/faturamento-geral" },
];

const Financeiro: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-8">
      {/* 🔙 Voltar (apenas em subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/financeiro-fiscal/financeiro")}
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
        <h1 className="text-3xl font-bold tracking-tight">Financeiro</h1>
        <p className="text-neutral-400 mt-1">
          Controle completo de fluxo de caixa, contas, projeções e faturamento.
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

export default Financeiro;
