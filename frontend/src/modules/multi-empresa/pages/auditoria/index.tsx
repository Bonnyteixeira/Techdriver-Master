import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CorporativoPageHeader, CorporativoTopNav } from "../../components/shared";

const ACAO_LABEL: Record<string, string> = {
  CORPORATE_EMPRESA_CRIACAO: "Criação de Empresa", CORPORATE_EMPRESA_EDICAO: "Alteração de Empresa", CORPORATE_EMPRESA_EXCLUSAO: "Exclusão de Empresa",
  CORPORATE_CONTRATO_CRIACAO: "Criação de Contrato", CORPORATE_CONTRATO_EDICAO: "Alteração de Contrato", CORPORATE_CONTRATO_EXCLUSAO: "Exclusão de Contrato",
  CORPORATE_CENTRO_CUSTO_CRIACAO: "Criação de Centro de Custo", CORPORATE_CENTRO_CUSTO_EDICAO: "Alteração de Centro de Custo", CORPORATE_CENTRO_CUSTO_EXCLUSAO: "Exclusão de Centro de Custo",
  CORPORATE_FUNCIONARIO_CRIACAO: "Criação de Funcionário", CORPORATE_FUNCIONARIO_EDICAO: "Alteração de limites/dados do Funcionário", CORPORATE_FUNCIONARIO_EXCLUSAO: "Exclusão de Funcionário",
  CORPORATE_REGRAS_UTILIZACAO_EDICAO: "Atualização de Regras de Utilização",
  CORPORATE_SOLICITACAO_CRIACAO: "Criação de Solicitação",
  CORPORATE_CORRIDA_CRIACAO: "Registro de Corrida Corporativa",
  CORPORATE_FATURA_CRIACAO: "Criação de Fatura",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["CORPORATE_EMPRESA", "Empresas"], ["CORPORATE_CONTRATO", "Contratos"], ["CORPORATE_CENTRO_CUSTO", "Centros de Custo"],
  ["CORPORATE_FUNCIONARIO", "Funcionários"], ["CORPORATE_REGRAS_UTILIZACAO", "Regras de Utilização"],
  ["CORPORATE_SOLICITACAO", "Solicitações"], ["CORPORATE_CORRIDA", "Corridas Corporativas"], ["CORPORATE_FATURA", "Faturamento"],
];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Corporativo." />
      <CorporativoTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="corporate"
        actionLabels={ACAO_LABEL}
        moduloPorPrefixo={MODULO_POR_PREFIXO}
        defaultModuloLabel="Corporativo"
        exportFileName="auditoria-corporativo"
      />
    </div>
  );
};

export default AuditoriaPage;
