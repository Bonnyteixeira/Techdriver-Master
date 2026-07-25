import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { ContabPageHeader, ContabTopNav } from "../../components/shared";

// Contabilidade ainda não tem backend real (Fase 3 do doc/ROADMAP.md) — a
// lista fica honestamente vazia em vez de simular eventos que nunca
// aconteceram, até o módulo ganhar entidades/migrations reais.
const Auditoria: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Contabilidade." />
      <ContabTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="contabilidade"
        defaultModuloLabel="Contabilidade"
        exportFileName="auditoria-contabilidade"
        emptyMessage="Contabilidade ainda não tem backend real (Fase 3) — nenhum evento de auditoria para mostrar ainda."
      />
    </div>
  );
};

export default Auditoria;
