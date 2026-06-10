import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const tabs = [
  { label: "Saldo por Motorista",  to: "/financeiro-fiscal/carteiras/saldo" },
  { label: "Histórico de Transações", to: "/financeiro-fiscal/carteiras/transacoes" },
  { label: "Solicitações de Saque",   to: "/financeiro-fiscal/carteiras/saques" },
];

const Carteiras: React.FC = () => {
  const navigate    = useNavigate();
  const { pathname } = useLocation();
  const isInSubpage  = tabs.some((t) => pathname.startsWith(t.to));

  return (
    <div className="space-y-6">
      {isInSubpage && (
        <button
          onClick={() => navigate("/financeiro-fiscal/carteiras")}
          className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all duration-200"
        >
          <ArrowLeft size={18} /> Voltar
        </button>
      )}

      <div>
        <h1 className="text-2xl font-bold text-white">Carteiras</h1>
        <p className="text-neutral-400 text-sm mt-1">Saldo, transações e saques dos motoristas.</p>
      </div>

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

      {!isInSubpage && (
        <div className="grid grid-cols-3 gap-6 mt-2">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Total em carteiras</p>
            <h2 className="text-3xl font-bold text-white mt-2">R$ 94.820</h2>
            <p className="text-emerald-400 text-xs mt-1">312 motoristas com saldo</p>
          </div>
          <div className="bg-neutral-900 border border-amber-900/30 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Saques pendentes</p>
            <h2 className="text-3xl font-bold text-amber-400 mt-2">18</h2>
            <p className="text-neutral-500 text-xs mt-1">Aguardando processamento</p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <p className="text-neutral-400 text-sm">Transações hoje</p>
            <h2 className="text-3xl font-bold text-white mt-2">437</h2>
            <p className="text-neutral-500 text-xs mt-1">Créditos e débitos</p>
          </div>
        </div>
      )}

      {isInSubpage && <Outlet />}
    </div>
  );
};

export default Carteiras;
