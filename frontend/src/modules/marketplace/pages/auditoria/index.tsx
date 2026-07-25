import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { MarketplacePageHeader, MarketplaceTopNav } from "../../components/shared";

const ACAO_LABEL: Record<string, string> = {
  MARKETPLACE_PRODUTO_CRIACAO: "Criação de Produto", MARKETPLACE_PRODUTO_EDICAO: "Alteração de Produto", MARKETPLACE_PRODUTO_EXCLUSAO: "Exclusão de Produto",
  MARKETPLACE_SERVICO_CRIACAO: "Criação de Serviço", MARKETPLACE_SERVICO_EDICAO: "Alteração de Serviço", MARKETPLACE_SERVICO_EXCLUSAO: "Exclusão de Serviço",
  MARKETPLACE_BENEFICIO_CRIACAO: "Criação de Benefício", MARKETPLACE_BENEFICIO_EDICAO: "Alteração de Benefício", MARKETPLACE_BENEFICIO_EXCLUSAO: "Exclusão de Benefício",
  MARKETPLACE_CONVENIO_CRIACAO: "Criação de Convênio", MARKETPLACE_CONVENIO_EDICAO: "Alteração de Convênio", MARKETPLACE_CONVENIO_EXCLUSAO: "Exclusão de Convênio",
  MARKETPLACE_SEGURO_CRIACAO: "Criação de Seguro", MARKETPLACE_SEGURO_EDICAO: "Alteração de Seguro", MARKETPLACE_SEGURO_EXCLUSAO: "Exclusão de Seguro",
  MARKETPLACE_CURSO_CRIACAO: "Criação de Curso", MARKETPLACE_CURSO_EDICAO: "Alteração de Curso", MARKETPLACE_CURSO_EXCLUSAO: "Exclusão de Curso",
  MARKETPLACE_ASSINATURA_CRIACAO: "Criação de Assinatura", MARKETPLACE_ASSINATURA_EDICAO: "Alteração de Assinatura", MARKETPLACE_ASSINATURA_EXCLUSAO: "Exclusão de Assinatura",
  MARKETPLACE_OFERTA_CRIACAO: "Criação de Oferta", MARKETPLACE_OFERTA_EDICAO: "Alteração de Oferta", MARKETPLACE_OFERTA_EXCLUSAO: "Exclusão de Oferta",
  MARKETPLACE_PEDIDO_CRIACAO: "Criação de Pedido",
  MARKETPLACE_COMISSAO_CRIACAO: "Configuração de Comissão", MARKETPLACE_COMISSAO_PAGA: "Comissão paga", MARKETPLACE_COMISSAO_EXCLUSAO: "Exclusão de Comissão",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["MARKETPLACE_PRODUTO", "Produtos"], ["MARKETPLACE_SERVICO", "Serviços"], ["MARKETPLACE_BENEFICIO", "Clube de Benefícios"],
  ["MARKETPLACE_CONVENIO", "Convênios"], ["MARKETPLACE_SEGURO", "Seguros & Proteções"], ["MARKETPLACE_CURSO", "Cursos & Treinamentos"],
  ["MARKETPLACE_ASSINATURA", "Assinaturas"], ["MARKETPLACE_OFERTA", "Ofertas"], ["MARKETPLACE_PEDIDO", "Pedidos"], ["MARKETPLACE_COMISSAO", "Comissões"],
];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader title="Auditoria" subtitle="Histórico completo de ações realizadas no módulo Marketplace." />
      <MarketplaceTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="marketplace_catalog"
        actionLabels={ACAO_LABEL}
        moduloPorPrefixo={MODULO_POR_PREFIXO}
        defaultModuloLabel="Marketplace"
        exportFileName="auditoria-marketplace"
      />
    </div>
  );
};

export default AuditoriaPage;
