import React, { useEffect, useMemo, useState } from "react";
import { Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { marketplacePartnersService, MarketplacePartner } from "../../../../services/marketplace-partners.service";
import {
  Assinatura, assinaturasService, Beneficio, beneficiosService, Comissao, comissoesService, Convenio, conveniosService,
  Pedido, pedidosService, Produto, produtosService, Servico, servicosService,
} from "../../../../services/marketplace-mock.service";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatTile } from "../../components/shared";

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [beneficios, setBeneficios] = useState<Beneficio[]>([]);
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [comissoes, setComissoes] = useState<Comissao[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      pedidosService.list(rede.tenantId), produtosService.list(rede.tenantId), servicosService.list(rede.tenantId),
      marketplacePartnersService.list({ tenantId: rede.tenantId, limit: 200 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 200, totalPages: 1 } })),
      beneficiosService.list(rede.tenantId), conveniosService.list(rede.tenantId), assinaturasService.list(rede.tenantId), comissoesService.list(rede.tenantId),
    ]).then(([ped, prod, serv, parc, benef, conv, assin, com]) => {
      setPedidos(ped); setProdutos(prod); setServicos(serv); setParceiros(parc.data); setBeneficios(benef); setConvenios(conv); setAssinaturas(assin); setComissoes(com);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const concluidos = useMemo(() => pedidos.filter((p) => p.status === "CONCLUIDO" || p.status === "PAGO"), [pedidos]);
  const faturamento = concluidos.reduce((acc, p) => acc + p.valor, 0);
  const custoTotal = concluidos.reduce((acc, p) => {
    const produto = produtos.find((prod) => prod.id === p.itemId);
    return acc + (produto ? produto.valorCusto : 0);
  }, 0);
  const margem = faturamento > 0 ? ((faturamento - custoTotal) / faturamento) * 100 : null;
  const totalComissoes = comissoes.reduce((acc, c) => acc + c.valorGerado, 0);
  const rentabilidade = faturamento > 0 ? ((faturamento - custoTotal - totalComissoes) / faturamento) * 100 : null;
  const conversao = pedidos.length > 0 ? (concluidos.length / pedidos.length) * 100 : null;

  const graficoVendas: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    concluidos.forEach((p) => {
      const chave = new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + p.valor);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [concluidos]);

  const rankingParceiros = useMemo(() => {
    const contagem = new Map<string, number>();
    concluidos.filter((p) => p.parceiroNome).forEach((p) => contagem.set(p.parceiroNome!, (contagem.get(p.parceiroNome!) ?? 0) + p.valor));
    return Array.from(contagem.entries()).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total).slice(0, 10);
  }, [concluidos]);

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Marketplace",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Vendas Concluídas: ${concluidos.length}`,
      `Pedidos: ${pedidos.length}`,
      `Conversão: ${conversao != null ? `${conversao.toFixed(1)}%` : "—"}`,
      `Faturamento: ${fmtBRL(faturamento)}`,
      `Comissões: ${fmtBRL(totalComissoes)}`,
      `Receita Líquida: ${fmtBRL(faturamento - totalComissoes)}`,
      `Margem: ${margem != null ? `${margem.toFixed(1)}%` : "—"}`,
      `Rentabilidade: ${rentabilidade != null ? `${rentabilidade.toFixed(1)}%` : "—"}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Marketplace", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Relatórios"
        subtitle="Indicadores comerciais, financeiros e operacionais do Marketplace."
        actions={(
          <>
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Comerciais</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<span />} label="Vendas Concluídas" value={loading ? "—" : concluidos.length} accent="text-[#3C82FF]" />
        <StatTile icon={<span />} label="Pedidos" value={loading ? "—" : pedidos.length} accent="text-neutral-300" />
        <StatTile icon={<span />} label="Conversão" value={loading ? "—" : conversao != null ? `${conversao.toFixed(1)}%` : "—"} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Produtos" value={loading ? "—" : produtos.length} accent="text-amber-400" />
        <StatTile icon={<span />} label="Serviços" value={loading ? "—" : servicos.length} accent="text-sky-400" />
      </div>
      <SectionCard title="Vendas ao Longo do Tempo">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoVendas} />}</SectionCard>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Financeiros</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<span />} label="Faturamento" value={loading ? "—" : fmtBRL(faturamento)} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Comissões" value={loading ? "—" : fmtBRL(totalComissoes)} accent="text-amber-400" />
        <StatTile icon={<span />} label="Receita Líquida" value={loading ? "—" : fmtBRL(faturamento - totalComissoes)} accent="text-[#3C82FF]" />
        <StatTile icon={<span />} label="Margem" value={loading ? "—" : margem != null ? `${margem.toFixed(1)}%` : "—"} accent="text-purple-400" />
        <StatTile icon={<span />} label="Rentabilidade" value={loading ? "—" : rentabilidade != null ? `${rentabilidade.toFixed(1)}%` : "—"} accent="text-emerald-400" />
      </div>
      <SectionCard title="Ranking de Parceiros por Receita">
        <div className="space-y-1.5">
          {rankingParceiros.map((r, idx) => (
            <div key={r.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
              <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
              <span className="font-semibold text-white">{fmtBRL(r.total)}</span>
            </div>
          ))}
          {rankingParceiros.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
        </div>
      </SectionCard>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Operacionais</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<span />} label="Benefícios Ativos" value={loading ? "—" : beneficios.filter((b) => b.status === "ATIVO").length} accent="text-amber-400" />
        <StatTile icon={<span />} label="Convênios Ativos" value={loading ? "—" : convenios.filter((c) => c.status === "ATIVO").length} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Assinaturas Ativas" value={loading ? "—" : assinaturas.filter((a) => a.status === "ATIVO").length} accent="text-purple-400" />
        <StatTile icon={<span />} label="Parceiros" value={loading ? "—" : parceiros.length} accent="text-[#3C82FF]" />
      </div>
    </div>
  );
};

export default RelatoriosPage;
