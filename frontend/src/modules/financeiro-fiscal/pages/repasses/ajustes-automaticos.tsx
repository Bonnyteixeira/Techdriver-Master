import React from "react";

const AjustesAutomaticos: React.FC = () => {
  return (
    <div className="flex flex-col gap-6">

      <h1 className="text-3xl font-bold tracking-tight">
        Ajustes Financeiros Automáticos
      </h1>

      <p className="text-neutral-400">
        Regras automatizadas de correção e ajustes financeiros do sistema.
      </p>

      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl">
        <p className="text-neutral-500 text-sm">
          Em breve: regras configuráveis, históricos e logs de ajustes.
        </p>
      </div>

    </div>
  );
};

export default AjustesAutomaticos;
