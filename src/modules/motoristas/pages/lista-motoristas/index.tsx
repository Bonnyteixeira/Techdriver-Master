import React from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const ListaMotoristas = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        Voltar
      </button>

      <h1 className="text-3xl font-bold mb-6">Lista de Motoristas</h1>

      <div className="bg-neutral-900 p-6 border border-neutral-700 rounded-xl">
        <p className="text-neutral-300">Conteúdo da página Lista de Motoristas</p>
      </div>
    </div>
  );
};

export default ListaMotoristas;
