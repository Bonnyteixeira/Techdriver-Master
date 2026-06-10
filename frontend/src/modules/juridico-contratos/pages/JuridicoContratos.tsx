import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const JuridicoContratos: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Função para verificar se o botão está ativo
  const isActive = (path: string) => pathname === path;

  return (
    <div className="p-8 text-white">

      {/* =====================================================
           🔙 BOTÃO VOLTAR
      ===================================================== */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* =====================================================
           🔵 TÍTULO
      ===================================================== */}
      <h1 className="text-3xl font-bold mb-8">Jurídico & Contratos</h1>

      {/* =====================================================
           🔵 BOTÕES DAS SUBPÁGINAS (TOPO)
      ===================================================== */}
      <div className="flex flex-wrap gap-3 mb-8">

        {/* MODELOS DE CONTRATO */}
        <button
          onClick={() => navigate("/juridico-contratos/modelos-contrato")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/modelos-contrato")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Modelos de Contrato
        </button>

        {/* CONTRATOS ASSINADOS */}
        <button
          onClick={() => navigate("/juridico-contratos/contratos-assinados")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/contratos-assinados")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Contratos Assinados
        </button>

        {/* ADITIVOS */}
        <button
          onClick={() => navigate("/juridico-contratos/aditivos")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/aditivos")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Aditivos
        </button>

        {/* JURÍDICO */}
        <button
          onClick={() => navigate("/juridico-contratos/juridico")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/juridico")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Jurídico
        </button>

        {/* PROCESSOS */}
        <button
          onClick={() => navigate("/juridico-contratos/processos")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/processos")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Processos
        </button>

        {/* INPI */}
        <button
          onClick={() => navigate("/juridico-contratos/inpi")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/inpi")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          INPI
        </button>

        {/* COMPLIANCE */}
        <button
          onClick={() => navigate("/juridico-contratos/compliance")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/compliance")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Compliance
        </button>

        {/* DOCUMENTOS OFICIAIS */}
        <button
          onClick={() => navigate("/juridico-contratos/documentos-oficiais")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/juridico-contratos/documentos-oficiais")
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}
          `}
        >
          Documentos Oficiais
        </button>
      </div>

      {/* =====================================================
           🔧 ÁREA DE CONTEÚDO FUTURO
      ===================================================== */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Selecione uma subpágina acima para visualizar detalhes.
        </p>
      </div>
    </div>
  );
};

export default JuridicoContratos;
