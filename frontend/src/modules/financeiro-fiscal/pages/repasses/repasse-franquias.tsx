import React from "react";

const RepasseFranquias: React.FC = () => {
  return (
    <div className="flex flex-col gap-6">

      <h1 className="text-3xl font-bold tracking-tight">
        Repasse Franquias
      </h1>

      <p className="text-neutral-400">
        Controle financeiro dos repasses destinados às unidades franqueadas.
      </p>

      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl">
        <p className="text-neutral-500 text-sm">
          Aqui serão exibidos relatórios, extratos e repasses programados.
        </p>
      </div>

    </div>
  );
};

export default RepasseFranquias;
