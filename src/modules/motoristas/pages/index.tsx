import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Motoristas = () => {
  const navigate = useNavigate();

  const tabs = [
    { label: "Lista de Motoristas", path: "/motoristas/lista-motoristas" },
    { label: "Motoristas Online", path: "/motoristas/motoristas-online" },
    { label: "Motoristas Offline", path: "/motoristas/motoristas-offline" },
    { label: "Documentação", path: "/motoristas/documentacao" },
    { label: "Penalidades", path: "/motoristas/penalidades" },
    { label: "Avaliações", path: "/motoristas/avaliacoes" },
    { label: "Histórico de Corridas", path: "/motoristas/historico-corridas" },
    { label: "Aguardando Corrida", path: "/motoristas/aguardando-corrida" },
  ];

  return (
    <div className="p-8 text-white">

      {/* 🔙 Botão Voltar (dentro apenas do módulo motoristas) */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* 🔵 MENU SUPERIOR DO MÓDULO */}
      <div className="flex flex-wrap gap-3 mb-10">
        {tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            className={({ isActive }) =>
              `
                px-4 py-2 rounded-lg border border-neutral-700 transition-all
                ${isActive ? "bg-blue-600 text-white border-blue-600" : "bg-neutral-900 text-neutral-300"}
                hover:bg-blue-700 hover:text-white
              `
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* TÍTULO DA PÁGINA PRINCIPAL */}
      <h1 className="text-3xl font-bold mb-6">Gestão de Motoristas</h1>

      <div className="bg-neutral-900 p-6 border border-neutral-700 rounded-xl">
        <p className="text-neutral-300">
          Selecione uma das opções acima para gerenciar informações dos motoristas.
        </p>
      </div>
    </div>
  );
};

export default Motoristas;
