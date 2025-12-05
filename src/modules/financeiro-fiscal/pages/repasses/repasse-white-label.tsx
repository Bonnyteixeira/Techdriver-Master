import React from "react";

const RepasseWhiteLabel: React.FC = () => {
  return (
    <div className="flex flex-col gap-6">

      <h1 className="text-3xl font-bold tracking-tight">
        Repasse White Label
      </h1>

      <p className="text-neutral-400">
        Gestão dos repasses de clientes que utilizam a solução White Label.
      </p>

      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl">
        <p className="text-neutral-500 text-sm">
          Informações de faturamento, ciclos e pendências de repasse.
        </p>
      </div>

    </div>
  );
};

export default RepasseWhiteLabel;
