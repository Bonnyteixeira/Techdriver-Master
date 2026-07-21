import React, { useEffect, useState } from "react";
import { Award, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { BonusMotorista, bonusMotoristaService, METAS_BONUS_MOTORISTA, MetaBonusMotorista } from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", nome: "", metaTipo: "META_CORRIDAS" as MetaBonusMotorista, metaValor: 0, recompensaValor: 0,
  periodoInicio: new Date().toISOString().slice(0, 10), periodoFim: "",
};

const BonusMotoristasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [bonus, setBonus] = useState<BonusMotorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    bonusMotoristaService.list(rede.tenantId).then(setBonus).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    await bonusMotoristaService.create({
      tenantId, nome: form.nome, metaTipo: form.metaTipo, metaValor: Number(form.metaValor) || 0,
      recompensaValor: Number(form.recompensaValor) || 0, periodoInicio: form.periodoInicio, periodoFim: form.periodoFim,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const toggleAtivo = async (b: BonusMotorista) => { await bonusMotoristaService.toggleAtivo(b.id, !b.ativo, user?.name ?? "Sistema"); carregar(); };
  const remover = async (b: BonusMotorista) => { await bonusMotoristaService.remove(b.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Bônus para Motoristas"
        subtitle="Campanhas de metas e recompensas financeiras para motoristas."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Campanha</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard title="Campanhas de Bônus" description={`${bonus.length} campanha(s) cadastrada(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : bonus.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhuma campanha de bônus cadastrada.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {bonus.map((b) => (
              <div key={b.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-center gap-2">
                  <Award size={16} className="text-emerald-400" />
                  <p className="font-semibold text-white">{b.nome}</p>
                </div>
                <p className="mt-1 text-xs text-neutral-400">{METAS_BONUS_MOTORISTA.find((m) => m.value === b.metaTipo)?.label}: {b.metaValor}</p>
                <p className="mt-1 text-sm font-semibold text-emerald-400">Recompensa: {fmtBRL(b.recompensaValor)}</p>
                <p className="mt-1 text-xs text-neutral-500">{fmtDate(b.periodoInicio)}{b.periodoFim ? ` — ${fmtDate(b.periodoFim)}` : ""}</p>
                <div className="mt-3 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-neutral-400">
                    <Switch checked={b.ativo} onCheckedChange={() => void toggleAtivo(b)} /> {b.ativo ? "Ativa" : "Pausada"}
                  </label>
                  <button onClick={() => void remover(b)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Campanha de Bônus</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Meta</label>
              <select value={form.metaTipo} onChange={(e) => setForm({ ...form, metaTipo: e.target.value as MetaBonusMotorista })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {METAS_BONUS_MOTORISTA.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor da Meta</label>
              <input type="number" min={0} value={form.metaValor} onChange={(e) => setForm({ ...form, metaValor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Recompensa (R$)</label>
              <input type="number" min={0} step="0.01" value={form.recompensaValor} onChange={(e) => setForm({ ...form, recompensaValor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Período Início</label>
              <input type="date" value={form.periodoInicio} onChange={(e) => setForm({ ...form, periodoInicio: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Período Fim</label>
              <input type="date" value={form.periodoFim} onChange={(e) => setForm({ ...form, periodoFim: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Campanha"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BonusMotoristasPage;
