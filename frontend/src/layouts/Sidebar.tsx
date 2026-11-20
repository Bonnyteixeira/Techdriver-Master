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
  Landmark,
  Globe2,
  Palette,
  AppWindow,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getTotalUnread } from "../services/messaging.service";
import { useVisibilidadeModulos, usePlataformaAcesso } from "../hooks/useVisibilidadeModulos";
import { useMarcaPainel } from "../contexts/MarcaPainelContext";
import { useOperacoesAguardando } from "../hooks/useOperacoesAguardando";
import { LIMITE_CADASTROS_NAO_VISTOS, useCadastrosNaoVistos } from "../hooks/useCadastrosNaoVistos";

/** Contador dos alertas da Sidebar (Franquias, Motoristas, Passageiros). */
const SeloAlerta: React.FC<{ valor: number; recolhido: boolean; cor?: string; limite?: number }> = ({
  valor, recolhido, cor = "bg-amber-500", limite = 99,
}) =>
  valor > 0 ? (
    <span className={`absolute ${recolhido ? "top-0.5 right-0.5" : "top-1/2 -translate-y-1/2 right-2"} z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${cor}`}>
      {valor >= limite ? `${limite}+` : valor}
    </span>
  ) : null;

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const navigate = useNavigate();
  const podeVer = useVisibilidadeModulos();
  const plataforma = usePlataformaAcesso();
  const { marca: marcaPainel } = useMarcaPainel();
  const operacoes = useOperacoesAguardando(podeVer({ masterOnly: true }));
  const cadastrosNovos = useCadastrosNaoVistos({
    MOTORISTA: podeVer({ moduleId: "motoristas" }),
    PASSAGEIRO: podeVer({ moduleId: "passageiros" }),
  });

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
    `${isCollapsed ? "justify-center px-0" : "gap-2.5 px-3.5"} ` +
    "bg-[#0055FF] text-white font-bold text-xs border border-[#0047DD] shadow-md " +
    "subpixel-antialiased " +
    "hover:bg-[#1A6BFF] hover:border-[#3C82FF] " +
    "hover:shadow-[0_0_14px_#3C82FFAA] transition-all duration-200 " +
    "whitespace-nowrap";

  // Ícones dos botões principais — tamanho e traço calibrados para acompanhar
  // o peso do rótulo (font-bold): traço mais firme, sem encolher no flex.
  const iconClass =
    `${isCollapsed ? "w-[22px] h-[22px]" : "w-[19px] h-[19px]"} shrink-0 stroke-[2.4] text-white`;

  return (
    <aside
      className={`
        ${isCollapsed ? "w-16" : "w-60"}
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
          {marcaPainel ? (
            // White Label com "marca no painel": logo e nome do cliente no lugar da TechDriver.
            <>
              <div className="h-10 w-10 min-w-[40px] flex items-center justify-center shrink-0 overflow-hidden rounded-xl">
                {marcaPainel.logoUrl ? (
                  <img src={marcaPainel.logoUrl} alt="" className="h-10 w-10 object-contain" />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold text-white" style={{ background: marcaPainel.primaryColor }}>
                    {(marcaPainel.appName || marcaPainel.tenantName).charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              {!isCollapsed && (
                <h1 className="truncate text-xl font-bold text-neutral-800 dark:text-white tracking-tight leading-none" title={marcaPainel.appName ?? undefined}>
                  {marcaPainel.appName || marcaPainel.tenantName}
                </h1>
              )}
            </>
          ) : (
          <>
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
          </>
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

        {/* Dashboard — home padrão (Matriz vê a rede toda, franquia o próprio
           tenant). Liberável no wizard: desligado, a rota /dashboard-corporativo
           manda a franquia para o primeiro módulo liberado (useRotaInicialPainel). */}
        {podeVer({ moduleId: "dashboard-corporativo" }) && (
          <button onClick={() => navigate("/dashboard-corporativo")} className={buttonClass}>
            <Building2 className={iconClass} />
            {!isCollapsed && "Dashboard Corporativo"}
          </button>
        )}

        {podeVer({ masterOnly: true }) && (
          <button
            onClick={() => navigate("/franquias")}
            className={`${buttonClass} relative ${operacoes.novas > 0 ? "td-alerta-operacao" : ""}`}
            title={operacoes.total > 0 ? `${operacoes.pendentes} pendente(s) · ${operacoes.emAnalise} em análise aguardando a Matriz` : undefined}
          >
            <TrendingUp className={iconClass} />
            {!isCollapsed && "Franquias"}
            <SeloAlerta valor={operacoes.total} recolhido={isCollapsed} cor={operacoes.emAnalise > 0 ? "bg-red-500" : "bg-amber-500"} />
          </button>
        )}

        {/* Marca própria da franquia (White Label self-service) — a franquia
           edita nome do app/logo/cores; a Matriz também enxerga (masterOnly não
           se aplica, é um recurso liberável via wizard). */}
        {podeVer({ moduleId: "minha-marca", somenteWhiteLabel: true }) && (
          <button onClick={() => navigate("/minha-marca")} className={buttonClass}>
            <Palette className={iconClass} />
            {!isCollapsed && "Minha Marca"}
          </button>
        )}

        {podeVer({ moduleId: "categorias" }) && (
          <button onClick={() => navigate("/categorias")} className={buttonClass}>
            <Layers className={iconClass} />
            {!isCollapsed && "Categorias"}
          </button>
        )}

        {podeVer({ moduleId: "motoristas" }) && (
          <button
            onClick={() => navigate("/motoristas")}
            className={`${buttonClass} relative ${cadastrosNovos.MOTORISTA.novos > 0 ? "td-alerta-operacao" : ""}`}
            title={
              cadastrosNovos.MOTORISTA.pendentes > 0 || cadastrosNovos.MOTORISTA.novos > 0
                ? [
                    cadastrosNovos.MOTORISTA.pendentes > 0 ? `${cadastrosNovos.MOTORISTA.pendentes} aguardando conferência de documentos` : null,
                    cadastrosNovos.MOTORISTA.novos > 0 ? `${cadastrosNovos.MOTORISTA.novos} novo(s) cadastro(s)` : null,
                  ].filter(Boolean).join(" · ")
                : undefined
            }
          >
            <Car className={iconClass} />
            {!isCollapsed && "Motoristas"}
            {/* Contador = pendentes de liberação (mesmo número do card "Motoristas
               Pendentes" do Dashboard); sem pendente, mostra só os novos não vistos. */}
            <SeloAlerta
              valor={cadastrosNovos.MOTORISTA.pendentes || cadastrosNovos.MOTORISTA.novos}
              recolhido={isCollapsed}
              limite={cadastrosNovos.MOTORISTA.pendentes ? 99 : LIMITE_CADASTROS_NAO_VISTOS}
            />
          </button>
        )}

        {podeVer({ moduleId: "passageiros" }) && (
          <button
            onClick={() => navigate("/passageiros")}
            className={`${buttonClass} relative ${cadastrosNovos.PASSAGEIRO.novos > 0 ? "td-alerta-operacao" : ""}`}
            title={cadastrosNovos.PASSAGEIRO.novos > 0 ? `${cadastrosNovos.PASSAGEIRO.novos} novo(s) cadastro(s) de passageiro` : undefined}
          >
            <UserCircle className={iconClass} />
            {!isCollapsed && "Passageiros"}
            <SeloAlerta valor={cadastrosNovos.PASSAGEIRO.novos} recolhido={isCollapsed} limite={LIMITE_CADASTROS_NAO_VISTOS} />
          </button>
        )}

        {podeVer({ moduleId: "veiculos" }) && (
          <button onClick={() => navigate("/veiculos")} className={buttonClass}>
            <CarFront className={iconClass} />
            {!isCollapsed && "Veículos"}
          </button>
        )}

        {podeVer({ moduleId: "corridas" }) && (
          <button onClick={() => navigate("/corridas-tempo-real")} className={buttonClass}>
            <Clock4 className={iconClass} />
            {!isCollapsed && "Corridas"}
          </button>
        )}

        {podeVer({ moduleId: "central-inteligencia-urbana" }) && (
          <button onClick={() => navigate("/central-inteligencia-urbana")} className={buttonClass}>
            <Globe2 className={iconClass} />
            {!isCollapsed && "Central Urbana"}
          </button>
        )}

        {/* Gestão financeira */}
        {podeVer({ moduleId: "financeiro" }) && (
          <button onClick={() => navigate("/financeiro")} className={buttonClass}>
            <Wallet className={iconClass} />
            {!isCollapsed && "Financeiro"}
          </button>
        )}

        {/* Gestão Operacional — como o dinheiro recebido é distribuído (carteiras,
           repasses, saques, assinaturas, diárias). Liberável no wizard; franquias
           que já existiam mantêm o acesso (migration de preservação). */}
        {podeVer({ moduleId: "gestao-operacional" }) && (
          <button onClick={() => navigate("/gestao-operacional")} className={buttonClass}>
            <Landmark className={iconClass} />
            {!isCollapsed && "Gestão Operacional"}
          </button>
        )}

        {podeVer({ moduleId: "pagamentos" }) && (
          <button onClick={() => navigate("/pagamentos")} className={buttonClass}>
            <CreditCard className={iconClass} />
            {!isCollapsed && "Pagamentos"}
          </button>
        )}

        {podeVer({ moduleId: "controladoria" }) && (
          <button onClick={() => navigate("/controladoria")} className={buttonClass}>
            <BarChart3 className={iconClass} />
            {!isCollapsed && "Controladoria"}
          </button>
        )}

        {podeVer({ moduleId: "contabilidade" }) && (
          <button onClick={() => navigate("/contabilidade")} className={buttonClass}>
            <Calculator className={iconClass} />
            {!isCollapsed && "Portal Contábil"}
          </button>
        )}

        {/* Gestão empresarial */}
        {podeVer({ moduleId: "corporativo" }) && (
          <button onClick={() => navigate("/multi-empresa")} className={buttonClass}>
            <Briefcase className={iconClass} />
            {!isCollapsed && "Corporativo"}
          </button>
        )}

        {podeVer({ moduleId: "marketplace" }) && (
          <button onClick={() => navigate("/marketplace")} className={buttonClass}>
            <Store className={iconClass} />
            {!isCollapsed && "Marketplace"}
          </button>
        )}

        {podeVer({ moduleId: "analytics" }) && (
          <button onClick={() => navigate("/analytics")} className={buttonClass}>
            <LineChart className={iconClass} />
            {!isCollapsed && "Analytics"}
          </button>
        )}

        {podeVer({ moduleId: "seguranca" }) && (
          <button onClick={() => navigate("/seguranca-risco")} className={buttonClass}>
            <ShieldCheck className={iconClass} />
            {!isCollapsed && "Segurança"}
          </button>
        )}

        {podeVer({ moduleId: "recursos-humanos" }) && (
          <button onClick={() => navigate("/recursos-humanos")} className={buttonClass}>
            <Users className={iconClass} />
            {!isCollapsed && "Recursos Humanos"}
          </button>
        )}

        {podeVer({ moduleId: "ia-insights" }) && (
          <button onClick={() => navigate("/ia-insights")} className={buttonClass}>
            <Brain className={iconClass} />
            {!isCollapsed && "IA & Insights"}
          </button>
        )}

        {/* Configurações operacionais avançadas */}
        {podeVer({ moduleId: "mapa-calor" }) && (
          <button onClick={() => navigate("/mapa-calor")} className={buttonClass}>
            <MapPin className={iconClass} />
            {!isCollapsed && "Mapa de Calor"}
          </button>
        )}

        {podeVer({ moduleId: "tarifas-dinamicas" }) && (
          <button onClick={() => navigate("/tarifas-dinamicas")} className={buttonClass}>
            <Wallet className={iconClass} />
            {!isCollapsed && "Tarifas Dinâmicas"}
          </button>
        )}

        {podeVer({ moduleId: "cercas-geograficas" }) && (
          <button onClick={() => navigate("/cercas-geograficas")} className={buttonClass}>
            <Hexagon className={iconClass} />
            {!isCollapsed && "Cercas Geográficas"}
          </button>
        )}

        {/* Centrais */}
        {podeVer({ moduleId: "central-despacho" }) && (
          <button onClick={() => navigate("/central-despacho")} className={buttonClass}>
            <Radar className={iconClass} />
            {!isCollapsed && "Central de Despacho"}
          </button>
        )}

        {podeVer({ moduleId: "central-atendimento" }) && (
          <button onClick={() => navigate("/central-atendimento")} className={buttonClass}>
            <Headset className={iconClass} />
            {!isCollapsed && "Central de Atendimento"}
          </button>
        )}

        {podeVer({ moduleId: "central-comunicacao" }) && (
          <button onClick={() => navigate("/central-comunicacao")} className={`${buttonClass} relative`}>
            <MessageSquare className={iconClass} />
            {!isCollapsed && "Central de Comunicação"}
            {unreadMessages > 0 && (
              <span className="absolute top-1 right-2 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </button>
        )}

        {podeVer({ moduleId: "central-notificacoes" }) && (
          <button onClick={() => navigate("/central-notificacoes")} className={buttonClass}>
            <BellRing className={iconClass} />
            {!isCollapsed && "Central de Notificações"}
          </button>
        )}

        {podeVer({ moduleId: "central-suporte" }) && (
          <button onClick={() => navigate("/central-suporte")} className={buttonClass}>
            <LifeBuoy className={iconClass} />
            {!isCollapsed && "Central de Suporte"}
          </button>
        )}

        {podeVer({ moduleId: "central-operacional-live" }) && (
          <button onClick={() => navigate("/central-operacional-live")} className={buttonClass}>
            <Activity className={iconClass} />
            {!isCollapsed && "Central Operacional Live"}
          </button>
        )}

        {/* Nomes extensos */}
        {podeVer({ moduleId: "servicos-personalizados" }) && (
          <button onClick={() => navigate("/servicos-personalizados")} className={buttonClass}>
            <Gift className={iconClass} />
            {!isCollapsed && "Serviços Personalizados"}
          </button>
        )}

        {podeVer({ moduleId: "marketing-promocoes" }) && (
          <button onClick={() => navigate("/cupons")} className={buttonClass}>
            <Megaphone className={iconClass} />
            {!isCollapsed && "Marketing & Promoções"}
          </button>
        )}

        {podeVer({ moduleId: "juridico-contratos" }) && (
          <button onClick={() => navigate("/juridico-contratos")} className={buttonClass}>
            <Scale className={iconClass} />
            {!isCollapsed && "Jurídico & Contratos"}
          </button>
        )}

        {/* Usuários Administrativos: restrito a MASTER_ADMIN/SUPER_ADMIN/SUPPORT_ADMIN
           no próprio módulo (usuarios-administrativos/pages/index.tsx) — Matriz, não franquia. */}
        {podeVer({ masterOnly: true }) && (
          <button onClick={() => navigate("/usuarios-administrativos")} className={buttonClass}>
            <Users className={iconClass} />
            {!isCollapsed && "Usuários Administrativos"}
          </button>
        )}

        {/* Site Institucional — conteúdo do site público; exclusivo da Matriz. */}
        {podeVer({ masterOnly: true }) && (
          <button onClick={() => navigate("/site-institucional")} className={buttonClass}>
            <AppWindow className={iconClass} />
            {!isCollapsed && "Site Institucional"}
          </button>
        )}

        {/* Plataforma & Integrações — deve permanecer sempre como último item.
           Matriz vê o módulo inteiro; franquia só se liberado no wizard, e só as
           abas que gravam no escopo dela (usePlataformaAcesso). */}
        {(plataforma.todas || plataforma.abasLiberadas.length > 0) && (
          <button onClick={() => navigate(plataforma.rotaInicial)} className={buttonClass}>
            <ServerCog className={iconClass} />
            {!isCollapsed && "Plataforma & Integrações"}
          </button>
        )}

      </div>
    </aside>
  );
};

export default Sidebar;
