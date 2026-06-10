import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const CorridasAoVivo: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const basePath = "/central-operacional-live/corridas-ao-vivo";

  const buttons = [
    { label: "Em andamento", path: `${basePath}/em-andamento` },
    { label: "Em busca", path: `${basePath}/em-busca` },
    { label: "Encerradas", path: `${basePath}/encerradas` },
    { label: "Canceladas", path: `${basePath}/canceladas` },
  ];

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  return (
    <div className="p-8 text-white">

      {/* 🔙 VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Corridas ao Vivo</h1>

      {/* 🔵 BOTÕES DO TOPO */}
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
          Acompanhe o status das corridas em tempo real, separadas por estágio operacional.
        </p>
      </div>

    </div>
  );
};

export default CorridasAoVivo;
