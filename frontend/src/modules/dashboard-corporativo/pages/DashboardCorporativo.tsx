import React from "react";
import { NavLink, Outlet, Navigate, useLocation } from "react-router-dom";
import { LayoutDashboard, Activity, DollarSign, TrendingUp, Brain } from "lucide-react";

const TABS = [
  { to: "visao-geral",  label: "Visão Geral",  icon: LayoutDashboard },
  { to: "operacional",  label: "Operacional",   icon: Activity        },
  { to: "financeiro",   label: "Financeiro",    icon: DollarSign      },
  { to: "expansao",     label: "Expansão",      icon: TrendingUp      },
  { to: "inteligencia", label: "Inteligência",  icon: Brain           },
];

const DashboardCorporativo: React.FC = () => {
  const { pathname } = useLocation();

  if (pathname === "/dashboard-corporativo" || pathname === "/dashboard-corporativo/") {
    return <Navigate to="/dashboard-corporativo/visao-geral" replace />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Corporativo</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Visão consolidada da rede — franquias, motoristas, receita e expansão
        </p>
      </div>

      <nav className="flex gap-2 flex-wrap border-b border-neutral-800 pb-4">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${
                isActive
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_12px_#3C82FF60]"
                  : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700 hover:text-white"
              }`
            }
          >
            <Icon size={15} />
            {label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
};

export default DashboardCorporativo;
