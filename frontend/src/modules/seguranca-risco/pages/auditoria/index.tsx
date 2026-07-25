import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { SegurancaPageHeader, SegurancaTopNav } from "../../components/shared";

const ACAO_LABEL_FIXA: Record<string, string> = {
  SECURITY_OCORRENCIA_CRIACAO: "Criação de Ocorrência",
  SECURITY_INCIDENTE_CRIACAO: "Criação de Incidente",
  SECURITY_FRAUDE_CRIACAO: "Registro de Fraude",
  SECURITY_DESBLOQUEIO: "Desbloqueio",
  SECURITY_PANICO_ACIONADO: "Botão de Pânico Acionado",
  SECURITY_PANICO_RECONHECIDO: "Pânico Reconhecido",
  SECURITY_PANICO_ENCERRADO: "Pânico Encerrado",
  SECURITY_AREA_RISCO_CRIACAO: "Cadastro de Área de Risco",
  SECURITY_AREA_RISCO_EDICAO: "Alteração de Área de Risco",
  SECURITY_AREA_RISCO_EXCLUSAO: "Exclusão de Área de Risco",
  SECURITY_REGRAS_EDICAO: "Atualização de Regras de Segurança",
};

function labelDaAcao(action: string): string {
  if (ACAO_LABEL_FIXA[action]) return ACAO_LABEL_FIXA[action];
  if (action.startsWith("SECURITY_ADVERTENCIA_")) return "Advertência registrada";
  if (action.startsWith("SECURITY_OCORRENCIA_STATUS_")) return `Status alterado para ${action.replace("SECURITY_OCORRENCIA_STATUS_", "")}`;
  if (action.startsWith("SECURITY_INCIDENTE_ETAPA_")) return `Incidente avançou para ${action.replace("SECURITY_INCIDENTE_ETAPA_", "")}`;
  if (action.startsWith("SECURITY_FRAUDE_STATUS_")) return `Fraude marcada como ${action.replace("SECURITY_FRAUDE_STATUS_", "")}`;
  if (action.startsWith("SECURITY_BLOQUEIO_")) return `Bloqueio (${action.replace("SECURITY_BLOQUEIO_", "")})`;
  if (action.startsWith("SECURITY_MONITORAMENTO_INICIO_")) return `Iniciou monitoramento — ${action.replace("SECURITY_MONITORAMENTO_INICIO_", "")}`;
  if (action.startsWith("SECURITY_MONITORAMENTO_FIM_")) return `Encerrou monitoramento — ${action.replace("SECURITY_MONITORAMENTO_FIM_", "")}`;
  return action;
}

const MODULO_POR_PREFIXO: [string, string][] = [
  ["SECURITY_OCORRENCIA", "Central de Ocorrências"],
  ["SECURITY_INCIDENTE", "Gestão de Incidentes"],
  ["SECURITY_MONITORAMENTO", "Monitoramento de Risco"],
  ["SECURITY_FRAUDE", "Central de Fraudes"],
  ["SECURITY_BLOQUEIO", "Bloqueios"],
  ["SECURITY_DESBLOQUEIO", "Bloqueios"],
  ["SECURITY_PANICO", "Botões de Pânico"],
  ["SECURITY_AREA_RISCO", "Áreas de Risco"],
  ["SECURITY_REGRAS", "Regras de Segurança"],
  ["SECURITY_ADVERTENCIA", "Advertências"],
];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Segurança & Risco." />
      <SegurancaTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="security"
        actionLabels={labelDaAcao}
        moduloPorPrefixo={MODULO_POR_PREFIXO}
        defaultModuloLabel="Segurança"
        exportFileName="auditoria-seguranca"
      />
    </div>
  );
};

export default AuditoriaPage;
