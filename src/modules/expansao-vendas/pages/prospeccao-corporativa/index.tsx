import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ProspecaoCorporativa: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="p-8 text-white flex flex-col gap-8">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="
          flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-900 text-neutral-300
          border border-neutral-700
          hover:bg-blue-700 hover:text-white hover:border-blue-600
          transition-all duration-200
        "
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      {/* TÍTULO */}
      <h1 className="text-3xl font-bold tracking-tight">
        Prospecção Corporativa
      </h1>

      {/* DESCRIÇÃO */}
      <p className="text-neutral-300 text-sm max-w-2xl leading-relaxed">
        Lista e acompanhamento de empresas interessadas em parceria ou contratos B2B
        com a operação TechDriver.
      </p>

      {/* CARD DE EMPRESAS INTERESSADAS */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 space-y-5">

        <h2 className="text-xl font-semibold text-white">
          Empresas interessadas em contrato B2B
        </h2>

        <ul className="space-y-3 text-neutral-300">
          <li className="p-4 bg-neutral-800 border border-neutral-700 rounded-lg">
            • Grupo Solaris — Transporte corporativo (150 colaboradores)
          </li>
          <li className="p-4 bg-neutral-800 border border-neutral-700 rounded-lg">
            • MegaTech Logística — Frota dedicada para entregas urbanas
          </li>
          <li className="p-4 bg-neutral-800 border border-neutral-700 rounded-lg">
            • SmartOffice Coworking — Parceiro para vouchers corporativos
          </li>
        </ul>
      </div>

    </div>
  );
};

export default ProspecaoCorporativa;
