import React, { useEffect, useMemo, useState } from "react";
import {
  Package, Wrench, Handshake, Gift, FileCheck2, ShoppingCart, DollarSign, Percent, Repeat, TrendingUp, Sparkles,
  LayoutGrid, List as ListIcon,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { marketplacePartnersService, MarketplacePartner } from "../../../services/marketplace-partners.service";
import {
  Assinatura, assinaturasService, Beneficio, beneficiosService, Comissao, comissoesService, Convenio, conveniosService,
  Oferta, ofertasService, Pedido, pedidosService, Produto, produtosService, Servico, servicosService,
} from "../../../services/marketplace-mock.service";
import { analisarMarketplace } from "../engine/rules";
import { InsightMarketplace } from "../engine/types";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import MarketplaceBarChart from "../components/MarketplaceBarChart";
import { fmtBRL } from "../../../lib/utils";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatTile } from "../components/shared";

const PRIORIDADE_COR: Record<InsightMarketplace["prioridade"], string> = {
  ALTA: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  MEDIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  BAIXA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};

function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const MarketplaceDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [beneficios, setBeneficios] = useState<Beneficio[]>([]);
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [comissoes, setComissoes] = useState<Comissao[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [visaoInsights, setVisaoInsights] = useState<"cards" | "lista">("cards");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      produtosService.list(rede.tenantId),
      servicosService.list(rede.tenantId),
      marketplacePartnersService.list({ tenantId: rede.tenantId, limit: 200 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 200, totalPages: 1 } })),
      beneficiosService.list(rede.tenantId),
      conveniosService.list(rede.tenantId),
      assinaturasService.list(rede.tenantId),
      ofertasService.list(rede.tenantId),
      pedidosService.list(rede.tenantId),
      comissoesService.list(rede.tenantId),
      rede.isMaster ? listarTenants() : Promise.resolve([]),
    ]).then(([prod, serv, parc, benef, conv, assin, ofer, ped, com, tn]) => {
      setProdutos(prod); setServicos(serv); setParceiros(parc.data); setBeneficios(benef); setConvenios(conv);
      setAssinaturas(assin); setOfertas(ofer); setPedidos(ped); setComissoes(com); setTenants(tn);
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const categorias = useMemo(() => Array.from(new Set(produtos.map((p) => p.categoria))).sort(), [produtos]);
  const produtosFiltrados = useMemo(() => categoriaFiltro ? produtos.filter((p) => p.categoria === categoriaFiltro) : produtos, [produtos, categoriaFiltro]);

  const produtosAtivos = produtosFiltrados.filter((p) => p.status === "ATIVO").length;
  const servicosAtivos = servicos.filter((s) => s.status === "ATIVO").length;
  const parceirosAtivos = parceiros.filter((p) => p.status === "ATIVO").length;
  const beneficiosAtivos = beneficios.filter((b) => b.status === "ATIVO").length;
  const conveniosAtivos = convenios.filter((c) => c.status === "ATIVO").length;
  const pedidosNoMes = pedidos.filter((p) => isEsteMes(p.createdAt)).length;
  const faturamento = pedidos.filter((p) => p.status === "CONCLUIDO" || p.status === "PAGO").reduce((acc, p) => acc + p.valor, 0);
  const totalComissoes = comissoes.reduce((acc, c) => acc + c.valorGerado, 0);
  const assinaturasAtivas = assinaturas.filter((a) => a.status === "ATIVO").reduce((acc, a) => acc + a.assinantesAtivos, 0);
  const conversoes = pedidos.length > 0 ? (pedidos.filter((p) => p.status === "CONCLUIDO" || p.status === "PAGO").length / pedidos.length) * 100 : null;

  const insights = useMemo(() => analisarMarketplace({ pedidos, produtos, servicos, ofertas }), [pedidos, produtos, servicos, ofertas]);

  const graficoVendasCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    pedidos.filter((p) => p.tipoItem === "PRODUTO").forEach((p) => {
      const categoria = produtos.find((prod) => prod.id === p.itemId)?.categoria ?? "Outros";
      contagem.set(categoria, (contagem.get(categoria) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [pedidos, produtos]);

  const graficoReceitaFranquia: BarDatum[] = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomes = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    pedidos.filter((p) => p.status === "CONCLUIDO" || p.status === "PAGO").forEach((p) => {
      const nome = nomes.get(p.tenantId) ?? p.tenantId;
      contagem.set(nome, (contagem.get(nome) ?? 0) + p.valor);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [pedidos, tenants, rede.isMaster]);

  const graficoReceitaCidade: BarDatum[] = useMemo(() => {
    const cidadePorParceiro = new Map(parceiros.map((p) => [p.id, p.cidade || "Não informada"]));
    const contagem = new Map<string, number>();
    pedidos.filter((p) => (p.status === "CONCLUIDO" || p.status === "PAGO") && p.parceiroId).forEach((p) => {
      const cidade = cidadePorParceiro.get(p.parceiroId!) ?? "Não informada";
      contagem.set(cidade, (contagem.get(cidade) ?? 0) + p.valor);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [pedidos, parceiros]);

  const graficoReceitaParceiro: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    pedidos.filter((p) => (p.status === "CONCLUIDO" || p.status === "PAGO") && p.parceiroNome).forEach((p) => {
      contagem.set(p.parceiroNome!, (contagem.get(p.parceiroNome!) ?? 0) + p.valor);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#F59E0B" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [pedidos]);

  const graficoProdutosVendidos: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    pedidos.filter((p) => p.tipoItem === "PRODUTO").forEach((p) => contagem.set(p.itemNome, (contagem.get(p.itemNome) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [pedidos]);

  const graficoBeneficiosUtilizados: BarDatum[] = useMemo(
    () => beneficios.filter((b) => b.status === "ATIVO").map((b) => ({ label: b.nome, value: b.percentualDesconto, color: "#22C55E" })).sort((a, b) => b.value - a.value).slice(0, 8),
    [beneficios]
  );

  const graficoConversoes: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    pedidos.forEach((p) => {
      const chave = new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#3C82FF" })).slice(-12);
  }, [pedidos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader title="Dashboard" subtitle="Painel executivo do Marketplace TechDriver." />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Package size={18} />} label="Produtos Ativos" value={loading ? "—" : produtosAtivos} accent="#3C82FF" />
        <StatTile icon={<Wrench size={18} />} label="Serviços Ativos" value={loading ? "—" : servicosAtivos} accent="#38BDF8" />
        <StatTile icon={<Handshake size={18} />} label="Parceiros Ativos" value={loading ? "—" : parceirosAtivos} accent="#C084FC" />
        <StatTile icon={<Gift size={18} />} label="Benefícios Ativos" value={loading ? "—" : beneficiosAtivos} accent="#FBBF24" />
        <StatTile icon={<FileCheck2 size={18} />} label="Convênios Ativos" value={loading ? "—" : conveniosAtivos} accent="#34D399" />
        <StatTile icon={<ShoppingCart size={18} />} label="Pedidos no Mês" value={loading ? "—" : pedidosNoMes} accent="#3C82FF" />
        <StatTile icon={<DollarSign size={18} />} label="Faturamento" value={loading ? "—" : fmtBRL(faturamento)} accent="#34D399" />
        <StatTile icon={<Percent size={18} />} label="Comissões" value={loading ? "—" : fmtBRL(totalComissoes)} accent="#FBBF24" />
        <StatTile icon={<Repeat size={18} />} label="Assinaturas Ativas" value={loading ? "—" : assinaturasAtivas} accent="#C084FC" />
        <StatTile icon={<TrendingUp size={18} />} label="Conversões" value={loading ? "—" : conversoes != null ? `${conversoes.toFixed(1)}%` : "—"} accent="#3C82FF" />
      </div>

      {insights.length > 0 && (
        <SectionCard
          title="Inteligência Comercial"
          description="Recomendações geradas automaticamente a partir dos dados do módulo (motor analítico — sem chatbot)."
          accent="#C084FC"
          actions={(
            <div className="flex overflow-hidden rounded-lg border border-neutral-700">
              <button
                onClick={() => setVisaoInsights("cards")}
                title="Ver como cards"
                aria-pressed={visaoInsights === "cards"}
                className={`px-2 py-1.5 transition ${visaoInsights === "cards" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                onClick={() => setVisaoInsights("lista")}
                title="Ver como lista"
                aria-pressed={visaoInsights === "lista"}
                className={`px-2 py-1.5 transition ${visaoInsights === "lista" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <ListIcon size={15} />
              </button>
            </div>
          )}
        >
          {visaoInsights === "cards" ? (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {insights.slice(0, 9).map((ins) => (
                <div key={ins.id} className={`rounded-lg border p-3 ${PRIORIDADE_COR[ins.prioridade]}`}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"><Sparkles size={12} /> {ins.prioridade}</div>
                  <p className="mt-1 text-sm font-semibold text-white">{ins.titulo}</p>
                  <p className="mt-0.5 text-xs text-neutral-300">{ins.descricao}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {insights.slice(0, 9).map((ins) => (
                <div key={ins.id} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${PRIORIDADE_COR[ins.prioridade]}`}>
                  <Sparkles size={14} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="truncate text-sm font-semibold text-white">{ins.titulo}</p>
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide">{ins.prioridade}</span>
                    </div>
                    <p className="text-xs text-neutral-300">{ins.descricao}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Vendas por Categoria" accent="#0055FF">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoVendasCategoria} formatValue={(v) => `${v}`} />}</SectionCard>
        {rede.isMaster ? (
          <SectionCard title="Receita por Franquia" accent="#A855F7">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoReceitaFranquia} />}</SectionCard>
        ) : (
          <SectionCard title="Receita por Cidade" accent="#00C896">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoReceitaCidade} />}</SectionCard>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {rede.isMaster && <SectionCard title="Receita por Cidade" accent="#00C896">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoReceitaCidade} />}</SectionCard>}
        <SectionCard title="Receita por Parceiro" accent="#F59E0B">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoReceitaParceiro} />}</SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Produtos Mais Vendidos" accent="#0055FF">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoProdutosVendidos} formatValue={(v) => `${v} vendas`} />}</SectionCard>
        <SectionCard title="Benefícios Mais Utilizados" description="Ranking por percentual de desconto oferecido." accent="#22C55E">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoBeneficiosUtilizados} formatValue={(v) => `${v}%`} />}</SectionCard>
      </div>
      <SectionCard title="Conversões" accent="#3C82FF">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MarketplaceBarChart data={graficoConversoes} formatValue={(v) => `${v} pedidos`} />}</SectionCard>
    </div>
  );
};

export default MarketplaceDashboard;
