import React from "react";
import { Landmark, Receipt, Wallet, CreditCard, Car } from "lucide-react";
import { fmtBRL } from "../../../lib/utils";
import type { ResumoFinanceiroData } from "../../../services/dashboard-corporativo.service";
import { StatCardGrande } from "./shared";

/**
 * Cards do "Resumo Financeiro" — usam o StatCardGrande compartilhado (mesmo
 * efeito visual dos demais cards do painel); aqui só a configuração de
 * ícone/rótulo/acento por indicador.
 */
type Card = { label: string; icon: React.ReactNode; accent: string; get: (d: ResumoFinanceiroData) => number; helpKey?: string };

const CARDS: Card[] = [
  { label: "Receita do Mês", icon: <Landmark size={16} />, accent: "#22C55E", get: (d) => d.receitaMes },
  { label: "Receita Ontem", icon: <Receipt size={16} />, accent: "#0055FF", get: (d) => d.receitaOntem },
  { label: "Receita Hoje", icon: <Wallet size={16} />, accent: "#3C82FF", get: (d) => d.receitaHoje },
  { label: "Ticket Médio", icon: <CreditCard size={16} />, accent: "#A855F7", get: (d) => d.ticketMedio, helpKey: "dashboard_corporativo.ticket_medio" },
  { label: "Receita por Corrida", icon: <Car size={16} />, accent: "#F59E0B", get: (d) => d.receitaPorCorrida },
];

const ResumoFinanceiro: React.FC<{ dados: ResumoFinanceiroData | null }> = ({ dados }) => (
  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
    {CARDS.map((c) => (
      <StatCardGrande
        key={c.label}
        icon={c.icon}
        label={c.label}
        accent={c.accent}
        helpKey={c.helpKey}
        value={dados ? fmtBRL(c.get(dados)) : "—"}
      />
    ))}
  </div>
);

export default ResumoFinanceiro;
