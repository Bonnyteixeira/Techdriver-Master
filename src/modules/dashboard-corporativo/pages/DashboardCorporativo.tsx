import React from "react";
import { Outlet, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, TrendingUp, MapPinned, Bell, Activity, Flame } from "lucide-react";

const tabs = [
  { label: "Resumo Financeiro", to: "/dashboard-corporativo/resumo-financeiro" },
  { label: "Mapa de Expansão", to: "/dashboard-corporativo/mapa-expansao" },
  { label: "Alertas de Sistema", to: "/dashboard-corporativo/alertas-sistema" },
  { label: "Indicadores de Mobilidade", to: "/dashboard-corporativo/indicadores-mobilidade" },
  { label: "Heatmap Resumido", to: "/dashboard-corporativo/heatmap-resumido" },
];

const DashboardCorporativo: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  // ============================
  // DASHBOARD PRINCIPAL (Home)
  // ============================
  const renderDashboardHome = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mt-6">

      {/* Card: Resumo Financeiro */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-lg hover:shadow-blue-900/20 transition-all">
        <div className="flex items-center gap-3 mb-3">
          <TrendingUp className="text-[#00E5FF]" size={26} />
          <h3 className="text-xl font-semibold text-white">Resumo Financeiro</h3>
        </div>
        <p className="text-neutral-400 text-sm leading-relaxed">
          Receita total do mês, lucro líquido, CAC médio e evolução de faturamento.
        </p>
        <button
          onClick={() => navigate("/dashboard-corporativo/resumo-financeiro")}
          className="mt-4 text-sm text-[#0055FF] hover:underline"
        >
          Ver detalhes →
        </button>
      </div>

      {/* Card: Mapa de Expansão */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-lg hover:shadow-blue-900/20 transition-all">
        <div className="flex items-center gap-3 mb-3">
          <MapPinned className="text-[#00E5FF]" size={26} />
          <h3 className="text-xl font-semibold text-white">Mapa de Expansão</h3>
        </div>
        <p className="text-neutral-400 text-sm">
          Ranking de franquias, cidades com melhor desempenho e taxa de expansão mensal.
        </p>
        <button
          onClick={() => navigate("/dashboard-corporativo/mapa-expansao")}
          className="mt-4 text-sm text-[#0055FF] hover:underline"
        >
          Ver mapa →
        </button>
      </div>

      {/* Card: Alertas de Sistema */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-lg hover:shadow-blue-900/20 transition-all">
        <div className="flex items-center gap-3 mb-3">
          <Bell className="text-[#00E5FF]" size={26} />
          <h3 className="text-xl font-semibold text-white">Alertas de Sistema</h3>
        </div>
        <p className="text-neutral-400 text-sm">
          Royalties atrasados, tickets críticos e notificações importantes da rede.
        </p>
        <button
          onClick={() => navigate("/dashboard-corporativo/alertas-sistema")}
          className="mt-4 text-sm text-[#0055FF] hover:underline"
        >
          Ver alertas →
        </button>
      </div>

      {/* Card: Indicadores de Mobilidade */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-lg hover:shadow-blue-900/20 transition-all">
        <div className="flex items-center gap-3 mb-3">
          <Activity className="text-[#00E5FF]" size={26} />
          <h3 className="text-xl font-semibold text-white">Indicadores de Mobilidade</h3>
        </div>
        <p className="text-neutral-400 text-sm">
          Corridas do dia, motoristas online/offline e ganhos totais da operação.
        </p>
        <button
          onClick={() => navigate("/dashboard-corporativo/indicadores-mobilidade")}
          className="mt-4 text-sm text-[#0055FF] hover:underline"
        >
          Ver indicadores →
        </button>
      </div>

      {/* Card: Heatmap Operacional */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-lg hover:shadow-blue-900/20 transition-all">
        <div className="flex items-center gap-3 mb-3">
          <Flame className="text-[#00E5FF]" size={26} />
          <h3 className="text-xl font-semibold text-white">Heatmap Resumido</h3>
        </div>
        <p className="text-neutral-400 text-sm">
          Visualização de regiões mais quentes da operação em tempo real.
        </p>
        <button
          onClick={() => navigate("/dashboard-corporativo/heatmap-resumido")}
          className="mt-4 text-sm text-[#0055FF] hover:underline"
        >
          Abrir heatmap →
        </button>
      </div>

    </div>
  );

  return (
    <div className="flex flex-col gap-8">

      {/* 🔵 BOTÃO VOLTAR (somente nas subpáginas) */}
      {isInSubpage && (
        <button
          onClick={() => navigate("/dashboard-corporativo")}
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

      {/* TÍTULO */}
      <h1 className="text-4xl font-bold tracking-tight">
        Dashboard Corporativo
      </h1>

      {/* 🔵 TABS DE NAVEGAÇÃO */}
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

      {/* 🔵 CONTEÚDO PRINCIPAL */}
      <div className="mt-4">
        {isInSubpage ? <Outlet /> : renderDashboardHome()}
      </div>
    </div>
  );
};

export default DashboardCorporativo;
