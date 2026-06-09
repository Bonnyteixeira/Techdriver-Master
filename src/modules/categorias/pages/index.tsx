import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Categorias: React.FC = () => {
  const navigate = useNavigate();

  const tabs = [
    { label: "Criar Categoria", path: "criar-categoria" },
    { label: "Editar Categoria", path: "editar-categoria" },
    { label: "Excluir Categoria", path: "excluir-categoria" },
    { label: "Atributos", path: "atributos" },
    { label: "Ativar / Desativar", path: "ativar-desativar" },
    { label: "Atribuir Preço", path: "atribuir-preco" },
    { label: "Atribuir Cidades", path: "atribuir-cidades" },
    { label: "Atribuir Disponibilidade", path: "atribuir-disponibilidade" },
    { label: "Atribuir Tarifas", path: "atribuir-tarifas" },
  ];

  const [activeTab, setActiveTab] = useState<string>("");

  const handleSelect = (path: string) => {
    setActiveTab(path);
    navigate(`/categorias/${path}`);
  };

  return (
    <div className="p-6 space-y-8 text-white">

      {/* 🔹 Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 px-4 py-2 rounded-lg
          bg-[#0055FF] text-white 
          hover:bg-[#1A6BFF] transition-all
        "
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      {/* 🔹 Título */}
      <h1 className="text-3xl font-bold text-white">
        Categorias
      </h1>

      {/* 🔹 Descrição */}
      <p className="text-neutral-400">
        Gerencie categorias, atributos, regras, preços e disponibilidade por cidade.
      </p>

      {/* 🔹 Botões das Subpáginas */}
      <div className="flex flex-wrap gap-3">

        {tabs.map((item) => (
          <button
            key={item.path}
            onClick={() => handleSelect(item.path)}
            className={`
              px-4 py-2 rounded-lg border text-sm font-semibold transition-all
              ${
                activeTab === item.path
                  ? "bg-[#0055FF] text-white border-[#0047DD] shadow"
                  : "bg-neutral-800 text-neutral-200 border-neutral-600 hover:bg-[#1A6BFF] hover:text-white hover:border-[#3C82FF]"
              }
            `}
          >
            {item.label}
          </button>
        ))}

      </div>

      {/* 🔹 Card base vazio — Tema Dark */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-8 text-neutral-300">
        Selecione uma das opções acima para continuar.
      </div>

    </div>
  );
};

export default Categorias;
