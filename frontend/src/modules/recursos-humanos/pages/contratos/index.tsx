import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Contratos: React.FC = () => {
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

      <h1 className="text-3xl font-bold mb-8">Contratos</h1>

      <div className="flex flex-wrap gap-3 mb-8">
        {/* Reuso do menu → igual ao anterior */}
      </div>

      <div className="bg-[#0D0D0D] border border-neutral-800 rounded-xl p-6">
        <p className="text-neutral-400">Gestão de contratos.</p>
      </div>
    </div>
  );
};

export default Contratos;
