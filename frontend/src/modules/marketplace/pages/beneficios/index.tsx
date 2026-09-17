import React, { useEffect, useState } from "react";
import { Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { marketplacePartnersService, MarketplacePartner } from "../../../../services/marketplace-partners.service";
import { Beneficio, beneficiosService, PublicoBeneficio, PUBLICOS_BENEFICIO, StatusItem } from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", nome: "", parceiroId: "", descricao: "", percentualDesconto: 10, publico: [] as PublicoBeneficio[],
  regras: "", validade: new Date(new Date().setMonth(new Date().getMonth() + 12)).toISOString().slice(0, 10), status: "ATIVO" as StatusItem,
};

const BeneficiosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [beneficios, setBeneficios] = useState<Beneficio[]>([]);
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Beneficio | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      beneficiosService.list(rede.tenantId),
      marketplacePartnersService.list({ tenantId: rede.tenantId, limit: 200 }).catch(() => ({ data: [], meta: { total: 0, page: 1, limit: 200, totalPages: 1 } })),
    ]).then(([b, p]) => { setBeneficios(b); setParceiros(p.data); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", parceiroId: parceiros[0]?.id ?? "" }); setModalAberto(true); };
  const abrirEdicao = (b: Beneficio) => {
    setEditando(b);
    setForm({ tenantId: b.tenantId, nome: b.nome, parceiroId: b.parceiroId, descricao: b.descricao, percentualDesconto: b.percentualDesconto, publico: b.publico, regras: b.regras, validade: b.validade.slice(0, 10), status: b.status });
    setModalAberto(true);
  };

  const togglePublico = (p: PublicoBeneficio) => setForm((f) => ({ ...f, publico: f.publico.includes(p) ? f.publico.filter((x) => x !== p) : [...f.publico, p] }));

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim() || !form.parceiroId) return;
    setSalvando(true);
    const parceiro = parceiros.find((p) => p.id === form.parceiroId);
    const payload = {
      tenantId, nome: form.nome, parceiroId: form.parceiroId, parceiroNome: parceiro?.name ?? "—", descricao: form.descricao,
      percentualDesconto: Number(form.percentualDesconto) || 0, publico: form.publico, regras: form.regras, validade: form.validade, status: form.status,
    };
    if (editando) await beneficiosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await beneficiosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (b: Beneficio) => { await beneficiosService.remove(b.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Clube de Benefícios"
        subtitle="Benefícios exclusivos para motoristas, passageiros, funcionários e franqueados."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Benefício</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <SectionCard title="Benefícios" description={`${beneficios.length} benefício(s) cadastrado(s).`} accent="#FBBF24">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : beneficios.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum benefício cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {beneficios.map((b) => (
              <div key={b.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gift size={16} className="text-amber-400" />
                    <p className="font-semibold text-white">{b.nome}</p>
                  </div>
                  <span className="text-sm font-bold text-emerald-400">{b.percentualDesconto}%</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{b.parceiroNome}</p>
                <p className="mt-2 text-xs text-neutral-400">{b.descricao}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {b.publico.map((p) => <span key={p} className="rounded-full border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-400">{PUBLICOS_BENEFICIO.find((x) => x.value === p)?.label}</span>)}
                </div>
                <p className="mt-2 text-xs text-neutral-600">Válido até {new Date(b.validade).toLocaleDateString("pt-BR")}</p>
                <div className="mt-3 flex items-center justify-between">
                  <StatusItemBadge status={b.status} />
                  <div className="flex gap-1.5">
                    <button onClick={() => abrirEdicao(b)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><Pencil size={13} /></button>
                    <button onClick={() => void remover(b)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={13} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Benefício" : "Novo Benefício"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Parceiro</label>
              <select value={form.parceiroId} onChange={(e) => setForm({ ...form, parceiroId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {parceiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Percentual de Desconto</label>
              <input type="number" min={0} max={100} value={form.percentualDesconto} onChange={(e) => setForm({ ...form, percentualDesconto: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Regras</label>
              <textarea rows={2} value={form.regras} onChange={(e) => setForm({ ...form, regras: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Validade</label>
              <input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Público</label>
              <div className="flex flex-wrap gap-2">
                {PUBLICOS_BENEFICIO.map((p) => (
                  <button key={p.value} type="button" onClick={() => togglePublico(p.value)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${form.publico.includes(p.value) ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{p.label}</button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.parceiroId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Benefício"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BeneficiosPage;
