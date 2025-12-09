import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const PassageirosIndex: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const basePath = "/passageiros";

  const buttons = [
    { label: "Lista de Passageiros", path: `${basePath}/lista-passageiros` },
    { label: "Avaliação & Experiência", path: `${basePath}/avaliacao-experiencia` },
    { label: "Histórico de Corridas", path: `${basePath}/historico-corridas` },
    { label: "Bloqueados", path: `${basePath}/bloqueados` },
    { label: "Suporte SAC", path: `${basePath}/suporte-sac` },
    { label: "Reembolsos & Cancelamentos", path: `${basePath}/reembolsos-cancelamentos` },
  ];

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + "/");

  return (
    <div className="p-8 text-white">

      {/* 🔙 BOTÃO VOLTAR — SOMENTE DENTRO DO MÓDULO */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 mb-6 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300
          border border-neutral-700
          hover:bg-blue-700 hover:text-white hover:border-blue-600
          transition-all duration-200
        "
      >
        <ArrowLeft size={20} />
        <span>Voltar</span>
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Passageiros</h1>

      {/* 🔵 BOTÕES DO TOPO */}
      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn) => {
          const active = isActive(btn.path);

          return (
            <button
              key={btn.path}
              onClick={() => navigate(btn.path)}
              className={`
                px-5 py-2 rounded-lg font-semibold text-sm border transition-all
                ${
                  active
                    ? "bg-blue-600 text-white border-blue-600 shadow-md"
                    : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-blue-700 hover:text-white hover:border-blue-600"
                }
              `}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* AREA DE CONTEÚDO PADRÃO */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Selecione uma subpágina acima para visualizar detalhes dos passageiros.
        </p>
      </div>

    </div>
  );
};

export default PassageirosIndex;
