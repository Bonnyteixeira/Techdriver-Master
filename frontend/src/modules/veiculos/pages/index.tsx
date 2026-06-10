import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Veiculos: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const buttons = [
    { label: "Cadastro Geral", path: "cadastro-geral" },
    { label: "Categorias Associadas", path: "categorias-associadas" },
    { label: "Documentação", path: "documentacao" },
    { label: "Fotos", path: "fotos" },
    { label: "Situação", path: "situacao" },
    { label: "Vistorias", path: "vistorias" },
    { label: "Histórico de Uso", path: "historico-uso" },
    { label: "Seguros & Proteção", path: "seguros-protecao" },
    { label: "Incidentes", path: "incidentes" },
  ];

  const baseRoute = "/veiculos";

  return (
    <div className="space-y-8">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold 
                   bg-neutral-800 text-neutral-300 border border-neutral-700
                   hover:bg-neutral-700 hover:text-white transition-all duration-200"
      >
        <ArrowLeft size={18} /> Voltar
      </button>

      {/* 🔵 TÍTULO */}
      <h1 className="text-3xl font-bold text-white">Veículos</h1>

      {/* 🔵 BOTÕES DAS SUBPÁGINAS */}
      <div className="flex flex-wrap gap-3">
        {buttons.map((btn) => {
          const fullPath = `${baseRoute}/${btn.path}`;
          const active = pathname === fullPath;

          return (
            <button
              key={btn.path}
              onClick={() => navigate(fullPath)}
              className={`
                px-4 py-2 rounded-lg text-sm font-semibold border transition-all duration-200
                ${active 
                  ? "bg-blue-600 border-blue-500 text-white"
                  : "bg-neutral-900 border-neutral-700 text-neutral-300 hover:bg-blue-600 hover:border-blue-500 hover:text-white"
                }
              `}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Texto inicial */}
      <p className="text-neutral-400 text-base leading-relaxed">
        Selecione uma categoria acima para gerenciar informações específicas
        dos veículos cadastrados na plataforma.
      </p>
    </div>
  );
};

export default Veiculos;
