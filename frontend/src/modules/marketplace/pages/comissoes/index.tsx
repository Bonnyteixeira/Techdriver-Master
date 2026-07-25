import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, DollarSign, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import { marketplacePartnersService, MarketplacePartner } from "../../../../services/marketplace-partners.service";
import { Comissao, comissoesService } from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatTile, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = { tenantId: "", parceiroId: "", itemNome: "", percentual: 10, valorFixo: 0, valorGerado: 0 };

const ComissoesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [comissoes, setComissoes] = useState<Comissao[]>([]);
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      comissoesService.list(rede.tenantId),
      marketplacePartnersService.list({ tenantId: rede.tenantId, limit: 200 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 200, totalPages: 1 } })),
    ]).then(([c, p]) => { setComissoes(c); setParceiros(p.data); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const geradas = comissoes.reduce((acc, c) => acc + c.valorGerado, 0);
  const pagas = comissoes.filter((c) => c.status === "PAGA").reduce((acc, c) => acc + c.valorGerado, 0);
  const pendentes = comissoes.filter((c) => c.status === "PENDENTE").reduce((acc, c) => acc + c.valorGerado, 0);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.itemNome.trim()) return;
    setSalvando(true);
    const parceiro = parceiros.find((p) => p.id === form.parceiroId);
    await comissoesService.create({
      tenantId, parceiroId: parceiro?.id ?? null, parceiroNome: parceiro?.name ?? "Interno", itemNome: form.itemNome,
      percentual: Number(form.percentual) || 0, valorFixo: Number(form.valorFixo) || 0, pedidoId: null,
      valorGerado: Number(form.valorGerado) || 0, status: "PENDENTE",
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const marcarPaga = async (c: Comissao) => { await comissoesService.marcarPaga(c.id, user?.name ?? "Sistema"); carregar(); };
  const remover = async (c: Comissao) => { await comissoesService.remove(c.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Comissões"
        subtitle="Configuração de comissões por parceiro, produto e serviço."
        actions={<button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Comissão</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<DollarSign size={18} />} label="Comissões Geradas" value={loading ? "—" : fmtBRL(geradas)} accent="text-[#3C82FF]" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Comissões Pagas" value={loading ? "—" : fmtBRL(pagas)} accent="text-emerald-400" />
        <StatTile icon={<DollarSign size={18} />} label="Comissões Pendentes" value={loading ? "—" : fmtBRL(pendentes)} accent="text-amber-400" />
      </div>

      <SectionCard title="Comissões" description={`${comissoes.length} registro(s) cadastrado(s).`} helpKey="marketplace.comissoes">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Parceiro</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">Percentual</th>
                <th className="px-4 py-2.5">Valor Fixo</th>
                <th className="px-4 py-2.5">Valor Gerado</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : comissoes.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma comissão configurada.</td></tr>
              ) : comissoes.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{c.parceiroNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.itemNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.percentual}%</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtBRL(c.valorFixo)}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtBRL(c.valorGerado)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${c.status === "PAGA" ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-amber-800/40 bg-amber-500/10 text-amber-300"}`}>{c.status === "PAGA" ? "Paga" : "Pendente"}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      {c.status === "PENDENTE" && <button onClick={() => void marcarPaga(c)} title="Marcar como paga" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600"><CheckCircle2 size={13} /></button>}
                      <button onClick={() => void remover(c)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Comissão</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Parceiro</label>
              <select value={form.parceiroId} onChange={(e) => setForm({ ...form, parceiroId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="">Interno (sem parceiro)</option>
                {parceiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Produto ou Serviço</label><input value={form.itemNome} onChange={(e) => setForm({ ...form, itemNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Percentual (%)</label><input type="number" min={0} max={100} value={form.percentual} onChange={(e) => setForm({ ...form, percentual: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Valor Fixo (R$)</label><input type="number" min={0} step="0.01" value={form.valorFixo} onChange={(e) => setForm({ ...form, valorFixo: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Valor Já Gerado (R$)</label><input type="number" min={0} step="0.01" value={form.valorGerado} onChange={(e) => setForm({ ...form, valorGerado: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.itemNome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Configurar Comissão"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ComissoesPage;
