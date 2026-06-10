import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const MotoristasOffline: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Motoristas Offline</h1>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Lista e mapa dos motoristas que estão offline ou indisponíveis.
        </p>
      </div>
    </div>
  );
};

export default MotoristasOffline;
