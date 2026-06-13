import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const SistemaConfiguracoes: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isActive = (path: string) => pathname.startsWith(path);

  return (
    <div className="p-8 text-white">

      {/* 🔙 BOTÃO VOLTAR */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      {/* 🔵 TÍTULO */}
      <h1 className="text-3xl font-bold mb-8">Sistema & Configurações</h1>

      {/* 🔵 BOTÕES DO TOPO */}
      <div className="flex flex-wrap gap-3 mb-8">

        {[
          ["CMS do Site", "/sistema-configuracoes/apps-website/cms"],
          ["Gestão de Acesso", "/sistema-configuracoes/gestao-acesso"],
          ["Configurações Globais", "/sistema-configuracoes/configuracoes-globais"],
          ["Personalização White Label", "/sistema-configuracoes/personalizacao-white-label"],
          ["Apps & Website", "/sistema-configuracoes/apps-website"],
          ["Internacionalização", "/sistema-configuracoes/internacionalizacao"],
          ["Notificações", "/sistema-configuracoes/notificacoes"],
          ["Backup e Recuperação", "/sistema-configuracoes/backup-recuperacao"]
        ].map(([label, path]) => (
          <button
            key={path}
            onClick={() => navigate(path)}
            className={`
              px-5 py-2 rounded-lg font-semibold text-sm transition-all

              ${
                isActive(path)
                  ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]"
                  : `
                      bg-neutral-800 text-neutral-300 border border-neutral-700
                      hover:bg-[#1A6BFF] hover:text-white hover:border-[#3C82FF]
                    `
              }
            `}
          >
            {label}
          </button>
        ))}

      </div>

      {/* 🔧 ÁREA DE CONTEÚDO */}
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
        <p className="text-neutral-300">
          Selecione uma subpágina acima para visualizar detalhes.
        </p>
      </div>

    </div>
  );
};

export default SistemaConfiguracoes;
