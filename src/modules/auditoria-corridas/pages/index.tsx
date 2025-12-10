// Subpágina completa com botões das subpáginas no topo
import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";

const subPages = [
  { id: "motoristas-ativos", label: "Motoristas Ativos", route: "/auditoria-corridas/motoristas-ativos" },
  { id: "passageiros-ativos", label: "Passageiros Ativos", route: "/auditoria-corridas/passageiros-ativos" },
  { id: "tempo-espera", label: "Tempo de Espera", route: "/auditoria-corridas/tempo-espera" },
  { id: "oferta-demanda", label: "Oferta × Demanda", route: "/auditoria-corridas/oferta-demanda" },
  { id: "dinamica", label: "Dinâmica", route: "/auditoria-corridas/dinamica" },
  { id: "categorias-mais-usadas", label: "Categorias + Usadas", route: "/auditoria-corridas/categorias-mais-usadas" },
  { id: "regioes-mais-quentes", label: "Regiões + Quentes", route: "/auditoria-corridas/regioes-mais-quentes" },
];

interface Props {
  title: string;
  currentId: string; // identifica qual botão deve ficar azul
}

const AuditoriaSubPage: React.FC<Props> = ({ title, currentId }) => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="p-6">

      {/* 🔙 BOTÃO VOLTAR APENAS PARA O INDEX DO MÓDULO */}
      <button
        onClick={() => navigate("/auditoria-corridas")}
        className="flex items-center gap-2 text-slate-300 hover:text-white transition mb-6"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* ⚡ BARRA DE BOTÕES DAS SUBPÁGINAS */}
      <div className="flex gap-3 border-b border-slate-800 pb-3 mb-6 flex-wrap">
        {subPages.map((btn) => (
          <button
            key={btn.id}
            onClick={() => navigate(btn.route)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all
              ${
                btn.id === currentId
                  ? "bg-blue-600 text-white"
                  : "bg-[#1A1A1A] text-slate-300 hover:bg-blue-600 hover:text-white"
              }
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* 🔵 CABEÇALHO DA SUBPÁGINA */}
      <h1 className="text-2xl font-semibold text-white mb-6">{title}</h1>

      {/* CONTEÚDO */}
      <div className="text-slate-300">
        {/* Conteúdo da subpágina */}
      </div>
    </div>
  );
};

export default AuditoriaSubPage;
