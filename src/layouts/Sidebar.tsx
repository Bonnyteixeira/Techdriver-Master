import React, { useState } from "react";
import {
  Menu,
  Building2,
  TrendingUp,
  Layers,
  Wallet,
  Users,
  Scale,
  ServerCog,
  Activity,
  Car,
  UserCircle,
  CarFront,
  Flame,
  Clock4,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const navigate = useNavigate();

  // 🔵 Classe base para TODOS os botões do menu (inclusive Sistema & Configurações)
  const buttonClass =
    "group flex items-center gap-3 w-full px-4 py-2 rounded-xl " +
    "bg-[#0055FF] text-white font-semibold border border-[#0047DD] shadow-md " +
    "hover:bg-[#1A6BFF] hover:border-[#3C82FF] " +
    "hover:shadow-[0_0_14px_#3C82FFAA] transition-all duration-200";

  return (
    <aside
      className={`
        ${isCollapsed ? "w-20" : "w-72"}
        bg-neutral-200
        flex flex-col h-screen sticky top-0 shadow-xl z-[60]
        transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]
        relative
      `}
    >
      {/* ===================== LOGO ===================== */}
      <div
        className={`h-24 flex items-center ${
          isCollapsed ? "justify-center" : "px-6"
        } relative group transition-all duration-300`}
      >
        <div
          className={`flex items-center overflow-hidden w-full transition-all duration-300 ${
            isCollapsed ? "justify-center gap-0" : "justify-start gap-3"
          }`}
        >
          {/* Logomarca */}
          <div className="h-10 w-10 min-w-[40px] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" fill="none" className="w-10 h-10 text-[#0055FF]">
              <path
                d="M12 2C7.58 2 4 5.58 4 10c0 4.42 8 12 8 12s8-7.58 8-12c0-4.42-3.58-8-8-8z"
                fill="currentColor"
              />
              <circle cx="12" cy="10" r="3" fill="#e5e7eb" />
              <path
                d="M3 12s3.5 5 9 5 9-5 9-5"
                stroke="#000"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Texto da Logo */}
          {!isCollapsed && (
            <h1 className="text-2xl font-bold text-neutral-800 tracking-tight leading-none whitespace-nowrap">
              Tech<span className="text-[#0055FF]">Driver</span>
            </h1>
          )}
        </div>

        {/* Toggle Button */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="
            absolute -right-5 top-1/2 -translate-y-1/2 
            h-10 w-10 
            flex items-center justify-center 
            text-[#0055FF]
            hover:text-[#1A6BFF] hover:scale-110 hover:rotate-180
            transition-all duration-500 ease-in-out
            z-50 cursor-pointer outline-none pointer-events-auto
          "
        >
          <Menu size={28} strokeWidth={3} />
        </button>
      </div>

      {/* ===================== MENU ===================== */}
      <div className="flex-1 py-8 px-3 space-y-3 overflow-y-auto overflow-x-hidden custom-scrollbar">
        {/* Dashboard Corporativo */}
        <button
          onClick={() => navigate("/dashboard-corporativo")}
          className={buttonClass}
        >
          <Building2 className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Dashboard Corporativo
            </span>
          )}
        </button>

        {/* Expansão & Vendas */}
        <button
          onClick={() => navigate("/expansao-vendas")}
          className={buttonClass}
        >
          <TrendingUp className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Expansão & Vendas
            </span>
          )}
        </button>

        {/* Operações & Unidades */}
        <button
          onClick={() => navigate("/operacoes-unidades")}
          className={buttonClass}
        >
          <Layers className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Operações & Unidades
            </span>
          )}
        </button>

        {/* Financeiro & Fiscal */}
        <button
          onClick={() => navigate("/financeiro-fiscal")}
          className={buttonClass}
        >
          <Wallet className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Financeiro & Fiscal
            </span>
          )}
        </button>

        {/* Recursos Humanos */}
        <button
          onClick={() => navigate("/recursos-humanos")}
          className={buttonClass}
        >
          <Users className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Recursos Humanos
            </span>
          )}
        </button>

        {/* Jurídico & Contratos */}
        <button
          onClick={() => navigate("/juridico-contratos")}
          className={buttonClass}
        >
          <Scale className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Jurídico & Contratos
            </span>
          )}
        </button>

        {/* Central Operacional Live */}
        <button
          onClick={() => navigate("/central-operacional-live")}
          className={buttonClass}
        >
          <Activity className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Central Operacional Live
            </span>
          )}
        </button>

        {/* Motoristas */}
        <button
          onClick={() => navigate("/motoristas")}
          className={buttonClass}
        >
          <Car className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Motoristas
            </span>
          )}
        </button>

        {/* Passageiros */}
        <button
          onClick={() => navigate("/passageiros")}
          className={buttonClass}
        >
          <UserCircle className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Passageiros
            </span>
          )}
        </button>

        {/* Veículos */}
        <button
          onClick={() => navigate("/veiculos")}
          className={buttonClass}
        >
          <CarFront className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Veículos
            </span>
          )}
        </button>

        {/* Categorias */}
        <button
          onClick={() => navigate("/categorias")}
          className={buttonClass}
        >
          <Layers className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Categorias
            </span>
          )}
        </button>

        {/* Tarifas & Preços */}
        <button
          onClick={() => navigate("/tarifas-precos")}
          className={buttonClass}
        >
          <Wallet className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Tarifas & Preços
            </span>
          )}
        </button>

        {/* Dinâmica */}
        <button
          onClick={() => navigate("/dinamica")}
          className={buttonClass}
        >
          <Flame className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Dinâmica
            </span>
          )}
        </button>

        {/* Corridas em Tempo Real */}
        <button
          onClick={() => navigate("/corridas-tempo-real")}
          className={buttonClass}
        >
          <Clock4 className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Corridas em Tempo Real
            </span>
          )}
        </button>

        {/* Sistema & Configurações – MESMO PADRÃO QUE OS OUTROS */}
        <button
          onClick={() => navigate("/sistema-configuracoes")}
          className={buttonClass}
        >
          <ServerCog className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Sistema & Configurações
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
