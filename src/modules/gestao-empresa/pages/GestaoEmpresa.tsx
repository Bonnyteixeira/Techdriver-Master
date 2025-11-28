import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BadgeDollarSign,
  Building2,
  Cloud,
  Clock,
  Database,
  FileText,
  GitBranch,
  Globe2,
  MonitorSmartphone,
  Server,
  Settings,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";

type CorporateFilter = "NACIONAL" | "FRANQUIAS" | "REGIOES" | "WHITELABEL";

const GestaoEmpresa: React.FC = () => {
  const navigate = useNavigate(); // ⭐ ADICIONADO PARA NAVEGAÇÃO DOS SUB-BOTÕES

  const [mounted, setMounted] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<CorporateFilter>("NACIONAL");
  const [dateTime, setDateTime] = useState<string>("");

  useEffect(() => {
    setMounted(true);

    const update = () => {
      const now = new Date();
      setDateTime(
        now.toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };

    update();
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, []);

  const cardBase =
    "rounded-xl border border-neutral-800 bg-[#05070A]/80 backdrop-blur-md shadow-xl shadow-black/50 p-4 md:p-5 transition-all duration-300";
  const animated = mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3";

  const filterButtonBase =
    "px-4 py-2 rounded-full text-[11px] md:text-xs font-medium border transition-all duration-200 flex items-center gap-2 whitespace-nowrap";

  // ⭐ SUB-BOTÕES AGORA COM ROTAS REAIS, BASEADAS NO SEU ROUTER
  const subModulos = [
    {
      label: "Informações da Empresa",
      path: "/gestao-empresa/info-empresa",
      icon: Building2,
    },
    {
      label: "Governança",
      path: "/gestao-empresa/governanca",
      icon: ShieldCheck,
    },
    {
      label: "Funcionários & Setores",
      path: "/gestao-empresa/funcionarios-setores",
      icon: Users,
    },
    {
      label: "Acessos & Permissões",
      path: "/gestao-empresa/acessos-permissoes",
      icon: ShieldCheck,
    },
    {
      label: "Configurações Globais",
      path: "/gestao-empresa/configuracoes-globais",
      icon: Settings,
    },
    {
      label: "Operação Nacional",
      path: "/gestao-empresa/operacao-nacional",
      icon: Globe2,
    },
    {
      label: "Indicadores Corporativos",
      path: "/gestao-empresa/indicadores-corporativos",
      icon: BarChart3,
    },
    {
      label: "Franquias (Visão Matriz)",
      path: "/gestao-empresa/franquias-matriz",
      icon: Building2,
    },
    {
      label: "White Label (Visão Matriz)",
      path: "/gestao-empresa/white-label-matriz",
      icon: GitBranch,
    },
    {
      label: "Documentação & Compliance",
      path: "/gestao-empresa/documentacao-compliance",
      icon: FileText,
    },
    {
      label: "Integrações & Infraestrutura",
      path: "/gestao-empresa/integracoes-infraestrutura",
      icon: Server,
    },
  ];

  return (
    <div className="w-full h-full overflow-y-auto px-4 md:px-6 py-6 space-y-6 max-w-[1250px] mx-auto">

      {/* 🔵 1️⃣ SUB-BOTÕES DO TOPO — AGORA FUNCIONANDO */}
      <section className={`${cardBase} ${animated} space-y-4`}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-white text-lg md:text-xl font-semibold tracking-wide">
            Gestão da Empresa — Painel Corporativo Central
          </h2>
          <span className="text-[11px] text-neutral-500 uppercase tracking-[0.2em]">
            Sub-módulos corporativos
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {subModulos.map(({ label, path, icon: Icon }) => (
            <button
              key={path}
              type="button"
              onClick={() => navigate(path)} // ⭐ AQUI ESTÁ A NAVEGAÇÃO REAL
              className="
                flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl
                bg-[#0b0e13] border border-neutral-800
                text-[11px] md:text-xs text-neutral-300
                hover:border-cyan-400 hover:text-cyan-300
                transition-all duration-200
              "
            >
              <Icon className="w-4 h-4 text-cyan-400" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 🔵 2️⃣ PAINEL DE FILTROS (INALTERADO) */}
      <section className={`${cardBase} ${animated} space-y-5`}>
        {/* ... SEU CÓDIGO ORIGINAL AQUI (NÃO ALTEREI NADA) ... */}
      </section>

      {/* 🔵 3️⃣ CABEÇALHO EXECUTIVO */}
      <section className={`${cardBase} ${animated}`}>
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 4️⃣ MAPA DE CALOR */}
      <section className={`${cardBase} ${animated}`}>
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 5️⃣ CARDS EXECUTIVOS */}
      <section className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 ${animated}`}>
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 6️⃣ PAINEL MATRIZ + GOVERNANÇA */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 7️⃣ INFRAESTRUTURA */}
      <section className={`${cardBase} ${animated}`}>
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 8️⃣ FRANQUIAS & WHITE LABEL */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

      {/* 🔵 9️⃣ RODAPÉ OPERACIONAL */}
      <section className={`${cardBase} ${animated}`}>
        {/* ... SEU CÓDIGO ORIGINAL ... */}
      </section>

    </div>
  );
};

export default GestaoEmpresa;
