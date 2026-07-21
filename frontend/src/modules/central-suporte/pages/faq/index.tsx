import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, HelpCircle, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { CATEGORIAS_CONHECIMENTO, CategoriaConhecimento, FaqItem, faqService } from "../../../../services/central-suporte-mock.service";
import { SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = { tenantId: "", pergunta: "", resposta: "", categoria: "APLICATIVO" as CategoriaConhecimento };

const FaqPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [itens, setItens] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroCategoria, setFiltroCategoria] = useState("");

  const carregar = () => {
    setLoading(true);
    faqService.list(rede.tenantId).then(setItens).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroCategoria ? itens.filter((i) => i.categoria === filtroCategoria) : itens, [itens, filtroCategoria]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.pergunta.trim() || !form.resposta.trim()) return;
    setSalvando(true);
    await faqService.create({ tenantId, pergunta: form.pergunta, resposta: form.resposta, categoria: form.categoria, ordem: itens.length }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (i: FaqItem) => { await faqService.remove(i.id, user?.name ?? "Sistema"); carregar(); };

  const mover = async (i: FaqItem, direcao: -1 | 1) => {
    const ordenados = [...itens].sort((a, b) => a.ordem - b.ordem);
    const idx = ordenados.findIndex((x) => x.id === i.id);
    const alvo = ordenados[idx + direcao];
    if (!alvo) return;
    await faqService.update(i.id, { ordem: alvo.ordem }, user?.name ?? "Sistema");
    await faqService.update(alvo.id, { ordem: i.ordem }, user?.name ?? "Sistema");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="FAQ"
        subtitle="Perguntas frequentes da rede."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Pergunta</button>}
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS_CONHECIMENTO.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Perguntas Frequentes" description={`${filtrados.length} pergunta(s) cadastrada(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : filtrados.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhuma pergunta cadastrada.</p>
        ) : (
          <div className="space-y-2.5">
            {filtrados.sort((a, b) => a.ordem - b.ordem).map((i) => (
              <div key={i.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <HelpCircle size={16} className="mt-0.5 shrink-0 text-sky-400" />
                    <div>
                      <p className="font-semibold text-white">{i.pergunta}</p>
                      <p className="mt-1 text-sm text-neutral-400">{i.resposta}</p>
                      <p className="mt-1 text-xs text-neutral-600">{CATEGORIAS_CONHECIMENTO.find((c) => c.value === i.categoria)?.label}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => void mover(i, -1)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><ArrowUp size={13} /></button>
                    <button onClick={() => void mover(i, 1)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><ArrowDown size={13} /></button>
                    <button onClick={() => void remover(i)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={13} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Pergunta</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Pergunta</label>
              <input value={form.pergunta} onChange={(e) => setForm({ ...form, pergunta: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Resposta</label>
              <textarea rows={3} value={form.resposta} onChange={(e) => setForm({ ...form, resposta: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaConhecimento })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {CATEGORIAS_CONHECIMENTO.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.pergunta.trim() || !form.resposta.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Pergunta"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FaqPage;
