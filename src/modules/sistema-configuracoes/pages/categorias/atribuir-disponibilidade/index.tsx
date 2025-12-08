import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const AtribuirDisponibilidade: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const buttons = [
    { label: "Criar categoria", path: "/sistema-configuracoes/categorias/criar-categoria" },
    { label: "Editar categoria", path: "/sistema-configuracoes/categorias/editar-categoria" },
    { label: "Excluir categoria", path: "/sistema-configuracoes/categorias/excluir-categoria" },
    { label: "Atribuir tarifas", path: "/sistema-configuracoes/categorias/atribuir-tarifas" },
    { label: "Atribuir disponibilidade", path: "/sistema-configuracoes/categorias/atribuir-disponibilidade" },
  ];

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition"
      >
        <ArrowLeft size={22} /> Voltar
      </button>

      <h1 className="text-3xl font-bold mb-8">Atribuir Disponibilidade</h1>

      {/* Botões */}
      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn, i) => (
          <button
            key={i}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition-all
              ${
                isActive(btn.path)
                  ? "bg-blue-600 text-white shadow-md border border-blue-500"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-blue-700 hover:text-white"
              }
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Configure disponibilidade de categorias por cidade ou unidade.
        </p>
      </div>

    </div>
  );
};

export default AtribuirDisponibilidade;
