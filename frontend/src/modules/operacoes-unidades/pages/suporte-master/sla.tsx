import React from "react";

const SLA: React.FC = () => {
  return (
    <div className="flex flex-col gap-8">

      {/* 🔵 TÍTULO DA SUBPÁGINA */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">SLA</h1>
        <p className="text-neutral-400 mt-1">
          Acompanhe o nível de serviço, prazos e indicadores de atendimento das unidades.
        </p>
      </div>

      {/* 🔧 ÁREA DE INDICADORES */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8">
        <p className="text-neutral-400">
          Aqui ficarão os indicadores de tempo de resposta, tempo de solução,
          filas de atendimento e metas operacionais.
        </p>

        <p className="text-neutral-500 mt-3 text-sm">
          (Em breve: gráficos, comparativos e relatórios de SLA por unidade.)
        </p>
      </div>

    </div>
  );
};

export default SLA;
