import React, { useEffect, useState } from "react";
import { Plus, Trash2, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import {
  AcaoPromocao, ACOES_PROMOCAO, GatilhoPromocao, GATILHOS_PROMOCAO, PromocaoAutomatica, promocoesAutomaticasService,
} from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = { tenantId: "", nome: "", gatilho: "SEM_CORRIDA_7D" as GatilhoPromocao, acao: "ENVIAR_CUPOM" as AcaoPromocao, detalheAcao: "", metaCorridas: "" };

const PromocoesAutomaticasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [promocoes, setPromocoes] = useState<PromocaoAutomatica[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    promocoesAutomaticasService.list(rede.tenantId).then(setPromocoes).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const metaObrigatoriaInvalida = form.gatilho === "META_CORRIDAS" && !(Number(form.metaCorridas) > 0);

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim() || metaObrigatoriaInvalida) return;
    setSalvando(true);
    await promocoesAutomaticasService.create({
      tenantId, nome: form.nome, gatilho: form.gatilho, acao: form.acao, detalheAcao: form.detalheAcao,
      metaCorridas: form.gatilho === "META_CORRIDAS" ? Number(form.metaCorridas) : null,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const toggleAtivo = async (p: PromocaoAutomatica) => { await promocoesAutomaticasService.toggleAtivo(p.id, !p.ativo, user?.name ?? "Sistema"); carregar(); };
  const remover = async (p: PromocaoAutomatica) => { await promocoesAutomaticasService.remove(p.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Promoções Automáticas"
        subtitle="Automação de marketing: gatilhos de comportamento disparando ações automáticas."
        actions={<button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Automação</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard title="Automações" description={`${promocoes.length} automação(ões) cadastrada(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Gatilho</th>
                <th className="px-4 py-2.5">Meta</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-4 py-2.5">Detalhe</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : promocoes.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma automação cadastrada.</td></tr>
              ) : promocoes.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white"><Zap size={13} className="mr-1.5 inline text-amber-400" />{p.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{GATILHOS_PROMOCAO.find((g) => g.value === p.gatilho)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.gatilho === "META_CORRIDAS" ? `${p.metaCorridas ?? "—"} corridas` : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{ACOES_PROMOCAO.find((a) => a.value === p.acao)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.detalheAcao || "—"}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <label className="flex items-center gap-2 text-xs text-neutral-400">
                      <Switch checked={p.ativo} onCheckedChange={() => void toggleAtivo(p)} /> {p.ativo ? "Ativa" : "Pausada"}
                    </label>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-right">
                    <button onClick={() => void remover(p)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Automação</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Gatilho</label>
              <select value={form.gatilho} onChange={(e) => setForm({ ...form, gatilho: e.target.value as GatilhoPromocao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {GATILHOS_PROMOCAO.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Ação</label>
              <select value={form.acao} onChange={(e) => setForm({ ...form, acao: e.target.value as AcaoPromocao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {ACOES_PROMOCAO.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            {form.gatilho === "META_CORRIDAS" && (
              <div className="sm:col-span-2 space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Meta de corridas acumuladas</label>
                <input
                  type="number" min={1} value={form.metaCorridas}
                  onChange={(e) => setForm({ ...form, metaCorridas: e.target.value })}
                  placeholder="Ex.: 50"
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
                />
                {metaObrigatoriaInvalida && <p className="text-xs text-red-400">Informe a quantidade de corridas que dispara esta promoção.</p>}
              </div>
            )}
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Detalhe da Ação (código do cupom, mensagem, etc.)</label>
              <input value={form.detalheAcao} onChange={(e) => setForm({ ...form, detalheAcao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando || metaObrigatoriaInvalida} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Automação"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PromocoesAutomaticasPage;
