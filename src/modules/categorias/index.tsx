import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CategoriasIndex: React.FC = () => {
  const navigate = useNavigate();

  // Controle do botão selecionado
  const [active, setActive] = useState<string>("");

  const tabs = [
    { id: "criar", label: "Criar Categoria", path: "/categorias/criar-categoria" },
    { id: "editar", label: "Editar Categoria", path: "/categorias/editar-categoria" },
    { id: "excluir", label: "Excluir Categoria", path: "/categorias/excluir-categoria" },
    { id: "atributos", label: "Atributos", path: "/categorias/atributos" },
    { id: "ativar", label: "Ativar / Desativar", path: "/categorias/ativar-desativar" },
    { id: "preco", label: "Atribuir Preço", path: "/categorias/atribuir-preco" },
    { id: "cidades", label: "Atribuir Cidades", path: "/categorias/atribuir-cidades" },
  ];

  return (
    <div className="p-6 space-y-6">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          px-4 py-2 bg-[#0055FF] text-white rounded-lg
          hover:bg-[#1A6BFF] transition-all flex items-center gap-2
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* Título */}
      <h1 className="text-3xl font-bold text-neutral-800">Categorias</h1>

      {/* BOTÕES DAS SUBPÁGINAS */}
      <div className="flex flex-wrap gap-3">

        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActive(tab.id);
              navigate(tab.path);
            }}
            className={`
              px-4 py-2 rounded-lg font-semibold text-sm transition-all
              border
              ${
                active === tab.id
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow"
                  : "bg-white text-neutral-800 border-neutral-300 hover:bg-[#E6EEFF] hover:text-[#0055FF] hover:border-[#3C82FF]"
              }
            `}
          >
            {tab.label}
          </button>
        ))}

      </div>

      {/* Conteúdo Placeholder */}
      <div className="mt-6 p-6 border rounded-lg bg-white text-neutral-600">
        Selecione uma opção acima para gerenciar as categorias.
      </div>

    </div>
  );
};

export default CategoriasIndex;
