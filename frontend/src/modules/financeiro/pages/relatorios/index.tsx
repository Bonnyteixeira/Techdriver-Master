import React, { useState } from "react";
import { FileText, FileSpreadsheet, FileDown, Loader2, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail, corpoEmailTabela } from "../../../../lib/reportShare";
import { listarPagamentos } from "../../../../services/payments.service";
import { listarCorridas } from "../../../../services/corridas.service";
import { listarMotoristas } from "../../../../services/motoristas.service";
import { billingPlansService } from "../../../../services/billing-plans.service";
import { getRoyaltyConfig, getFinancialSummary } from "../../../../services/franchisees.service";
import { listarTransacoesRede, estatisticasCarteiras } from "../../../../services/wallets.service";
import { estatisticasCorridas } from "../../../../services/corridas.service";
import { gerarDiarias } from "../../../../services/financeiro-mock.service";
import { fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

interface Relatorio {
  id: string;
  titulo: string;
  descricao: string;
  gerar: (tenantId: string | undefined, tenants: { id: string; name: string }[]) => Promise<{ header: string[]; rows: (string | number)[][] }>;
}

const RELATORIOS: Relatorio[] = [
  {
    id: "receitas", titulo: "Receitas", descricao: "Pagamentos aprovados no período.",
    gerar: async (tenantId) => {
      const { data } = await listarPagamentos({ tenantId, status: "APROVADO", limit: 500 });
      return {
        header: ["Data", "Corrida", "Valor", "Taxa", "Método", "Status"],
        rows: data.map((p) => [fmtDateTime(p.createdAt), p.rideId.slice(0, 8).toUpperCase(), Number(p.amount).toFixed(2), Number(p.platformFee).toFixed(2), p.method, p.status]),
      };
    },
  },
  {
    id: "assinaturas", titulo: "Assinaturas", descricao: "Motoristas do modelo Assinatura.",
    gerar: async (tenantId) => {
      const data = (await billingPlansService.listarAssinaturas(tenantId)).filter((a) => a.billingType === "MONTHLY_SUBSCRIPTION");
      return {
        header: ["Motorista", "Plano", "Valor", "Status", "Vencimento"],
        rows: data.map((a) => [a.motoristaNome, a.planoNome, Number(a.planoValor).toFixed(2), a.status, a.expiresAt ? fmtDateTime(a.expiresAt) : "Sem vencimento"]),
      };
    },
  },
  {
    id: "diarias", titulo: "Diárias", descricao: "Histórico de diárias (dados ilustrativos — sem entidade própria no backend).",
    gerar: async (tenantId) => {
      const { data } = await listarMotoristas({ tenantId, status: "ATIVO", limit: 300 });
      const diarias = gerarDiarias(data.map((m) => ({ id: m.id, name: m.name, tenantId: m.tenantId })), 25, 14);
      return { header: ["Motorista", "Data", "Valor", "Status"], rows: diarias.map((d) => [d.motoristaNome, fmtDateTime(d.data), d.valor.toFixed(2), d.status]) };
    },
  },
  {
    id: "comissoes", titulo: "Comissões", descricao: "Comissão retida por corrida finalizada.",
    gerar: async (tenantId) => {
      const { data } = await listarCorridas({ tenantId, status: "FINALIZADA", limit: 500 });
      return {
        header: ["Corrida", "Valor Corrida", "Comissão"],
        rows: data.map((c) => [c.id.slice(0, 8).toUpperCase(), (c.valorTotal ?? 0).toFixed(2), (c.comissaoPlataforma ?? 0).toFixed(2)]),
      };
    },
  },
  {
    id: "royalties", titulo: "Royalties", descricao: "Royalties previstos por franquia no mês corrente.",
    gerar: async (tenantId, tenants) => {
      const escopo = tenantId ? [{ id: tenantId, name: "Franquia" }] : tenants;
      const linhas = await Promise.all(escopo.map(async (t) => {
        const [config, resumo] = await Promise.all([getRoyaltyConfig(t.id), getFinancialSummary(t.id)]);
        return [t.name, config ? `${config.percentual ?? 0}%` : "—", resumo.receitaBruta.toFixed(2), resumo.royaltyEstimado.toFixed(2)];
      }));
      return { header: ["Franquia", "Percentual", "Base de Cálculo", "Royalty"], rows: linhas };
    },
  },
  {
    id: "fluxo-caixa", titulo: "Fluxo de Caixa", descricao: "Movimentações financeiras da rede.",
    gerar: async (tenantId) => {
      const { data } = await listarTransacoesRede({ tenantId, limit: 500 });
      return { header: ["Data", "Descrição", "Tipo", "Valor"], rows: data.map((t) => [fmtDateTime(t.createdAt), t.description ?? "—", t.type, Number(t.amount).toFixed(2)]) };
    },
  },
  {
    id: "consolidado", titulo: "Consolidado Financeiro", descricao: "Resumo executivo com os principais indicadores da rede.",
    gerar: async (tenantId) => {
      const [corridasStats, walletStats] = await Promise.all([estatisticasCorridas(tenantId), estatisticasCarteiras(tenantId)]);
      return {
        header: ["Indicador", "Valor"],
        rows: [
          ["Receita Bruta (corridas finalizadas)", corridasStats.receitaTotal.toFixed(2)],
          ["Corridas Finalizadas", corridasStats.finalizadas],
          ["Corridas Canceladas", corridasStats.canceladas],
          ["Entradas (carteiras)", walletStats.entradas.toFixed(2)],
          ["Saídas (carteiras)", walletStats.saidas.toFixed(2)],
          ["Saldo Líquido", walletStats.saldoLiquido.toFixed(2)],
        ],
      };
    },
  },
];

const Relatorios: React.FC = () => {
  const rede = useRedeVisao();
  const [gerando, setGerando] = useState<string | null>(null);

  const exportar = async (rel: Relatorio, formato: "CSV" | "EXCEL" | "PDF" | "EMAIL") => {
    setGerando(`${rel.id}-${formato}`);
    try {
      const { header, rows } = await rel.gerar(rede.tenantId, rede.tenants);
      if (formato === "CSV") exportarCsv(rel.id, header, rows);
      else if (formato === "EXCEL") exportarExcel(rel.id, header, rows);
      else if (formato === "PDF") await exportarPdf(rel.id, rel.titulo, header, rows);
      else compartilharRelatorioPorEmail(rel.titulo, corpoEmailTabela(rel.titulo, header, rows));
    } finally {
      setGerando(null);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Relatórios"
        subtitle="Exportação de relatórios financeiros em PDF, Excel ou CSV."
        actions={<button onClick={imprimirRelatorio} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700"><Printer size={13} /> Imprimir</button>}
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {RELATORIOS.map((rel) => (
          <SectionCard key={rel.id} title={rel.titulo} description={rel.descricao}>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => void exportar(rel, "PDF")} disabled={gerando !== null} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">
                {gerando === `${rel.id}-PDF` ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />} PDF
              </button>
              <button onClick={() => void exportar(rel, "EXCEL")} disabled={gerando !== null} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">
                {gerando === `${rel.id}-EXCEL` ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />} Excel
              </button>
              <button onClick={() => void exportar(rel, "CSV")} disabled={gerando !== null} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">
                {gerando === `${rel.id}-CSV` ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />} CSV
              </button>
              <button onClick={() => void exportar(rel, "EMAIL")} disabled={gerando !== null} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">
                {gerando === `${rel.id}-EMAIL` ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} E-mail
              </button>
            </div>
          </SectionCard>
        ))}
      </div>
    </div>
  );
};

export default Relatorios;
