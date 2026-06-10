import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const FolhaPagamento: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const base = "/recursos-humanos";
  const active = (path: string) => pathname === path;

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Folha de Pagamento</h1>

      <div className="flex flex-wrap gap-3 mb-8">
        {[
          ["colaboradores", "Colaboradores"],
          ["contratos", "Contratos"],
          ["folha-pagamento", "Folha de Pagamento"],
          ["ponto-ferias", "Ponto / Férias"],
          ["organograma", "Organograma"],
          ["competencias-metas", "Competências & Metas"],
        ].map(([path, label]) => (
          <button
            key={path}
            onClick={() => navigate(`${base}/${path}`)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition
              ${active(`${base}/${path}`)
                ? "bg-[#0055FF] text-white shadow-md"
                : "bg-[#111] text-neutral-300 hover:bg-neutral-800"}
            `}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-[#0D0D0D] border border-neutral-800 rounded-xl p-6">
        <p className="text-neutral-400">Controle de folha, cálculos e pagamentos.</p>
      </div>

    </div>
  );
};

export default FolhaPagamento;
