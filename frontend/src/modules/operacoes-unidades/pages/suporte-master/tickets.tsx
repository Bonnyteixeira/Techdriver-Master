import React from "react";

const Tickets: React.FC = () => {
  return (
    <div className="flex flex-col gap-8">

      {/* 🔵 TÍTULO DA SUBPÁGINA */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Tickets</h1>
        <p className="text-neutral-400 mt-1">
          Acompanhe, gerencie e responda tickets abertos pelas unidades da rede.
        </p>
      </div>

      {/* 🔧 ÁREA DE LISTAGEM */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8">
        <p className="text-neutral-400">
          Aqui será exibida a lista de tickets organizados por prioridade, status e unidade.
        </p>

        <p className="text-neutral-500 mt-3 text-sm">
          (Em breve: filtros, detalhamento, SLA e respostas centralizadas.)
        </p>
      </div>

    </div>
  );
};

export default Tickets;
