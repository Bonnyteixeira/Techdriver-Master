import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { AnalyticsPageHeader, AnalyticsTopNav } from "../../components/shared";

// Analytics é um módulo somente-leitura (agregação sobre dados já existentes) —
// não há ainda uma ação de escrita real para auditar aqui (ver doc/ROADMAP.md).
// A lista fica honestamente vazia até que exportações/dashboards passem a
// gravar em /audit-logs, em vez de simular eventos que nunca aconteceram.
const AuditoriaAnalyticsPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Auditoria" subtitle="Histórico de ações realizadas no módulo Analytics." />
      <AnalyticsTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="analytics"
        defaultModuloLabel="Analytics"
        exportFileName="auditoria-analytics"
        emptyMessage="Analytics ainda não grava eventos de auditoria — é um módulo somente-leitura, sem ação de escrita para registrar."
      />
    </div>
  );
};

export default AuditoriaAnalyticsPage;
