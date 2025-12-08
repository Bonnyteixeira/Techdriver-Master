import React, { useState } from 'react';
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
  Car
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const navigate = useNavigate();

  return (
    <aside 
      className={`
        ${isCollapsed ? 'w-20' : 'w-72'} 
        bg-neutral-200
        flex flex-col h-full sticky top-0 shadow-xl z-[60]
        transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]
        relative
      `}
    >
      
      {/* Brand / Logo Area */}
      <div className={`h-24 flex items-center ${isCollapsed ? 'justify-center' : 'px-6'} relative group transition-all duration-300`}>

        {/* Logo Wrapper */}
        <div className={`flex items-center overflow-hidden w-full transition-all duration-300 ${isCollapsed ? 'justify-center gap-0' : 'justify-start gap-3'}`}>

          {/* Logomarca */}
          <div className="h-10 w-10 min-w-[40px] flex items-center justify-center shrink-0 relative">
            <svg viewBox="0 0 24 24" fill="none" className="w-10 h-10 text-[#0055FF]">
              <path 
                d="M12 2C7.58172 2 4 5.58172 4 10C4 14.4183 12 22 12 22C12 22 20 14.4183 20 10C20 5.58172 16.4183 2 12 2Z" 
                fill="currentColor" 
              />
              <circle cx="12" cy="10" r="3" fill="#e5e7eb" />
              <path 
                d="M3 12C3 12 6.5 17 12 17C17.5 17 21 12 21 12" 
                stroke="#000000"
                strokeWidth="2"
                strokeLinecap="round"
                className="opacity-90"
              />
            </svg>
          </div>

          {/* Texto da Logo */}
          <div className={`flex flex-col overflow-hidden transition-all duration-300 ${isCollapsed ? 'opacity-0 w-0' : 'opacity-100 w-auto'}`}>
            <h1 className="text-2xl font-bold text-neutral-800 tracking-tight leading-none whitespace-nowrap">
              Tech<span className="text-[#0055FF]">Driver</span>
            </h1>
          </div>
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

      {/* Navigation Area */}
      <div className="flex-1 py-8 px-3 space-y-3 overflow-y-auto overflow-x-hidden custom-scrollbar">

        {/* 🔵 BOTÃO 1 — Dashboard Corporativo */}
        <button
          onClick={() => navigate('/dashboard-corporativo')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Building2 className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Dashboard Corporativo
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 2 — Expansão & Vendas */}
        <button
          onClick={() => navigate('/expansao-vendas')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <TrendingUp className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Expansão & Vendas
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 3 — Operações & Unidades */}
        <button
          onClick={() => navigate('/operacoes-unidades')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Layers className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Operações & Unidades
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 4 — Financeiro & Fiscal */}
        <button
          onClick={() => navigate('/financeiro-fiscal')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Wallet className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Financeiro & Fiscal
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 5 — Recursos Humanos */}
        <button
          onClick={() => navigate('/recursos-humanos')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Users className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Recursos Humanos
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 6 — Jurídico & Contratos */}
        <button
          onClick={() => navigate('/juridico-contratos')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Scale className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Jurídico & Contratos
            </span>
          )}
        </button>

        {/* ⭐ BOTÃO 7 — Central Operacional Live */}
        <button
          onClick={() => navigate('/central-operacional-live')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Activity className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Central Operacional Live
            </span>
          )}
        </button>

        {/* ⭐ BOTÃO 8 — Motoristas */}
        <button
          onClick={() => navigate('/motoristas')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
        >
          <Car className="w-5 h-5 text-white" />
          {!isCollapsed && (
            <span className="text-sm font-semibold tracking-wide">
              Motoristas
            </span>
          )}
        </button>

        {/* 🔵 BOTÃO 9 — Sistema & Configurações */}
        <button
          onClick={() => navigate('/sistema-configuracoes')}
          className="
            group flex items-center gap-3 w-full px-4 py-2 rounded-xl
            bg-[#0055FF]
            text-white
            font-semibold
            border border-[#0047DD]
            shadow-md
            hover:bg-[#1A6BFF]
            hover:border-[#3C82FF]
            hover:shadow-[0_0_14px_#3C82FFAA]
            transition-all duration-200
          "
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
