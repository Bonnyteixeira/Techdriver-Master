import React from "react";

const PainelUnidade: React.FC = () => {
  return (
    <div className="flex flex-col gap-8">

      <h1 className="text-3xl font-bold tracking-tight">
        Painel da Unidade
      </h1>

      <p className="text-neutral-400">
        Visão geral das operações, desempenho diário e status da unidade.
      </p>

    </div>
  );
};

export default PainelUnidade;
