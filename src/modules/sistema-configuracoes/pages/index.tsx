import React from "react";
import { useNavigate, useLocation } from "react-router-dom";

const SistemaConfiguracoes: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const buttons = [
    { label: "Gestão de Acesso", path: "/sistema-configuracoes/gestao-acesso" },
    { label: "Configurações Globais", path: "/sistema-configuracoes/configuracoes-globais" },
    { label: "Personalização White Label", path: "/sistema-configuracoes/personalizacao-white-label" },
    { label: "Apps & Website", path: "/sistema-configuracoes/apps-website" },
    { label: "Backup e Recuperação", path: "/sistema-configuracoes/backup-recuperacao" },
  ];

  return (
    <div className="w-full min-h-screen px-8 py-10 bg-[#0D0D0D] text-white">

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Sistema & Configurações</h1>

      {/* BOTÕES DO TOPO */}
      <div className="flex items-center gap-3 mb-10 flex-wrap">

        {buttons.map((btn, i) => {
          const isActive = location.pathname.startsWith(btn.path);

          const baseClasses =
            "px-5 py-2 rounded-xl text-sm font-semibold transition-all duration-200 border";

          const activeClasses =
            "bg-[#0055FF] text-white border-[#1A6BFF] shadow-lg";

          const inactiveClasses =
            "bg-[#1A1A1A] text-neutral-300 border-neutral-700 hover:bg-[#1A6BFF] hover:text-white hover:border-[#3C82FF]";

          return (
            <button
              key={i}
              onClick={() => navigate(btn.path)}
              className={`${baseClasses} ${isActive ? activeClasses : inactiveClasses}`}
            >
              {btn.label}
            </button>
          );
        })}

      </div>

      {/* ÁREA DE CONTEÚDO */}
      <div className="w-full bg-[#1A1A1A] border border-neutral-800 rounded-2xl p-6 shadow-lg">
        <p className="text-neutral-300">
          Selecione uma das opções acima para configurar o sistema.
        </p>
      </div>

    </div>
  );
};

export default SistemaConfiguracoes;
