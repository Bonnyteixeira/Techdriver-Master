import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ConfigsApp: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Configs do App</h1>

      <div className="bg-neutral-900 p-6 rounded-xl border border-neutral-700">
        <p className="text-neutral-300">
          Configurações gerais do aplicativo mobile.
        </p>
      </div>

    </div>
  );
};

export default ConfigsApp;
