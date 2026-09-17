import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import {
  Oferta, ofertasService, Produto, produtosService, Servico, servicosService, StatusItem,
  TipoAlvoOferta, TipoDescontoOferta, TipoDisponibilidade,
} from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", nome: "", descricao: "", tipoAlvo: "PRODUTO" as TipoAlvoOferta, itemId: "", tipoDesconto: "PERCENTUAL" as TipoDescontoOferta,
  desconto: 10, validade: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().slice(0, 10), quantidade: "",
  disponibilidadeTipo: "TODA_REDE" as TipoDisponibilidade, disponibilidadeValor: "", status: "ATIVO" as StatusItem,
};

const OfertasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Oferta | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([ofertasService.list(rede.tenantId), produtosService.list(rede.tenantId), servicosService.list(rede.tenantId)])
      .then(([o, p, s]) => { setOfertas(o); setProdutos(p); setServicos(s); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const opcoesItem = form.tipoAlvo === "PRODUTO" ? produtos.map((p) => ({ id: p.id, nome: p.nome })) : servicos.map((s) => ({ id: s.id, nome: s.nome }));

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (o: Oferta) => {
    setEditando(o);
    setForm({
      tenantId: o.tenantId, nome: o.nome, descricao: o.descricao, tipoAlvo: o.tipoAlvo, itemId: o.itemId, tipoDesconto: o.tipoDesconto,
      desconto: o.desconto, validade: o.validade.slice(0, 10), quantidade: o.quantidade?.toString() ?? "",
      disponibilidadeTipo: o.disponibilidade.tipo, disponibilidadeValor: o.disponibilidade.valor, status: o.status,
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const item = opcoesItem.find((i) => i.id === form.itemId);
    if (!tenantId || !form.nome.trim() || !item) return;
    setSalvando(true);
    const payload = {
      tenantId, nome: form.nome, descricao: form.descricao, tipoAlvo: form.tipoAlvo, itemId: item.id, itemNome: item.nome,
      tipoDesconto: form.tipoDesconto, desconto: Number(form.desconto) || 0, validade: form.validade,
      quantidade: form.quantidade ? Number(form.quantidade) : null,
      disponibilidade: { tipo: form.disponibilidadeTipo, valor: form.disponibilidadeValor }, status: form.status,
    };
    if (editando) await ofertasService.update(editando.id, payload, user?.name ?? "Sistema");
    else await ofertasService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (o: Oferta) => { await ofertasService.remove(o.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Ofertas"
        subtitle="Promoções com desconto sobre produtos e serviços do Marketplace."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Oferta</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <SectionCard title="Ofertas" description={`${ofertas.length} oferta(s) cadastrada(s).`} accent="#A855F7">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Oferta</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">Desconto</th>
                <th className="px-4 py-2.5">Validade</th>
                <th className="px-4 py-2.5">Uso</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : ofertas.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma oferta cadastrada.</td></tr>
              ) : ofertas.map((o) => (
                <tr key={o.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white"><Tag size={13} className="mr-1 inline text-amber-400" />{o.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{o.itemNome}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{o.tipoDesconto === "PERCENTUAL" ? `${o.desconto}%` : `R$ ${o.desconto.toFixed(2)}`}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(o.validade).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{o.quantidadeUsada}{o.quantidade != null ? ` / ${o.quantidade}` : ""}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusItemBadge status={o.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => abrirEdicao(o)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(o)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Oferta" : "Nova Oferta"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Nome da Oferta</label><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Descrição</label><textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Aplicar em</label>
              <select value={form.tipoAlvo} onChange={(e) => setForm({ ...form, tipoAlvo: e.target.value as TipoAlvoOferta, itemId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="PRODUTO">Produto</option>
                <option value="SERVICO">Serviço</option>
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{form.tipoAlvo === "PRODUTO" ? "Produto" : "Serviço"}</label>
              <select value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {opcoesItem.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Desconto</label>
              <select value={form.tipoDesconto} onChange={(e) => setForm({ ...form, tipoDesconto: e.target.value as TipoDescontoOferta })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="PERCENTUAL">Percentual (%)</option>
                <option value="VALOR_FIXO">Valor Fixo (R$)</option>
              </select>
            </div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Desconto</label><input type="number" min={0} step="0.01" value={form.desconto} onChange={(e) => setForm({ ...form, desconto: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Validade</label><input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Quantidade Disponível</label><input type="number" min={0} placeholder="Ilimitada" value={form.quantidade} onChange={(e) => setForm({ ...form, quantidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Disponibilidade</label>
              <select value={form.disponibilidadeTipo} onChange={(e) => setForm({ ...form, disponibilidadeTipo: e.target.value as TipoDisponibilidade, disponibilidadeValor: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="TODA_REDE">Toda Rede</option>
                <option value="FRANQUIA">Franquia</option>
                <option value="CIDADE">Cidade</option>
              </select>
            </div>
            {form.disponibilidadeTipo !== "TODA_REDE" && (
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{form.disponibilidadeTipo === "FRANQUIA" ? "Tenant ID da Franquia" : "Cidade"}</label>
                <input value={form.disponibilidadeValor} onChange={(e) => setForm({ ...form, disponibilidadeValor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
              </div>
            )}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.itemId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Oferta"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OfertasPage;
