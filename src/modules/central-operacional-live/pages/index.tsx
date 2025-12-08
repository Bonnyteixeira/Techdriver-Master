import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const CentralOperacionalLive: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const buttons = [
    {
      label: "Mapa de Calor Global",
      path: "/central-operacional-live/mapa-calor-global",
    },
    {
      label: "Corridas ao Vivo",
      path: "/central-operacional-live/corridas-ao-vivo",
    },
    {
      label: "Estatísticas em Tempo Real",
      path: "/central-operacional-live/estatisticas-tempo-real",
    },
    {
      label: "Ações Rápidas",
      path: "/central-operacional-live/acoes-rapidas",
    },
  ];

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  return (
    <div className="p-8 text-white">

      {/* 🔙 VOLTAR (somente dentro do módulo) */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Central Operacional Live</h1>

      {/* 🔵 BOTÕES DO TOPO */}
      <div className="flex flex-wrap gap-3 mb-10">
        {buttons.map((btn) => {
          const active = isActive(btn.path);
          return (
            <button
              key={btn.path}
              onClick={() => navigate(btn.path)}
              className={`
                px-5 py-2 rounded-lg font-semibold text-sm transition-all
                border
                ${
                  active
                    ? "bg-blue-600 border-blue-500 text-white shadow-md"
                    : "bg-neutral-900 border-neutral-700 text-neutral-300 hover:bg-blue-700 hover:text-white hover:border-blue-600"
                }
              `}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* CONTEÚDO PRINCIPAL */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Selecione uma área acima para monitorar a operação em tempo real.
        </p>
      </div>

    </div>
  );
};

export default CentralOperacionalLive;
