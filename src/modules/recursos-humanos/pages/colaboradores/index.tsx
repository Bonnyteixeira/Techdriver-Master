import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Colaboradores: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const base = "/recursos-humanos";
  const active = (path: string) => pathname === path;

  return (
    <div className="p-8 text-white">

      {/* Botão Voltar */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      {/* Título */}
      <h1 className="text-3xl font-bold mb-8">Colaboradores</h1>

      {/* Menu */}
      <div className="flex flex-wrap gap-3 mb-8">

        <button
          onClick={() => navigate(`${base}/colaboradores`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/colaboradores`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Colaboradores
        </button>

        <button
          onClick={() => navigate(`${base}/contratos`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/contratos`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Contratos
        </button>

        <button
          onClick={() => navigate(`${base}/folha-pagamento`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/folha-pagamento`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Folha de Pagamento
        </button>

        <button
          onClick={() => navigate(`${base}/ponto-ferias`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/ponto-ferias`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Ponto / Férias
        </button>

        <button
          onClick={() => navigate(`${base}/organograma`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/organograma`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Organograma
        </button>

        <button
          onClick={() => navigate(`${base}/competencias-metas`)}
          className={`
            px-5 py-2 rounded-lg font-semibold text-sm transition
            ${active(`${base}/competencias-metas`)
              ? "bg-[#0055FF] text-white shadow-md"
              : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
          `}
        >
          Competências & Metas
        </button>

      </div>

      {/* Conteúdo */}
      <div className="bg-[#0D0D0D] border border-neutral-800 rounded-xl p-6">
        <p className="text-neutral-400">Gestão de colaboradores.</p>
      </div>
    </div>
  );
};

export default Colaboradores;
