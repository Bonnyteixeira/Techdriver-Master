import React from "react";

const ClientesAtivos: React.FC = () => {
  return (
    <div className="space-y-6">

      <h2 className="text-2xl font-bold text-white">Clientes Ativos</h2>

      <p className="text-neutral-400 text-base leading-relaxed">
        Aqui você poderá visualizar todos os clientes ativos da operação White Label,
        acompanhar consumo, status da assinatura, e indicadores de uso.
      </p>

      <div className="
        w-full bg-neutral-900 border border-neutral-700 
        p-8 rounded-2xl shadow-xl text-neutral-300
      ">
        <h3 className="text-xl font-semibold mb-4 text-white">
          Indicadores Gerais
        </h3>

        <ul className="space-y-3 text-sm">
          <li>• Total de clientes ativos: —</li>
          <li>• Renovação automática: —</li>
          <li>• Tickets pendentes: —</li>
          <li>• Uptime das plataformas: —</li>
        </ul>
      </div>

    </div>
  );
};

export default ClientesAtivos;
