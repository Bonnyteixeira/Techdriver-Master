import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { JuridicoPageHeader, JuridicoTopNav } from "../../components/shared";

const ACAO_LABEL_FIXA: Record<string, string> = {
  CONTRACT_CRIACAO: "Criação de Contrato",
  CONTRACT_EDICAO: "Alteração de Contrato",
  CONTRACT_ASSINATURA: "Assinatura registrada",
  CONTRACT_RENOVACAO: "Renovação de Contrato",
  CONTRACT_EXCLUSAO: "Exclusão de Contrato",
};

function labelDaAcao(action: string): string {
  if (ACAO_LABEL_FIXA[action]) return ACAO_LABEL_FIXA[action];
  if (action.startsWith("CONTRACT_STATUS_")) return `Status alterado para ${action.replace("CONTRACT_STATUS_", "")}`;
  return action;
}

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Jurídico & Contratos." />
      <JuridicoTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="contracts"
        actionLabels={labelDaAcao}
        defaultModuloLabel="Contratos"
        exportFileName="auditoria-juridico"
        emptyMessage="Nenhum evento de auditoria registrado ainda para Contratos. As demais sub-telas (Licenças, Autorizações, Assinaturas, Documentos Jurídicos, Procurações, Termos e Políticas) ainda não têm backend real — ver doc/ROADMAP.md."
      />
    </div>
  );
};

export default AuditoriaPage;
