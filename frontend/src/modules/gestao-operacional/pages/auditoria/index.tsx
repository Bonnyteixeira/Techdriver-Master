import React from "react";
import AuditoriaConsolidada from "../../../../components/auditoria/AuditoriaConsolidada";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav } from "../../components/shared";

const ACAO_LABEL: Record<string, string> = {
  WITHDRAWAL_SOLICITADO: "Saque solicitado",
  WITHDRAWAL_APROVADO: "Saque aprovado",
  WITHDRAWAL_REJEITADO: "Saque rejeitado",
  WITHDRAWAL_PAGO: "Saque pago",
  WALLET_AJUSTE: "Ajuste manual de saldo",
  WALLET_BLOQUEIO: "Bloqueio de saldo",
  WALLET_LIBERACAO: "Liberação de saldo",
  WALLET_WITHDRAW: "Saque (fluxo legado)",
};
const labelDaAcao = (action: string): string => ACAO_LABEL[action] ?? action;

const AuditoriaOperacionalPage: React.FC = () => {
  const rede = useRedeVisao();
  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Auditoria Operacional" subtitle="Rastreabilidade completa de saques, ajustes e bloqueios de saldo." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="withdrawal_requests"
        actionLabels={labelDaAcao}
        defaultModuloLabel="Saques"
        exportFileName="auditoria-saques"
        emptyMessage="Nenhum evento de auditoria de saques registrado ainda."
        accent="#FBBF24"
      />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="wallet_transactions"
        actionLabels={labelDaAcao}
        defaultModuloLabel="Carteiras"
        exportFileName="auditoria-carteiras-transacoes"
        emptyMessage="Nenhum evento de auditoria de transações de carteira registrado ainda."
        accent="#0055FF"
      />
      <AuditoriaConsolidada
        tenantId={rede.tenantId}
        resource="wallets"
        actionLabels={labelDaAcao}
        defaultModuloLabel="Carteiras (bloqueio/liberação)"
        exportFileName="auditoria-carteiras-bloqueios"
        emptyMessage="Nenhum bloqueio ou liberação de saldo registrado ainda."
        accent="#C084FC"
      />
    </div>
  );
};

export default AuditoriaOperacionalPage;
