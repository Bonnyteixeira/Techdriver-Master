import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ConfiguracoesGlobais: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const base = "/sistema-configuracoes/configuracoes-globais";

  const buttons = [
    { label: "Integrações", path: `${base}/integracoes` },
    { label: "Templates", path: `${base}/templates` },
    { label: "Regras de Negócio", path: `${base}/regras-negocio` },
    { label: "Parametrizações", path: `${base}/parametrizacoes` },
  ];

  const isActive = (path: string) => pathname.includes(path);

  return (
    <div className="p-8 text-white">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Configurações Globais</h1>

      {/* 🔵 MENU SUPERIOR */}
      <div className="flex flex-wrap gap-3 mb-10">
        {buttons.map((btn) => {
          const active = isActive(btn.path);

          return (
            <button
              key={btn.path}
              onClick={() => navigate(btn.path)}
              className={`
                px-5 py-2 rounded-lg font-semibold text-sm transition-all border
                ${
                  active
                    ? "bg-blue-600 text-white border-blue-600 shadow-md"
                    : "bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-blue-700 hover:text-white hover:border-blue-600"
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
          Selecione uma subpágina acima para visualizar detalhes.
        </p>
      </div>

    </div>
  );
};

export default ConfiguracoesGlobais;
