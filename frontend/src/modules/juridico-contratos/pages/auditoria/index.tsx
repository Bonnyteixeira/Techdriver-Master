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

const TIPO_LABEL: Record<string, string> = {
  LICENCA: "Licença", AUTORIZACAO: "Autorização", ASSINATURA: "Assinatura",
  DOCUMENTO: "Documento Jurídico", PROCURACAO: "Procuração", TERMO: "Termos e Políticas",
};

function labelDaAcaoJuridicoDocumento(action: string): string {
  const match = /^JURIDICO_([A-Z]+)_(CRIACAO|EDICAO|EXCLUSAO)$/.exec(action);
  if (!match) return action;
  const [, tipo, acao] = match;
  const acaoLabel = acao === "CRIACAO" ? "Criação" : acao === "EDICAO" ? "Alteração" : "Exclusão";
  return `${acaoLabel} — ${TIPO_LABEL[tipo] ?? tipo}`;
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
        exportFileName="auditoria-juridico-contratos"
        emptyMessage="Nenhum evento de auditoria registrado ainda para Contratos."
      />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="juridico_documentos"
        actionLabels={labelDaAcaoJuridicoDocumento}
        defaultModuloLabel="Licenças/Autorizações/Assinaturas/Documentos/Procurações/Termos"
        exportFileName="auditoria-juridico-documentos"
        emptyMessage="Nenhum evento de auditoria registrado ainda para Licenças, Autorizações, Assinaturas, Documentos Jurídicos, Procurações ou Termos e Políticas."
      />
    </div>
  );
};

export default AuditoriaPage;
