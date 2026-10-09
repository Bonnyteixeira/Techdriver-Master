import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav } from "../../components/shared";

// backend/src/hr real — ações de departamentos/funções/funcionários gravam em
// audit_logs (resource: 'hr', ver HrService.audit). GET /audit-logs (usado por
// AuditoriaConsolidada) é restrito a MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN — mesma
// limitação já aceita por todo módulo que reaproveita este componente (Jurídico &
// Contratos, Marketplace, Corporativo etc.): TENANT_ADMIN/MANAGER não veem esta aba.
const Auditoria: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Recursos Humanos." />
      <RHTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="hr"
        defaultModuloLabel="RH"
        exportFileName="auditoria-rh"
        emptyMessage="Nenhum evento de auditoria encontrado para o período/filtro selecionado."
      />
    </div>
  );
};

export default Auditoria;
