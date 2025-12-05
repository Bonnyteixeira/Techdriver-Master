import React from "react";
import { useNavigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Franquias", to: "/expansao-vendas/franquias" },
  { label: "White Label", to: "/expansao-vendas/white-label" },
  { label: "Marketing Corporativo", to: "/expansao-vendas/marketing-corporativo" },
  { label: "Prospecção Corporativa", to: "/expansao-vendas/prospeccao-corporativa" },
];

const ExpansaoVendas: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Detecta se está em uma subpágina
  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-10">

      {/* 🔙 BOTÃO VOLTAR (somente subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/expansao-vendas")}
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

      {/* Título principal */}
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Expansão & Vendas</h1>
        <p className="text-neutral-400 mt-1">
          Indicadores gerais do setor corporativo, franquias e white-label.
        </p>
      </div>

      {/* 🔵 BOTÕES DAS SUBPÁGINAS */}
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

      {/* ============================ */}
      {/* 🔥 RESUMO DOS INDICATIVOS   */}
      {/* ============================ */}
      {!isInSubpage && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">

          {/* 📌 TOTAL DE FRANQUIAS ATIVAS */}
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Franquias Ativas</p>
            <h2 className="text-3xl font-bold text-white mt-2">42</h2>
            <p className="text-green-400 text-xs mt-1">↑ +12% no mês</p>
          </div>

          {/* 📌 CLIENTES WHITE-LABEL */}
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Clientes White Label</p>
            <h2 className="text-3xl font-bold text-white mt-2">18</h2>
            <p className="text-blue-400 text-xs mt-1">Contrato médio: R$ 8.900</p>
          </div>

          {/* 📌 PIPELINE CORPORATIVO */}
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Leads Corporativos Ativos</p>
            <h2 className="text-3xl font-bold text-white mt-2">67</h2>
            <p className="text-yellow-400 text-xs mt-1">23 em negociação</p>
          </div>

          {/* 📌 RECEITAS PREVISTAS */}
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Receita Prevista (Q1)</p>
            <h2 className="text-3xl font-bold text-white mt-2">R$ 1.240.000</h2>
            <p className="text-green-400 text-xs mt-1">↑ Projeção +18%</p>
          </div>

        </div>
      )}

      {/* 🌐 SUBPÁGINAS DINÂMICAS */}
      {isInSubpage && <Outlet />}

    </div>
  );
};

export default ExpansaoVendas;
