import React from "react";

const Cobranca: React.FC = () => {
  return (
    <div className="flex flex-col gap-6">

      <h1 className="text-3xl font-bold tracking-tight">Cobrança</h1>

      <p className="text-neutral-400">
        Área dedicada ao controle de inadimplência, faturamento e processos de cobrança.
      </p>

      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl">
        <p className="text-neutral-500 text-sm">
          Em breve: gráficos, notificações, status de pendências e integrações bancárias.
        </p>
      </div>

    </div>
  );
};

export default Cobranca;
