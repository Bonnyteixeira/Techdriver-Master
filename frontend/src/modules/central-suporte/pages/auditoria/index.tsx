import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { SuportePageHeader, SuporteTopNav } from "../../components/shared";

const ACAO_LABEL_FIXA: Record<string, string> = {
  SUPPORT_TICKET_ABERTURA: "Abertura de Ticket",
  SUPPORT_TICKET_MENSAGEM: "Mensagem adicionada",
  SUPPORT_TICKET_ATRIBUICAO: "Ticket atribuído a atendente",
  SUPPORT_TICKET_RESOLUCAO: "Ticket resolvido",
  SUPPORT_TICKET_FECHAMENTO: "Ticket fechado",
  SUPPORT_TICKET_REABERTURA: "Ticket reaberto",
  SUPPORT_TICKET_AVALIACAO: "Avaliação de atendimento registrada",
};

function labelDaAcao(action: string): string {
  if (ACAO_LABEL_FIXA[action]) return ACAO_LABEL_FIXA[action];
  if (action.startsWith("SUPPORT_INCIDENTE_")) return `Incidente avançou para ${action.replace("SUPPORT_INCIDENTE_", "")}`;
  return action;
}

const MODULO_POR_PREFIXO: [string, string][] = [
  ["SUPPORT_TICKET", "Tickets"],
  ["SUPPORT_INCIDENTE", "Incidentes"],
];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Central de Suporte." />
      <SuporteTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="support"
        actionLabels={labelDaAcao}
        moduloPorPrefixo={MODULO_POR_PREFIXO}
        defaultModuloLabel="Suporte"
        exportFileName="auditoria-suporte"
      />
    </div>
  );
};

export default AuditoriaPage;
