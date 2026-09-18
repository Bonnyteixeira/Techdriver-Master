import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { SecurityTip, SecurityTipCategoria, securityTipsService } from "../../../../services/seguranca-risco-mock.service";
import { SectionCard, SegurancaPageHeader, SegurancaTopNav, TenantSelectField } from "../../components/shared";

const CATEGORIAS: { value: SecurityTipCategoria; label: string }[] = [
  { value: "DICA", label: "Dica de Segurança" },
  { value: "BOA_PRATICA", label: "Boa Prática" },
  { value: "PROCEDIMENTO", label: "Procedimento Operacional" },
];

const FORM_VAZIO = { tenantId: "", titulo: "", conteudo: "", categoria: "DICA" as SecurityTipCategoria };

const CentralSegurancaPage: React.FC = () => {
  const rede = useRedeVisao();
  const [itens, setItens] = useState<SecurityTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<SecurityTip | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroCategoria, setFiltroCategoria] = useState("");

  const carregar = () => {
    setLoading(true);
    securityTipsService.list(rede.tenantId).then(setItens).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroCategoria ? itens.filter((i) => i.categoria === filtroCategoria) : itens, [itens, filtroCategoria]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (t: SecurityTip) => { setEditando(t); setForm({ tenantId: t.tenantId ?? "", titulo: t.titulo, conteudo: t.conteudo, categoria: t.categoria }); setModalAberto(true); };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : rede.tenantId;
    if (!form.titulo.trim() || !form.conteudo.trim()) return;
    setSalvando(true);
    if (editando) await securityTipsService.update(editando.id, { titulo: form.titulo, conteudo: form.conteudo, categoria: form.categoria });
    else await securityTipsService.create({ titulo: form.titulo, conteudo: form.conteudo, categoria: form.categoria, ordem: itens.length }, alvoTenant);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const alternarAtivo = async (t: SecurityTip) => { await securityTipsService.update(t.id, { ativo: !t.ativo }); carregar(); };
  const remover = async (t: SecurityTip) => { await securityTipsService.remove(t.id); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Central de Segurança (Conteúdo do App)"
        subtitle="Dicas, boas práticas e procedimentos exibidos na tela SOS do app motorista — 100% editorial, nada fixo no aplicativo."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Conteúdo</button>}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Conteúdos" description={`${filtrados.length} item(ns) cadastrado(s).`} accent="#C084FC">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : filtrados.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum conteúdo cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtrados.map((t) => (
              <div key={t.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-emerald-400" />
                    <p className="font-semibold text-white">{t.titulo}</p>
                  </div>
                  <button onClick={() => void alternarAtivo(t)} className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${t.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                    {t.ativo ? "Ativo" : "Inativo"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{CATEGORIAS.find((c) => c.value === t.categoria)?.label} · {t.tenantId ? "Só desta franquia" : "Rede inteira"}</p>
                <p className="mt-2 line-clamp-3 text-xs text-neutral-400">{t.conteudo}</p>
                <div className="mt-3 flex justify-end gap-1.5">
                  <button onClick={() => abrirEdicao(t)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(t)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Conteúdo" : "Novo Conteúdo"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editando && <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as SecurityTipCategoria })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Conteúdo</label>
              <textarea rows={6} value={form.conteudo} onChange={(e) => setForm({ ...form, conteudo: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.conteudo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentralSegurancaPage;
