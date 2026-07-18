import React, { useEffect, useState } from "react";
import { Outlet, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, TrendingUp, MapPinned, Bell, Activity, Flame, Car, Users, MapPin } from "lucide-react";
import { estatisticasMotoristas, type MotoristasStats } from "../../../services/motoristas.service";
import { estatisticasPassageiros, type PassageirosStats } from "../../../services/passageiros.service";
import { estatisticasCidades, type CidadesStats } from "../../../services/cities.service";

const tabs = [
  { label: "Resumo Financeiro", to: "/dashboard-corporativo/resumo-financeiro" },
  { label: "Mapa de Expansão", to: "/dashboard-corporativo/mapa-expansao" },
  { label: "Alertas de Sistema", to: "/dashboard-corporativo/alertas-sistema" },
  { label: "Indicadores de Mobilidade", to: "/dashboard-corporativo/indicadores-mobilidade" },
  { label: "Heatmap Resumido", to: "/dashboard-corporativo/heatmap-resumido" },
];

interface KPIState {
  motoristas: MotoristasStats | null;
  passageiros: PassageirosStats | null;
  cidades: CidadesStats | null;
  loading: boolean;
}

const KPISkeleton: React.FC = () => (
  <div className="h-5 w-14 bg-neutral-700 rounded animate-pulse" />
);

const DashboardCorporativo: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [kpi, setKpi] = useState<KPIState>({
    motoristas: null,
    passageiros: null,
    cidades: null,
    loading: true,
  });

  const isInSubpage = tabs.some((tab) => location.pathname.includes(tab.to));

  useEffect(() => {
    Promise.allSettled([
      estatisticasMotoristas(),
      estatisticasPassageiros(),
      estatisticasCidades(),
    ]).then(([mot, pass, cid]) => {
      setKpi({
        motoristas: mot.status === "fulfilled" ? mot.value : null,
        passageiros: pass.status === "fulfilled" ? pass.value : null,
        cidades: cid.status === "fulfilled" ? cid.value : null,
        loading: false,
      });
    });
  }, []);

  const kpiCards = [
    {
      icon: <Car size={18} className="text-[#00E5FF]" />,
      label: "Motoristas Ativos",
      value: kpi.loading ? null : (kpi.motoristas?.ativos ?? "—"),
      sub: kpi.loading ? null : `${kpi.motoristas?.total ?? 0} total`,
    },
    {
      icon: <Users size={18} className="text-violet-400" />,
      label: "Passageiros Ativos",
      value: kpi.loading ? null : (kpi.passageiros?.ativos ?? "—"),
      sub: kpi.loading ? null : `${kpi.passageiros?.total ?? 0} total`,
    },
    {
      icon: <MapPin size={18} className="text-emerald-400" />,
      label: "Cidades Operando",
      value: kpi.loading ? null : (kpi.cidades?.ativas ?? "—"),
      sub: kpi.loading ? null : `${kpi.cidades?.total ?? 0} cadastradas`,
    },
    {
      icon: <TrendingUp size={18} className="text-amber-400" />,
      label: "Motoristas Pendentes",
      value: kpi.loading ? null : (kpi.motoristas?.pendentes ?? "—"),
      sub: "aguardando aprovação",
    },
    {
      icon: <Activity size={18} className="text-rose-400" />,
      label: "Suspensos",
      value: kpi.loading ? null : (kpi.motoristas?.suspensos ?? "—"),
      sub: "motoristas suspensos",
    },
    {
      icon: <MapPinned size={18} className="text-sky-400" />,
      label: "Franquias",
      value: kpi.loading ? null : (kpi.cidades?.franquias ?? "—"),
      sub: `${kpi.cidades?.proprias ?? "—"} próprias`,
    },
  ];

  const renderDashboardHome = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mt-6">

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

      <h1 className="text-4xl font-bold tracking-tight">
        Dashboard Corporativo
      </h1>

      {/* Navegação das subpáginas — acima dos cards, padrão do sistema */}
      <div className="flex flex-nowrap gap-2 overflow-x-auto">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `
              shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold
              border transition-all duration-200
              ${
                isActive
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_10px_#3C82FFAA]"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
              }
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* KPI bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3"
          >
            <div className="flex items-center gap-2 mb-1">
              {card.icon}
              <p className="text-xs text-neutral-400 truncate">{card.label}</p>
            </div>
            <p className="text-2xl font-bold text-white">
              {card.value === null ? <KPISkeleton /> : card.value}
            </p>
            <p className="text-xs text-neutral-500 mt-0.5">
              {card.sub === null ? <span className="h-3 w-16 bg-neutral-700 rounded animate-pulse inline-block" /> : card.sub}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4">
        {isInSubpage ? <Outlet /> : renderDashboardHome()}
      </div>
    </div>
  );
};

export default DashboardCorporativo;
