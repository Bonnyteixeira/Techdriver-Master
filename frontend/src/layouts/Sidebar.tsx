// src/components/Sidebar.tsx
import React, { useState, useEffect } from "react";
import {
  Menu,
  Building2,
  TrendingUp,
  Layers,
  Briefcase,
  Wallet,
  Users,
  Scale,
  ServerCog,
  Activity,
  Car,
  UserCircle,
  CarFront,
  Clock4,
  ShieldCheck,
  Headset,
  BarChart3,
  Calculator,
  MapPin,
  Megaphone,
  Store,
  Radar,
  MessageSquare,
  LifeBuoy,
  Brain,
  BellRing,
  Hexagon,
  CreditCard,
  Gift,
  LineChart,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getTotalUnread } from "../services/messaging.service";

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const count = await getTotalUnread();
        if (!cancelled) setUnreadMessages(count);
      } catch { /* silent if not authenticated yet */ }
    };
    void load();
    const interval = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  // Classe padrão dos botões
  const buttonClass =
    `group flex items-center w-full py-1.5 rounded-xl ` +
    `${isCollapsed ? "justify-center px-0" : "gap-2 px-3"} ` +
    "bg-[#0055FF] text-white font-semibold text-xs border border-[#0047DD] shadow-md " +
    "hover:bg-[#1A6BFF] hover:border-[#3C82FF] " +
    "hover:shadow-[0_0_14px_#3C82FFAA] transition-all duration-200 " +
    "whitespace-nowrap";

  return (
    <aside
      className={`
        ${isCollapsed ? "w-16" : "w-56"}
        bg-neutral-200 dark:bg-neutral-950
        flex flex-col h-screen sticky top-0 shadow-xl z-[60]
        transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]
        relative print:hidden
      `}
    >
      {/* LOGO */}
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

          {!isCollapsed && (
            <h1 className="text-2xl font-bold text-neutral-800 dark:text-white tracking-tight leading-none whitespace-nowrap">
              Tech<span className="text-[#0055FF]">Driver</span>
            </h1>
          )}
        </div>

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="
            absolute -right-5 top-1/2 -translate-y-1/2 
            h-10 w-10 flex items-center justify-center 
            text-[#0055FF]
            hover:text-[#1A6BFF] hover:scale-110 hover:rotate-180
            transition-all duration-500 ease-in-out
            z-50 cursor-pointer outline-none pointer-events-auto
          "
        >
          <Menu size={28} strokeWidth={3} />
        </button>
      </div>

      {/* MENU */}
      <div className={`flex-1 py-8 ${isCollapsed ? "px-2" : "px-3"} space-y-3 overflow-y-auto overflow-x-hidden custom-scrollbar`}>

        {/* Prioridade de uso */}
        <button onClick={() => navigate("/dashboard-corporativo")} className={buttonClass}>
          <Building2 className="w-5 h-5 text-white" />
          {!isCollapsed && "Dashboard Corporativo"}
        </button>

        <button onClick={() => navigate("/franquias")} className={buttonClass}>
          <TrendingUp className="w-5 h-5 text-white" />
          {!isCollapsed && "Franquias"}
        </button>

        <button onClick={() => navigate("/categorias")} className={buttonClass}>
          <Layers className="w-5 h-5 text-white" />
          {!isCollapsed && "Categorias"}
        </button>

        <button onClick={() => navigate("/motoristas")} className={buttonClass}>
          <Car className="w-5 h-5 text-white" />
          {!isCollapsed && "Motoristas"}
        </button>

        <button onClick={() => navigate("/passageiros")} className={buttonClass}>
          <UserCircle className="w-5 h-5 text-white" />
          {!isCollapsed && "Passageiros"}
        </button>

        <button onClick={() => navigate("/veiculos")} className={buttonClass}>
          <CarFront className="w-5 h-5 text-white" />
          {!isCollapsed && "Veículos"}
        </button>

        <button onClick={() => navigate("/corridas-tempo-real")} className={buttonClass}>
          <Clock4 className="w-5 h-5 text-white" />
          {!isCollapsed && "Corridas"}
        </button>

        {/* Gestão financeira */}
        <button onClick={() => navigate("/financeiro")} className={buttonClass}>
          <Wallet className="w-5 h-5 text-white" />
          {!isCollapsed && "Financeiro"}
        </button>

        <button onClick={() => navigate("/pagamentos")} className={buttonClass}>
          <CreditCard className="w-5 h-5 text-white" />
          {!isCollapsed && "Pagamentos"}
        </button>

        <button onClick={() => navigate("/controladoria")} className={buttonClass}>
          <BarChart3 className="w-5 h-5 text-white" />
          {!isCollapsed && "Controladoria"}
        </button>

        <button onClick={() => navigate("/contabilidade")} className={buttonClass}>
          <Calculator className="w-5 h-5 text-white" />
          {!isCollapsed && "Contabilidade"}
        </button>

        {/* Gestão empresarial */}
        <button onClick={() => navigate("/multi-empresa")} className={buttonClass}>
          <Briefcase className="w-5 h-5 text-white" />
          {!isCollapsed && "Corporativo"}
        </button>

        <button onClick={() => navigate("/marketplace")} className={buttonClass}>
          <Store className="w-5 h-5 text-white" />
          {!isCollapsed && "Marketplace"}
        </button>

        <button onClick={() => navigate("/analytics")} className={buttonClass}>
          <LineChart className="w-5 h-5 text-white" />
          {!isCollapsed && "Analytics"}
        </button>

        <button onClick={() => navigate("/seguranca-risco")} className={buttonClass}>
          <ShieldCheck className="w-5 h-5 text-white" />
          {!isCollapsed && "Segurança"}
        </button>

        <button onClick={() => navigate("/recursos-humanos")} className={buttonClass}>
          <Users className="w-5 h-5 text-white" />
          {!isCollapsed && "Recursos Humanos"}
        </button>

        <button onClick={() => navigate("/ia-insights")} className={buttonClass}>
          <Brain className="w-5 h-5 text-white" />
          {!isCollapsed && "IA & Insights"}
        </button>

        {/* Configurações operacionais avançadas */}
        <button onClick={() => navigate("/mapa-calor")} className={buttonClass}>
          <MapPin className="w-5 h-5 text-white" />
          {!isCollapsed && "Mapa de Calor"}
        </button>

        <button onClick={() => navigate("/tarifas-dinamicas")} className={buttonClass}>
          <Wallet className="w-5 h-5 text-white" />
          {!isCollapsed && "Tarifas Dinâmicas"}
        </button>

        <button onClick={() => navigate("/cercas-geograficas")} className={buttonClass}>
          <Hexagon className="w-5 h-5 text-white" />
          {!isCollapsed && "Cercas Geográficas"}
        </button>

        {/* Centrais */}
        <button onClick={() => navigate("/central-despacho")} className={buttonClass}>
          <Radar className="w-5 h-5 text-white" />
          {!isCollapsed && "Central de Despacho"}
        </button>

        <button onClick={() => navigate("/central-atendimento")} className={buttonClass}>
          <Headset className="w-5 h-5 text-white" />
          {!isCollapsed && "Central de Atendimento"}
        </button>

        <button onClick={() => navigate("/central-comunicacao")} className={`${buttonClass} relative`}>
          <MessageSquare className="w-5 h-5 text-white" />
          {!isCollapsed && "Central de Comunicação"}
          {unreadMessages > 0 && (
            <span className="absolute top-1 right-2 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
              {unreadMessages > 99 ? '99+' : unreadMessages}
            </span>
          )}
        </button>

        <button onClick={() => navigate("/central-notificacoes")} className={buttonClass}>
          <BellRing className="w-5 h-5 text-white" />
          {!isCollapsed && "Central de Notificações"}
        </button>

        <button onClick={() => navigate("/central-suporte")} className={buttonClass}>
          <LifeBuoy className="w-5 h-5 text-white" />
          {!isCollapsed && "Central de Suporte"}
        </button>

        <button onClick={() => navigate("/central-operacional-live")} className={buttonClass}>
          <Activity className="w-5 h-5 text-white" />
          {!isCollapsed && "Central Operacional Live"}
        </button>

        {/* Nomes extensos */}
        <button onClick={() => navigate("/servicos-personalizados")} className={buttonClass}>
          <Gift className="w-5 h-5 text-white" />
          {!isCollapsed && "Serviços Personalizados"}
        </button>

        <button onClick={() => navigate("/cupons")} className={buttonClass}>
          <Megaphone className="w-5 h-5 text-white" />
          {!isCollapsed && "Marketing & Promoções"}
        </button>

        <button onClick={() => navigate("/juridico-contratos")} className={buttonClass}>
          <Scale className="w-5 h-5 text-white" />
          {!isCollapsed && "Jurídico & Contratos"}
        </button>

        <button onClick={() => navigate("/usuarios-administrativos")} className={buttonClass}>
          <Users className="w-5 h-5 text-white" />
          {!isCollapsed && "Usuários Administrativos"}
        </button>

        {/* Plataforma & Integrações — deve permanecer sempre como último item */}
        <button onClick={() => navigate("/plataforma-integracoes")} className={buttonClass}>
          <ServerCog className="w-5 h-5 text-white" />
          {!isCollapsed && "Plataforma & Integrações"}
        </button>

      </div>
    </aside>
  );
};

export default Sidebar;
