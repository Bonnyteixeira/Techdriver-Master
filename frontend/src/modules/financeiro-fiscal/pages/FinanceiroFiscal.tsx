import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Financeiro", to: "/financeiro-fiscal/financeiro" },
  { label: "Repasses", to: "/financeiro-fiscal/repasses" },
  { label: "Fiscal & Contábil", to: "/financeiro-fiscal/fiscal-contabil" },
  { label: "Cobrança", to: "/financeiro-fiscal/cobranca" },
  { label: "Pagamentos", to: "/financeiro-fiscal/pagamentos" },
  { label: "Carteiras", to: "/financeiro-fiscal/carteiras" },
];

const FinanceiroFiscal: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Detecta se está em uma subpágina
  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  return (
    <div className="flex flex-col gap-10">

      {/* 🔙 BOTÃO VOLTAR */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/financeiro-fiscal")}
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

      {/* 🔵 TÍTULO PRINCIPAL */}
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Financeiro & Fiscal</h1>
        <p className="text-neutral-400 mt-1">
          Controle completo de finanças, repasses, fiscal e processos contábeis.
        </p>
      </div>

      {/* 🔵 TABS SUPERIORES */}
      <div className="flex flex-wrap gap-3">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              isActive
                ? "px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] shadow-[0_0_12px_#3C82FFAA]"
                : "px-5 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD] transition-all duration-200"
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* 🔵 DASHBOARD PRINCIPAL (somente se NÃO estiver dentro de subpágina) */}
      {!isInSubpage && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">

          {/* CARD FINANCEIRO */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Saldo Geral</p>
            <h2 className="text-3xl font-bold text-white mt-2">R$ 842.700</h2>
            <p className="text-green-400 text-xs mt-1">↑ +8% no mês</p>
          </div>

          {/* CARD REPASSES */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Repasses Pendentes</p>
            <h2 className="text-3xl font-bold text-white mt-2">37</h2>
            <p className="text-yellow-400 text-xs mt-1">Atenção: processamento diário</p>
          </div>

          {/* CARD FISCAL */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Notas Emitidas (mês)</p>
            <h2 className="text-3xl font-bold text-white mt-2">1.294</h2>
            <p className="text-blue-400 text-xs mt-1">Ambiente: Produção</p>
          </div>

          {/* CARD COBRANÇA */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Inadimplência</p>
            <h2 className="text-3xl font-bold text-white mt-2">4,7%</h2>
            <p className="text-red-400 text-xs mt-1">Risco moderado</p>
          </div>

        </div>
      )}

      {/* 🔵 ÁREA DINÂMICA DAS SUBPÁGINAS */}
      {isInSubpage && <Outlet />}

    </div>
  );
};

export default FinanceiroFiscal;
