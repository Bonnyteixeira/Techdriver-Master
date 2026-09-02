import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { ContabPageHeader, ContabTopNav } from "../../components/shared";

// GATE 7/7.1/7.2 — o Portal Contábil tem backend real (backend/src/accounting):
// convites, relações escritório↔franquia, grants, documentos, solicitações,
// pacotes e exportações são auditados em audit_logs (resource "contabilidade"
// para a gestão da franquia; "contabilidade_portal" para as ações do escritório).
const Auditoria: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader title="Auditoria" subtitle="Histórico de ações do Portal Contábil — gestão de escritórios, permissões, convites e vínculos." />
      <ContabTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="contabilidade"
        defaultModuloLabel="Portal Contábil"
        exportFileName="auditoria-portal-contabil"
        emptyMessage="Nenhum evento de auditoria do Portal Contábil neste escopo ainda."
      />
    </div>
  );
};

export default Auditoria;
