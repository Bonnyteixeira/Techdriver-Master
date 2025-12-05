import React from "react";

const BaseConhecimento: React.FC = () => {
  return (
    <div className="flex flex-col gap-8">

      {/* 🔵 TÍTULO DA SUBPÁGINA */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Base de Conhecimento</h1>
        <p className="text-neutral-400 mt-1">
          Documentação de suporte, tutoriais, guias e materiais para franqueados e unidades.
        </p>
      </div>

      {/* 🔧 ÁREA DE CONTEÚDO */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8">
        <p className="text-neutral-400">
          Este espaço reunirá artigos, documentos e FAQs para suporte rápido e eficiente.
        </p>

        <p className="text-neutral-500 mt-3 text-sm">
          (Em breve: categorias, buscas, artigos mais acessados e integrações com IA.)
        </p>
      </div>

    </div>
  );
};

export default BaseConhecimento;
