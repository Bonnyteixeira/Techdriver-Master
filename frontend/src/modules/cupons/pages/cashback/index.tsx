import React, { useEffect, useState } from "react";
import { PiggyBank, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { fmtBRL } from "../../../../lib/utils";
import { Cashback, cashbackService, TipoValor } from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";

function fmtValor(valor: number, tipo: TipoValor) {
  return tipo === "PERCENTUAL" ? `${valor}%` : fmtBRL(valor);
}

const FORM_VAZIO = {
  tenantId: "", nome: "", descricao: "", tipo: "PERCENTUAL" as TipoValor, valor: 0,
  valorMaximo: "", quantidadeMaxima: "", validoDe: new Date().toISOString().slice(0, 10), validoAte: "",
};

const CashbackPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [cashbacks, setCashbacks] = useState<Cashback[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    cashbackService.list(rede.tenantId).then(setCashbacks).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    await cashbackService.create({
      tenantId, nome: form.nome, descricao: form.descricao, tipo: form.tipo, valor: Number(form.valor) || 0,
      valorMaximo: form.valorMaximo ? Number(form.valorMaximo) : null,
      quantidadeMaxima: form.quantidadeMaxima ? Number(form.quantidadeMaxima) : null,
      validoDe: form.validoDe, validoAte: form.validoAte,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const toggleAtivo = async (c: Cashback) => { await cashbackService.toggleAtivo(c.id, !c.ativo, user?.name ?? "Sistema"); carregar(); };
  const remover = async (c: Cashback) => { await cashbackService.remove(c.id, user?.name ?? "Sistema"); carregar(); };
  const atualizarValores = async (c: Cashback, valorGerado: number, valorUtilizado: number) => {
    await cashbackService.atualizarValores(c.id, valorGerado, valorUtilizado, user?.name ?? "Sistema");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Cashback"
        subtitle="Regras de devolução de valor para passageiros da rede."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Cashback</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard title="Regras de Cashback" description={`${cashbacks.length} regra(s) cadastrada(s).`} helpKey="marketing_promocoes.cashback">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : cashbacks.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhuma regra de cashback cadastrada.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {cashbacks.map((c) => (
              <div key={c.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PiggyBank size={16} className="text-amber-400" />
                    <p className="font-semibold text-white">{c.nome}</p>
                  </div>
                  <span className="text-sm font-bold text-emerald-400">{fmtValor(c.valor, c.tipo)}</span>
                </div>
                {c.descricao && <p className="mt-1 text-xs text-neutral-500">{c.descricao}</p>}
                <div className="mt-2 space-y-0.5 text-xs text-neutral-400">
                  {c.valorMaximo != null && <p>Valor Máximo: {fmtBRL(c.valorMaximo)}</p>}
                  {c.quantidadeMaxima != null && <p>Quantidade Máxima: {c.quantidadeMaxima}</p>}
                  <p>Validade: {new Date(c.validoDe).toLocaleDateString("pt-BR")} — {c.validoAte ? new Date(c.validoAte).toLocaleDateString("pt-BR") : "Sem fim"}</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">Gerado (R$)</label>
                    <input type="number" min={0} defaultValue={c.valorGerado} onBlur={(e) => void atualizarValores(c, Number(e.target.value) || 0, c.valorUtilizado)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-[0.1em] text-neutral-500">Utilizado (R$)</label>
                    <input type="number" min={0} defaultValue={c.valorUtilizado} onBlur={(e) => void atualizarValores(c, c.valorGerado, Number(e.target.value) || 0)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-neutral-400">
                    <Switch checked={c.ativo} onCheckedChange={() => void toggleAtivo(c)} /> {c.ativo ? "Ativo" : "Pausado"}
                  </label>
                  <button onClick={() => void remover(c)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Cashback</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoValor })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="PERCENTUAL">Percentual (%)</option>
                <option value="VALOR_FIXO">Valor Fixo (R$)</option>
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor</label>
              <input type="number" min={0} step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Máximo (R$)</label>
              <input type="number" min={0} placeholder="Sem limite" value={form.valorMaximo} onChange={(e) => setForm({ ...form, valorMaximo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Quantidade Máxima</label>
              <input type="number" min={0} placeholder="Sem limite" value={form.quantidadeMaxima} onChange={(e) => setForm({ ...form, quantidadeMaxima: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Válido De</label>
              <input type="date" value={form.validoDe} onChange={(e) => setForm({ ...form, validoDe: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Válido Até</label>
              <input type="date" value={form.validoAte} onChange={(e) => setForm({ ...form, validoAte: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Cashback"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CashbackPage;
