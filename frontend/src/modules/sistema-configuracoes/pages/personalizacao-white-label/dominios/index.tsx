import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Dominios: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const buttons = [
    { label: "Logos", path: "/sistema-configuracoes/personalizacao-white-label/logos" },
    { label: "Cores", path: "/sistema-configuracoes/personalizacao-white-label/cores" },
    { label: "Domínios", path: "/sistema-configuracoes/personalizacao-white-label/dominios" },
  ];

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + "/");

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} /> Voltar
      </button>

      <h1 className="text-3xl font-bold mb-8">Domínios</h1>

      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn, idx) => (
          <button
            key={idx}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition
              ${
                isActive(btn.path)
                  ? "bg-[#0055FF] text-white shadow-md border border-blue-500"
                  : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"
              }
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Configurações de domínio e subdomínio da plataforma.
        </p>
      </div>

    </div>
  );
};

export default Dominios;
