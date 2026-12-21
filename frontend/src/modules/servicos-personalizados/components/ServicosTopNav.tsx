import React from "react";
import { NavLink } from "react-router-dom";

const TABS = [
  { label: "Dashboard", to: "/servicos-personalizados", end: true },
  { label: "Serviços", to: "/servicos-personalizados/servicos" },
];

/** Navegação entre as telas do módulo Serviços Personalizados (mesmo visual dos outros módulos). */
export const ServicosTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
    {TABS.map((tab) => (
      <NavLink
        key={tab.to}
        to={tab.to}
        end={tab.end}
        className={({ isActive }) =>
          `shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isActive
              ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_10px_#3C82FFAA]"
              : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
          }`
        }
      >
        {tab.label}
      </NavLink>
    ))}
  </div>
);

export default ServicosTopNav;
