import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const RecursosHumanos: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Verifica página ativa
  const isActive = (path: string) => pathname === path;

  return (
    <div className="p-8 text-white">

      {/* =====================================================
           🔙 BOTÃO VOLTAR (Dark)
      ===================================================== */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 mb-6 
          text-neutral-300 hover:text-white
          transition-all
        "
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* =====================================================
           🔵 TÍTULO (Dark)
      ===================================================== */}
      <h1 className="text-3xl font-bold text-white mb-8">
        Recursos Humanos
      </h1>

      {/* =====================================================
           🔵 BOTÕES DAS SUBPÁGINAS (Dark Premium)
      ===================================================== */}
      <div className="flex flex-wrap gap-3 mb-8">

        {/* COLABORADORES */}
        <button
          onClick={() => navigate("/recursos-humanos/colaboradores")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/colaboradores")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Colaboradores
        </button>

        {/* CONTRATOS */}
        <button
          onClick={() => navigate("/recursos-humanos/contratos")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/contratos")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Contratos
        </button>

        {/* FOLHA DE PAGAMENTO */}
        <button
          onClick={() => navigate("/recursos-humanos/folha-pagamento")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/folha-pagamento")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Folha de Pagamento
        </button>

        {/* PONTO / FÉRIAS */}
        <button
          onClick={() => navigate("/recursos-humanos/ponto-ferias")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/ponto-ferias")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Ponto / Férias
        </button>

        {/* ORGANOGRAMA */}
        <button
          onClick={() => navigate("/recursos-humanos/organograma")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/organograma")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Organograma
        </button>

        {/* COMPETÊNCIAS & METAS */}
        <button
          onClick={() => navigate("/recursos-humanos/competencias-metas")}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition-all
            ${isActive("/recursos-humanos/competencias-metas")
              ? "bg-[#0055FF] text-white shadow-lg"
              : "bg-[#1A1A1A] text-neutral-300 hover:bg-[#003EB3] hover:text-white"}
          `}
        >
          Competências & Metas
        </button>

      </div>

      {/* =====================================================
           🔧 ÁREA DE CONTEÚDO FUTURO (Dark Premium)
      ===================================================== */}
      <div className="bg-[#111111] border border-neutral-800 rounded-xl p-6 shadow-lg">
        <p className="text-neutral-400">
          Selecione uma subpágina acima para visualizar detalhes.
        </p>
      </div>
    </div>
  );
};

export default RecursosHumanos;
