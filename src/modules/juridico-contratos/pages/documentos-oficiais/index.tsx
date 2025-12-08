import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const DocumentosOficiais: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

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

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} /> Voltar
      </button>

      <h1 className="text-3xl font-bold mb-8">Documentos Oficiais</h1>

      <div className="flex flex-wrap gap-3 mb-8">
        {buttons.map((btn, idx) => (
          <button
            key={idx}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg text-sm font-semibold border transition
              ${isActive(btn.path)
                ? "bg-[#0055FF] text-white border-blue-500 shadow-md"
                : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#003FCC] hover:text-white"}
            `}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Armazenamento e gestão de documentos oficiais da empresa.
        </p>
      </div>

    </div>
  );
};

export default DocumentosOficiais;
