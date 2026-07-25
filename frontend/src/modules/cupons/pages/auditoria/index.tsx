import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { MarketingPageHeader, MarketingTopNav } from "../../components/shared";

const ACAO_LABEL: Record<string, string> = {
  MARKETING_CAMPANHA_CRIACAO: "Criação de Campanha", MARKETING_CAMPANHA_EDICAO: "Campanha atualizada", MARKETING_CAMPANHA_EXCLUSAO: "Exclusão de Campanha",
  MARKETING_CASHBACK_CRIACAO: "Criação de Cashback", MARKETING_CASHBACK_VALORES: "Atualização de valores de Cashback",
  MARKETING_CASHBACK_ATIVACAO: "Cashback ativado", MARKETING_CASHBACK_DESATIVACAO: "Cashback pausado", MARKETING_CASHBACK_EXCLUSAO: "Exclusão de Cashback",
  MARKETING_FIDELIDADE_CRIACAO: "Criação de Programa de Fidelidade", MARKETING_FIDELIDADE_ATIVACAO: "Programa ativado",
  MARKETING_FIDELIDADE_DESATIVACAO: "Programa pausado", MARKETING_FIDELIDADE_EXCLUSAO: "Exclusão de Programa de Fidelidade",
  MARKETING_INDIQUE_GANHE_CRIACAO: "Criação de Programa Indique e Ganhe", MARKETING_INDIQUE_GANHE_ATIVACAO: "Programa ativado",
  MARKETING_INDIQUE_GANHE_DESATIVACAO: "Programa pausado", MARKETING_INDIQUE_GANHE_EXCLUSAO: "Exclusão de Programa Indique e Ganhe",
  MARKETING_PROMOCAO_AUTO_CRIACAO: "Criação de Promoção Automática", MARKETING_PROMOCAO_AUTO_ATIVACAO: "Automação ativada",
  MARKETING_PROMOCAO_AUTO_DESATIVACAO: "Automação pausada", MARKETING_PROMOCAO_AUTO_EXCLUSAO: "Exclusão de Promoção Automática",
  MARKETING_BONUS_MOTORISTA_CRIACAO: "Criação de Bônus para Motoristas", MARKETING_BONUS_MOTORISTA_ATIVACAO: "Campanha ativada",
  MARKETING_BONUS_MOTORISTA_DESATIVACAO: "Campanha pausada", MARKETING_BONUS_MOTORISTA_EXCLUSAO: "Exclusão de Bônus para Motoristas",
  MARKETING_SEGMENTO_CRIACAO: "Criação de Segmento", MARKETING_SEGMENTO_EXCLUSAO: "Exclusão de Segmento",
  MARKETING_CALENDARIO_CRIACAO: "Criação de Evento no Calendário", MARKETING_CALENDARIO_EDICAO: "Alteração de Evento no Calendário",
  MARKETING_CALENDARIO_DUPLICACAO: "Duplicação de Evento no Calendário", MARKETING_CALENDARIO_EXCLUSAO: "Exclusão de Evento no Calendário",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["MARKETING_CAMPANHA", "Campanhas"], ["MARKETING_CASHBACK", "Cashback"], ["MARKETING_FIDELIDADE", "Fidelidade"],
  ["MARKETING_INDIQUE_GANHE", "Indique e Ganhe"], ["MARKETING_PROMOCAO_AUTO", "Promoções Automáticas"],
  ["MARKETING_BONUS_MOTORISTA", "Bônus para Motoristas"], ["MARKETING_SEGMENTO", "Segmentação"], ["MARKETING_CALENDARIO", "Calendário Promocional"],
];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Marketing & Promoções." />
      <MarketingTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="marketing"
        actionLabels={ACAO_LABEL}
        moduloPorPrefixo={MODULO_POR_PREFIXO}
        defaultModuloLabel="Marketing"
        exportFileName="auditoria-marketing"
      />
    </div>
  );
};

export default AuditoriaPage;
