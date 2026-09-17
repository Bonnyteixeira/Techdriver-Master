import React, { useEffect, useState } from "react";
import { CreditCard, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import { Assinatura, assinaturasService, Periodicidade, StatusItem } from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const PERIODICIDADES: { value: Periodicidade; label: string }[] = [
  { value: "MENSAL", label: "Mensal" }, { value: "TRIMESTRAL", label: "Trimestral" }, { value: "ANUAL", label: "Anual" },
];

const NOMES_SUGERIDOS = ["Clube Motorista", "Clube Premium", "Clube Empresarial", "Clube Parceiros"];

const FORM_VAZIO = { tenantId: "", nome: NOMES_SUGERIDOS[0], descricao: "", valor: 0, periodicidade: "MENSAL" as Periodicidade, beneficios: "", status: "ATIVO" as StatusItem };

const AssinaturasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Assinatura | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    assinaturasService.list(rede.tenantId).then(setAssinaturas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (a: Assinatura) => {
    setEditando(a);
    setForm({ tenantId: a.tenantId, nome: a.nome, descricao: a.descricao, valor: a.valor, periodicidade: a.periodicidade, beneficios: a.beneficios.join("\n"), status: a.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    const payload = { tenantId, nome: form.nome, descricao: form.descricao, valor: Number(form.valor) || 0, periodicidade: form.periodicidade, beneficios: form.beneficios.split("\n").map((s) => s.trim()).filter(Boolean), status: form.status };
    if (editando) await assinaturasService.update(editando.id, payload, user?.name ?? "Sistema");
    else await assinaturasService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (a: Assinatura) => { await assinaturasService.remove(a.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Assinaturas"
        subtitle="Planos recorrentes vendidos no Marketplace (Clube Motorista, Premium, Empresarial, Parceiros)."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Assinatura</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <SectionCard title="Planos" description={`${assinaturas.length} plano(s) cadastrado(s).`} accent="#C084FC">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : assinaturas.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum plano cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {assinaturas.map((a) => (
              <div key={a.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard size={16} className="text-emerald-400" />
                    <p className="font-semibold text-white">{a.nome}</p>
                  </div>
                  <StatusItemBadge status={a.status} />
                </div>
                <p className="mt-1 text-lg font-bold text-emerald-400">{fmtBRL(a.valor)}<span className="text-xs font-normal text-neutral-500"> / {PERIODICIDADES.find((p) => p.value === a.periodicidade)?.label.toLowerCase()}</span></p>
                <p className="mt-1 text-xs text-neutral-400">{a.descricao}</p>
                <ul className="mt-2 space-y-0.5 text-xs text-neutral-400">
                  {a.beneficios.map((b) => <li key={b}>• {b}</li>)}
                </ul>
                <p className="mt-2 text-xs text-neutral-600">{a.assinantesAtivos} assinante(s) ativo(s)</p>
                <div className="mt-3 flex justify-end gap-1.5">
                  <button onClick={() => abrirEdicao(a)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(a)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editando ? "Editar Assinatura" : "Nova Assinatura"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input list="nomes-assinatura" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
              <datalist id="nomes-assinatura">{NOMES_SUGERIDOS.map((n) => <option key={n} value={n} />)}</datalist>
            </div>
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Descrição</label><textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Valor (R$)</label><input type="number" min={0} step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Periodicidade</label>
              <select value={form.periodicidade} onChange={(e) => setForm({ ...form, periodicidade: e.target.value as Periodicidade })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                {PERIODICIDADES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Benefícios (um por linha)</label><textarea rows={3} value={form.beneficios} onChange={(e) => setForm({ ...form, beneficios: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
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
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Plano"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AssinaturasPage;
