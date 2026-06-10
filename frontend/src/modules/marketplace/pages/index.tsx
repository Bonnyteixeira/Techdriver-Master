import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Store, Plus, List, Info } from "lucide-react";

const tabs = [
  { label: "Lista de Parceiros",  to: "/marketplace/lista" },
  { label: "Cadastrar Parceiro",  to: "/marketplace/cadastrar" },
  { label: "Detalhes",            to: "/marketplace/detalhes" },
];

const Marketplace: React.FC = () => {
  const navigate   = useNavigate();
  const { pathname } = useLocation();
  const isInSubpage = tabs.some((t) => pathname.startsWith(t.to));

  return (
    <div className="flex flex-col gap-8">

      {isInSubpage && (
        <button
          onClick={() => navigate("/marketplace")}
          className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all duration-200"
        >
          <ArrowLeft size={18} /> Voltar
        </button>
      )}

      <div>
        <h1 className="text-4xl font-bold tracking-tight">Marketplace</h1>
        <p className="text-neutral-400 mt-1">
          Gestão de parceiros comerciais — oficinas, seguradoras, rastreadores e benefícios para motoristas. (doc/17 §Fase 7)
        </p>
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-2">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <List className="text-[#00E5FF]" size={24} />
              <h3 className="text-lg font-semibold text-white">Lista de Parceiros</h3>
            </div>
            <p className="text-neutral-400 text-sm">Visualize e gerencie todos os parceiros ativos por categoria e status.</p>
            <button onClick={() => navigate("/marketplace/lista")} className="mt-4 text-sm text-[#0055FF] hover:underline">Ver parceiros →</button>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <Plus className="text-emerald-400" size={24} />
              <h3 className="text-lg font-semibold text-white">Cadastrar Parceiro</h3>
            </div>
            <p className="text-neutral-400 text-sm">Adicione novos parceiros ao marketplace com categoria, contato e condições.</p>
            <button onClick={() => navigate("/marketplace/cadastrar")} className="mt-4 text-sm text-[#0055FF] hover:underline">Cadastrar →</button>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <Store className="text-violet-400" size={24} />
              <h3 className="text-lg font-semibold text-white">Detalhes do Parceiro</h3>
            </div>
            <p className="text-neutral-400 text-sm">Consulte detalhes, ative, suspenda ou encerre parceiros individualmente.</p>
            <button onClick={() => navigate("/marketplace/detalhes")} className="mt-4 text-sm text-[#0055FF] hover:underline">Ver detalhes →</button>
          </div>
        </div>
      )}

      {isInSubpage && <Outlet />}
    </div>
  );
};

export default Marketplace;
