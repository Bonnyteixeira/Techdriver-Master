import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import {
  ArtigoConhecimento, baseConhecimentoService, CATEGORIAS_CONHECIMENTO, CategoriaConhecimento, StatusArtigo,
} from "../../../../services/central-suporte-mock.service";
import { SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";

const STATUS_OPCOES: { value: StatusArtigo; label: string; cls: string }[] = [
  { value: "RASCUNHO", label: "Rascunho", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  { value: "PUBLICADO", label: "Publicado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  { value: "ARQUIVADO", label: "Arquivado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
];

const FORM_VAZIO = { tenantId: "", titulo: "", categoria: "APLICATIVO" as CategoriaConhecimento, conteudo: "", tags: "", status: "RASCUNHO" as StatusArtigo };

const BaseConhecimentoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [artigos, setArtigos] = useState<ArtigoConhecimento[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<ArtigoConhecimento | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [busca, setBusca] = useState("");

  const carregar = () => {
    setLoading(true);
    baseConhecimentoService.list(rede.tenantId).then(setArtigos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => artigos.filter((a) => {
    if (filtroCategoria && a.categoria !== filtroCategoria) return false;
    if (busca && !a.titulo.toLowerCase().includes(busca.toLowerCase()) && !a.tags.some((t) => t.toLowerCase().includes(busca.toLowerCase()))) return false;
    return true;
  }), [artigos, filtroCategoria, busca]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (a: ArtigoConhecimento) => {
    setEditando(a);
    setForm({ tenantId: a.tenantId, titulo: a.titulo, categoria: a.categoria, conteudo: a.conteudo, tags: a.tags.join(", "), status: a.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.titulo.trim() || !form.conteudo.trim()) return;
    setSalvando(true);
    const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
    if (editando) {
      await baseConhecimentoService.update(editando.id, { titulo: form.titulo, categoria: form.categoria, conteudo: form.conteudo, tags, status: form.status }, user?.name ?? "Sistema");
    } else {
      await baseConhecimentoService.create({ tenantId, titulo: form.titulo, categoria: form.categoria, conteudo: form.conteudo, tags, status: form.status, autor: user?.name ?? "Sistema" });
    }
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (a: ArtigoConhecimento) => { await baseConhecimentoService.remove(a.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Base de Conhecimento"
        subtitle="Biblioteca interna de artigos e soluções da rede."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Artigo</button>}
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Título ou tag..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS_CONHECIMENTO.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Artigos" description={`${filtrados.length} artigo(s) encontrado(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : filtrados.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum artigo cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtrados.map((a) => (
              <div key={a.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen size={16} className="text-sky-400" />
                    <p className="font-semibold text-white">{a.titulo}</p>
                  </div>
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_OPCOES.find((s) => s.value === a.status)?.cls}`}>{STATUS_OPCOES.find((s) => s.value === a.status)?.label}</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{CATEGORIAS_CONHECIMENTO.find((c) => c.value === a.categoria)?.label}</p>
                <p className="mt-2 line-clamp-3 text-xs text-neutral-400">{a.conteudo}</p>
                {a.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {a.tags.map((t) => <span key={t} className="rounded-full border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-400">#{t}</span>)}
                  </div>
                )}
                <div className="mt-3 flex justify-end gap-1.5">
                  <button onClick={() => abrirEdicao(a)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(a)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Artigo" : "Novo Artigo"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaConhecimento })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {CATEGORIAS_CONHECIMENTO.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusArtigo })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Conteúdo</label>
              <textarea rows={6} value={form.conteudo} onChange={(e) => setForm({ ...form, conteudo: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tags (separadas por vírgula)</label>
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.conteudo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Artigo"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BaseConhecimentoPage;
