import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const AppsWebsite: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Verifica se o botão está ativo
  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  const buttons = [
    { label: "CMS", path: "/sistema-configuracoes/apps-website/cms" },
    { label: "Configs do App", path: "/sistema-configuracoes/apps-website/configs-app" },
    { label: "Push Notifications", path: "/sistema-configuracoes/apps-website/push-notifications" },
    { label: "Versões", path: "/sistema-configuracoes/apps-website/versoes" },
  ];

  return (
    <div className="p-8 text-white">

      {/* 🔙 Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Apps & Website</h1>

      {/* Botões do topo */}
      <div className="flex gap-3 flex-wrap mb-8">
        {buttons.map((btn, index) => (
          <button
            key={index}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition-all
              ${
                isActive(btn.path)
                  ? "bg-[#0055FF] text-white shadow-md border border-blue-500"
                  : "bg-neutral-800 text-neutral-300 hover:bg-blue-600 hover:text-white border border-neutral-700"
              }
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Conteúdo padrão */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">Selecione uma opção acima.</p>
      </div>

    </div>
  );
};

export default AppsWebsite;
