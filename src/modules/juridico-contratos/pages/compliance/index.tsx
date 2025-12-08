import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Compliance: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // ativação correta
  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  const buttons = [
    { label: "Modelos de Contrato", path: "/juridico-contratos/modelos-contrato" },
    { label: "Contratos Assinados", path: "/juridico-contratos/contratos-assinados" },
    { label: "Aditivos", path: "/juridico-contratos/aditivos" },
    { label: "Jurídico", path: "/juridico-contratos/juridico" },
    { label: "Processos", path: "/juridico-contratos/processos" },
    { label: "INPI", path: "/juridico-contratos/inpi" },
    { label: "Compliance", path: "/juridico-contratos/compliance" },
    { label: "Documentos Oficiais", path: "/juridico-contratos/documentos-oficiais" },
  ];

  return (
    <div className="p-8 text-white">

      {/* botão voltar */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* título */}
      <h1 className="text-3xl font-bold mb-8">Compliance</h1>

      {/* botões topo */}
      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn, idx) => (
          <button
            key={idx}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg text-sm font-semibold border transition-all
              ${
                isActive(btn.path)
                  ? "bg-[#0055FF] text-white border-blue-500 shadow-md"
                  : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#003FCC] hover:text-white"
              }
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* conteúdo */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Área dedicada às políticas internas, auditorias e conformidade corporativa.
        </p>
      </div>

    </div>
  );
};

export default Compliance;
