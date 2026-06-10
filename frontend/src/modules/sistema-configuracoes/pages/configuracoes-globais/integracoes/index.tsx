import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ConfigGlobaisIntegracoes: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isActive = (path: string) => pathname.includes(path);

  const buttons = [
    { label: "Integrações", path: "/sistema-configuracoes/configuracoes-globais/integracoes" },
    { label: "Templates", path: "/sistema-configuracoes/configuracoes-globais/templates" },
    { label: "Regras de Negócio", path: "/sistema-configuracoes/configuracoes-globais/regras-negocio" },
    { label: "Parametrizações", path: "/sistema-configuracoes/configuracoes-globais/parametrizacoes" },
  ];

  return (
    <div className="p-8 text-white">

      {/* 🔙 VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">
        Configurações Globais — Integrações
      </h1>

      {/* BOTÕES TOPO */}
      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn) => (
          <button
            key={btn.path}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition-all
              ${isActive(btn.path)
                ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]"
                : "bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700"}
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* CONTEÚDO */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Aqui você configurará todas as integrações globais da plataforma
          (gateways de pagamento, ERPs, CRMs, APIs externas, etc.).
        </p>
      </div>
    </div>
  );
};

export default ConfigGlobaisIntegracoes;
