import React from "react";
import { useNavigate, useLocation } from "react-router-dom";

const tabs = [
  { label: "Dashboard Comercial", to: "/expansao-vendas/dashboard-comercial" },
  { label: "Leads", to: "/expansao-vendas/leads" },
  { label: "Pipeline Comercial", to: "/expansao-vendas/pipeline-comercial" },
  { label: "Propostas", to: "/expansao-vendas/propostas" },
  { label: "Contratos", to: "/expansao-vendas/contratos" },
  { label: "Implantação", to: "/expansao-vendas/implantacao" },
  { label: "Franquias em Implantação", to: "/expansao-vendas/franquias-implantacao" },
  { label: "Metas Comerciais", to: "/expansao-vendas/metas-comerciais" },
  { label: "Agenda Comercial", to: "/expansao-vendas/agenda-comercial" },
  { label: "Simulador de Franquia", to: "/expansao-vendas/simulador-franquia" },
];

const resumoCards = [
  { label: "Leads Captados", valor: "127", cor: "text-blue-400", delta: "↑ +23% vs mês anterior" },
  { label: "Propostas Enviadas", valor: "43", cor: "text-purple-400", delta: "↑ +12% vs mês anterior" },
  { label: "Contratos em Negociação", valor: "18", cor: "text-yellow-400", delta: "→ 4 novos esta semana" },
  { label: "Franquias Vendidas", valor: "12", cor: "text-green-400", delta: "↑ +3 este mês" },
  { label: "Franquias Implantadas", valor: "8", cor: "text-teal-400", delta: "→ 4 em andamento" },
  { label: "Meta Mensal", valor: "75%", cor: "text-orange-400", delta: "→ 9 de 12 franquias" },
];

const ExpansaoVendas: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isRoot = pathname === "/expansao-vendas";
  const isActive = (to: string) => pathname.startsWith(to);

  return (
    <div className="p-8 text-white">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Expansão & Vendas</h1>
        <p className="text-neutral-400 mt-1">CRM completo para gestão da expansão da rede de franquias TechDriver.</p>
      </div>

      <div className="flex flex-wrap gap-2 mb-8">
        {tabs.map((tab) => (
          <button
            key={tab.to}
            onClick={() => navigate(tab.to)}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-all ${
              isActive(tab.to)
                ? "bg-[#0055FF] text-white shadow-md"
                : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isRoot && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {resumoCards.map((card) => (
            <div key={card.label} className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
              <p className="text-neutral-400 text-sm">{card.label}</p>
              <h2 className={`text-3xl font-bold mt-2 ${card.cor}`}>{card.valor}</h2>
              <p className="text-neutral-500 text-xs mt-1">{card.delta}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExpansaoVendas;
