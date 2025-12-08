import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const TopNav = ({ pathname, navigate }: any) => {
  const buttons = [
    { label: "Usuários", path: "/sistema-configuracoes/gestao-acesso/usuarios" },
    { label: "Perfis", path: "/sistema-configuracoes/gestao-acesso/perfis" },
    { label: "Auditoria", path: "/sistema-configuracoes/gestao-acesso/auditoria" },
    { label: "Segurança", path: "/sistema-configuracoes/gestao-acesso/seguranca" },
  ];

  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map((btn, index) => {
        const isActive = pathname.startsWith(btn.path);
        return (
          <button
            key={index}
            onClick={() => navigate(btn.path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition-all
              ${isActive 
                ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]"
                : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"}
            `}
          >
            {btn.label}
          </button>
        );
      })}
    </div>
  );
};

const Seguranca: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className="p-8 text-white">

      <button
        onClick={() => navigate("/sistema-configuracoes")}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Segurança do Sistema</h1>

      <TopNav pathname={pathname} navigate={navigate} />

      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Configurações avançadas de segurança ficam aqui.
        </p>
      </div>

    </div>
  );
};

export default Seguranca;
