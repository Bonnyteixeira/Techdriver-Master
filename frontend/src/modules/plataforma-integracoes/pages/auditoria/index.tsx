import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import { PlataformaPageHeader, PlataformaTopNav } from "../../components/shared";

const AuditoriaPage: React.FC = () => {
  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Auditoria" subtitle="Registro completo de alterações críticas no módulo Plataforma & Integrações." />
      <PlataformaTopNav />
      <AuditoriaConsolidada
        resource="settings"
        actionLabels={{ SETTINGS_ATUALIZACAO: "Atualização de credencial/configuração" }}
        defaultModuloLabel="Configurações"
        exportFileName="auditoria-plataforma"
        showIp
        emptyMessage="Nenhuma alteração crítica registrada ainda."
      />
    </div>
  );
};

export default AuditoriaPage;
