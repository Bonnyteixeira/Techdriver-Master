import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SubPageButton {
  id: string;
  label: string;
  route: string;
}

const subPages: SubPageButton[] = [
  { id: "cadastro", label: "Cadastro", route: "cadastro" },
  { id: "permissoes", label: "Permissões", route: "permissoes" },
  { id: "produtividade", label: "Produtividade", route: "produtividade" },
];

const OperadoresIndex: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("cadastro");

  const handleSelect = (page: SubPageButton) => {
    setActiveTab(page.id);
    navigate(page.route);
  };

  return (
    <div className="p-6">

      <button
        onClick={() => navigate("/central-atendimento")}
        className="flex items-center gap-2 text-slate-300 hover:text-white transition mb-6"
      >
        <ArrowLeft size={20} />
        Voltar
      </button>

      <h1 className="text-2xl font-bold text-white mb-6">Operadores</h1>

      <div className="flex gap-3 border-b border-slate-800 pb-3 flex-wrap">
        {subPages.map((page) => (
          <button
            key={page.id}
            onClick={() => handleSelect(page)}
            className={`
              px-4 py-2 rounded-lg text-sm font-medium transition-all
              ${
                activeTab === page.id
                  ? "bg-blue-600 text-white"
                  : "bg-[#1A1A1A] text-slate-300 hover:bg-blue-600 hover:text-white"
              }
            `}
          >
            {page.label}
          </button>
        ))}
      </div>

      <div className="mt-8 text-slate-300">
        <h2 className="text-xl font-semibold">
          Selecione uma opção acima
        </h2>
      </div>
    </div>
  );
};

export default OperadoresIndex;
