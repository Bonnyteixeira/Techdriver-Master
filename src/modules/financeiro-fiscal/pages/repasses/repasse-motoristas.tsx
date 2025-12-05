import React from "react";

const RepasseMotoristas: React.FC = () => {
  return (
    <div className="flex flex-col gap-6">

      <h1 className="text-3xl font-bold tracking-tight">
        Repasse Motoristas
      </h1>

      <p className="text-neutral-400">
        Gestão dos repasses financeiros destinados aos motoristas da plataforma.
      </p>

      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl">
        <p className="text-neutral-500 text-sm">
          Aqui serão exibidos repasses pendentes, concluídos e regras automáticas.
        </p>
      </div>

    </div>
  );
};

export default RepasseMotoristas;
