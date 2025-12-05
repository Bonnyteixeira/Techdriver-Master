import React from "react";

const SuporteDedicado: React.FC = () => {
  return (
    <div className="space-y-6">

      <h2 className="text-2xl font-bold text-white">Suporte Dedicado</h2>

      <p className="text-neutral-400 text-base leading-relaxed">
        Nesta seção você gerencia as demandas de suporte técnico para clientes White Label,
        incluindo SLA, tickets abertos, indicadores de atendimento e relatórios.
      </p>

      <div className="
        w-full bg-neutral-900 border border-neutral-700 
        p-8 rounded-2xl shadow-xl text-neutral-300
      ">
        <h3 className="text-xl font-semibold mb-4 text-white">
          Status dos Atendimentos
        </h3>

        <ul className="space-y-3 text-sm">
          <li>• Tickets abertos: —</li>
          <li>• SLA Médio: —</li>
          <li>• Problemas críticos ativos: —</li>
          <li>• Última atualização: —</li>
        </ul>
      </div>

    </div>
  );
};

export default SuporteDedicado;
