import React from "react";

const Planos: React.FC = () => {
  return (
    <div className="space-y-6">

      <h2 className="text-2xl font-bold text-white">Planos</h2>

      <p className="text-neutral-400 text-base leading-relaxed">
        Gerencie os planos da plataforma White Label, como valores, benefícios,
        limites de uso, integrações e recursos adicionais.
      </p>

      <div className="
        w-full bg-neutral-900 border border-neutral-700 
        p-8 rounded-2xl shadow-xl text-neutral-300
      ">
        <h3 className="text-xl font-semibold mb-4 text-white">
          Estrutura de Planos
        </h3>

        <ul className="space-y-3 text-sm">
          <li>• Plano Basic — recursos essenciais</li>
          <li>• Plano Pro — recursos intermediários</li>
          <li>• Plano Enterprise — soluções avançadas</li>
          <li>• Adicionais e complementos — integração sob demanda</li>
        </ul>
      </div>

    </div>
  );
};

export default Planos;
