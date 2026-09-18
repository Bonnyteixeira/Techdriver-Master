import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import { marketplacePartnersService, MarketplacePartner } from "../../../../services/marketplace-partners.service";
import {
  FormaPagamento, Pedido, pedidosService, Produto, produtosService, Servico, servicosService, StatusPedido,
  STATUS_PEDIDO, TipoItemPedido,
} from "../../../../services/marketplace-mock.service";
import { exportarCsv, MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusPedidoBadge, TenantSelectField } from "../../components/shared";

const FORMAS_PAGAMENTO: { value: FormaPagamento; label: string }[] = [
  { value: "PIX", label: "PIX" }, { value: "CARTAO_CREDITO", label: "Cartão de Crédito" }, { value: "CARTAO_DEBITO", label: "Cartão de Débito" },
  { value: "SALDO_CARTEIRA", label: "Saldo em Carteira" }, { value: "BOLETO", label: "Boleto" },
];

const FORM_VAZIO = {
  tenantId: "", clienteNome: "", tipoItem: "PRODUTO" as TipoItemPedido, itemId: "", comissaoPercentual: 0,
  parceiroId: "", formaPagamento: "PIX" as FormaPagamento, status: "PENDENTE" as StatusPedido,
};

const PedidosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<StatusPedido | "">("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      pedidosService.list(rede.tenantId), produtosService.list(rede.tenantId), servicosService.list(rede.tenantId),
      marketplacePartnersService.list({ tenantId: rede.tenantId, limit: 200 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 200, totalPages: 1 } })),
    ]).then(([ped, prod, serv, parc]) => { setPedidos(ped); setProdutos(prod); setServicos(serv); setParceiros(parc.data); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroStatus ? pedidos.filter((p) => p.status === filtroStatus) : pedidos, [pedidos, filtroStatus]);
  const opcoesItem = form.tipoItem === "PRODUTO" ? produtos.map((p) => ({ id: p.id, nome: p.nome, preco: p.preco })) : servicos.map((s) => ({ id: s.id, nome: s.nome, preco: s.valor }));

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const item = opcoesItem.find((i) => i.id === form.itemId);
    if (!tenantId || !form.clienteNome.trim() || !item) return;
    setSalvando(true);
    const parceiro = parceiros.find((p) => p.id === form.parceiroId);
    await pedidosService.create({
      tenantId, clienteNome: form.clienteNome, tipoItem: form.tipoItem, itemId: item.id, itemNome: item.nome, valor: item.preco,
      comissaoPercentual: Number(form.comissaoPercentual) || 0, parceiroId: parceiro?.id ?? null, parceiroNome: parceiro?.name ?? null,
      formaPagamento: form.formaPagamento, status: "PENDENTE",
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusPedido) => {
    await pedidosService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
  };

  const exportar = () => {
    const header = ["Pedido", "Cliente", "Item", "Valor", "Forma de Pagamento", "Status", "Data"];
    const rows = filtrados.map((p) => [p.numero, p.clienteNome, p.itemNome, fmtBRL(p.valor), p.formaPagamento, p.status, fmtDateTime(p.createdAt)]);
    exportarCsv("pedidos-marketplace", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Pedidos"
        subtitle="Controle completo das vendas realizadas no Marketplace."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Pedido</button>
          </>
        }
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusPedido | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_PEDIDO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Pedidos" description={`${filtrados.length} pedido(s) encontrado(s).`} accent="#3C82FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Pedido</th>
                <th className="px-4 py-2.5">Cliente</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Pagamento</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Data</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum pedido registrado.</td></tr>
              ) : filtrados.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{p.numero}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-200">{p.clienteNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.itemNome}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtBRL(p.valor)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{FORMAS_PAGAMENTO.find((f) => f.value === p.formaPagamento)?.label}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2">
                      <StatusPedidoBadge status={p.status} />
                      <select value={p.status} onChange={(e) => void mudarStatus(p.id, e.target.value as StatusPedido)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500">
                        {STATUS_PEDIDO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Pedido</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Cliente</label><input value={form.clienteNome} onChange={(e) => setForm({ ...form, clienteNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipoItem} onChange={(e) => setForm({ ...form, tipoItem: e.target.value as TipoItemPedido, itemId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="PRODUTO">Produto</option>
                <option value="SERVICO">Serviço</option>
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{form.tipoItem === "PRODUTO" ? "Produto" : "Serviço"}</label>
              <select value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {opcoesItem.map((i) => <option key={i.id} value={i.id}>{i.nome} — {fmtBRL(i.preco)}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Parceiro (opcional)</label>
              <select value={form.parceiroId} onChange={(e) => setForm({ ...form, parceiroId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="">Nenhum</option>
                {parceiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Comissão (%)</label>
              <input type="number" min={0} max={100} value={form.comissaoPercentual} onChange={(e) => setForm({ ...form, comissaoPercentual: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Forma de Pagamento</label>
              <select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value as FormaPagamento })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                {FORMAS_PAGAMENTO.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.clienteNome.trim() || !form.itemId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar Pedido"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PedidosPage;
