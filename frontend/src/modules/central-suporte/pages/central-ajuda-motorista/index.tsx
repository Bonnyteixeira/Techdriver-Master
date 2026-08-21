import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen, HelpCircle, FolderKanban, Plus, Pencil, Trash2, Star, Eye, ThumbsUp, ThumbsDown, ArrowDown, ArrowUp,
} from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import {
  HelpArticle, HelpArticleStatus, HelpCategory, HelpFaqItem, helpArticlesAdminService,
} from "../../../../services/help-articles.service";
import { SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";

type Aba = "categorias" | "artigos" | "faq";

const STATUS_ARTIGO: { value: HelpArticleStatus; label: string; cls: string }[] = [
  { value: "RASCUNHO", label: "Rascunho", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  { value: "PUBLICADO", label: "Publicado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  { value: "ARQUIVADO", label: "Arquivado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
];

const CentralAjudaMotorista: React.FC = () => {
  const rede = useRedeVisao();
  const [aba, setAba] = useState<Aba>("artigos");

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Central de Ajuda do Motorista"
        subtitle="Conteúdo consumido em tempo real pelo app do motorista (tela Central de Ajuda) — nada é fixo no aplicativo, tudo sai daqui."
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap gap-2">
        {([
          { id: "artigos" as Aba, label: "Artigos", icon: BookOpen },
          { id: "categorias" as Aba, label: "Categorias", icon: FolderKanban },
          { id: "faq" as Aba, label: "Perguntas Rápidas (FAQ)", icon: HelpCircle },
        ]).map((t) => (
          <button
            key={t.id}
            onClick={() => setAba(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
              aba === t.id ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:text-white"
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {aba === "categorias" && <CategoriasTab tenantId={rede.tenantId} />}
      {aba === "artigos" && <ArtigosTab tenantId={rede.tenantId} />}
      {aba === "faq" && <FaqTab tenantId={rede.tenantId} />}
    </div>
  );
};

export default CentralAjudaMotorista;

/* ══════════════════════════════ Categorias ═══════════════════════════════ */

const FORM_CATEGORIA_VAZIO = { tenantId: "", nome: "", icone: "", ordem: 0 };

const CategoriasTab: React.FC<{ tenantId: string | null }> = ({ tenantId }) => {
  const rede = useRedeVisao();
  const [itens, setItens] = useState<HelpCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<HelpCategory | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_CATEGORIA_VAZIO);

  const carregar = () => {
    setLoading(true);
    helpArticlesAdminService.listCategories(tenantId).then(setItens).finally(() => setLoading(false));
  };
  useEffect(carregar, [tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_CATEGORIA_VAZIO, tenantId: tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: HelpCategory) => { setEditando(c); setForm({ tenantId: c.tenantId ?? "", nome: c.nome, icone: c.icone ?? "", ordem: c.ordem }); setModalAberto(true); };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : tenantId;
    if (!form.nome.trim()) return;
    setSalvando(true);
    if (editando) {
      await helpArticlesAdminService.updateCategory(editando.id, { nome: form.nome, icone: form.icone || null, ordem: form.ordem });
    } else {
      await helpArticlesAdminService.createCategory({ nome: form.nome, icone: form.icone || null, ordem: form.ordem }, alvoTenant);
    }
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const alternarAtivo = async (c: HelpCategory) => { await helpArticlesAdminService.updateCategory(c.id, { ativo: !c.ativo }); carregar(); };
  const remover = async (c: HelpCategory) => { await helpArticlesAdminService.removeCategory(c.id); carregar(); };

  return (
    <SectionCard
      title="Categorias"
      description={`${itens.length} categoria(s). Aparecem no app em scroll horizontal, na ordem definida aqui.`}
      actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Categoria</button>}
    >
      {loading ? (
        <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
      ) : itens.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-400">Nenhuma categoria cadastrada.</p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {itens.sort((a, b) => a.ordem - b.ordem).map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
              <div>
                <p className="font-semibold text-white">{c.nome}</p>
                <p className="text-xs text-neutral-500">{c.tenantId ? "Só desta franquia" : "Rede inteira"} · ordem {c.ordem}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => void alternarAtivo(c)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${c.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                  {c.ativo ? "Ativa" : "Inativa"}
                </button>
                <button onClick={() => abrirEdicao(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                <button onClick={() => void remover(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Categoria" : "Nova Categoria"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            {!editando && <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Corridas" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Ícone (nome lucide, opcional)</label>
              <input value={form.icone} onChange={(e) => setForm({ ...form, icone: e.target.value })} placeholder="Ex.: car, wallet, shield" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Ordem</label>
              <input type="number" value={form.ordem} onChange={(e) => setForm({ ...form, ordem: Number(e.target.value) })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
};

/* ═══════════════════════════════ Artigos ═══════════════════════════════ */

const FORM_ARTIGO_VAZIO = {
  tenantId: "", categoriaId: "", titulo: "", resumo: "", conteudo: "", tags: "",
  status: "RASCUNHO" as HelpArticleStatus, destaque: false, imagens: "", videoUrl: "",
};

const ArtigosTab: React.FC<{ tenantId: string | null }> = ({ tenantId }) => {
  const rede = useRedeVisao();
  const [artigos, setArtigos] = useState<HelpArticle[]>([]);
  const [categorias, setCategorias] = useState<HelpCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<HelpArticle | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_ARTIGO_VAZIO);
  const [busca, setBusca] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      helpArticlesAdminService.listArticles(tenantId),
      helpArticlesAdminService.listCategories(tenantId),
    ]).then(([a, c]) => { setArtigos(a); setCategorias(c); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [tenantId]);

  const filtrados = useMemo(() => artigos.filter((a) => !busca || a.titulo.toLowerCase().includes(busca.toLowerCase())), [artigos, busca]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_ARTIGO_VAZIO, tenantId: tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (a: HelpArticle) => {
    setEditando(a);
    setForm({
      tenantId: a.tenantId ?? "", categoriaId: a.categoriaId ?? "", titulo: a.titulo, resumo: a.resumo ?? "",
      conteudo: a.conteudo, tags: a.tags.join(", "), status: a.status, destaque: a.destaque,
      imagens: a.imagens.join(", "), videoUrl: a.videoUrl ?? "",
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : tenantId;
    if (!form.titulo.trim() || !form.conteudo.trim()) return;
    setSalvando(true);
    const payload = {
      categoriaId: form.categoriaId || null,
      titulo: form.titulo,
      resumo: form.resumo || null,
      conteudo: form.conteudo,
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      status: form.status,
      destaque: form.destaque,
      imagens: form.imagens.split(",").map((t) => t.trim()).filter(Boolean),
      videoUrl: form.videoUrl || null,
    };
    if (editando) await helpArticlesAdminService.updateArticle(editando.id, payload);
    else await helpArticlesAdminService.createArticle(payload, alvoTenant);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (a: HelpArticle) => { await helpArticlesAdminService.removeArticle(a.id); carregar(); };
  const nomeCategoria = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? "Sem categoria";

  return (
    <SectionCard
      title="Artigos"
      description={`${filtrados.length} artigo(s). Só "Publicado" aparece no app do motorista.`}
      actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Artigo</button>}
    >
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por título..." className="mb-3.5 w-full max-w-xs rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />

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
                  {a.destaque && <Star size={14} className="text-amber-400" fill="currentColor" />}
                  <p className="font-semibold text-white">{a.titulo}</p>
                </div>
                <span className={`shrink-0 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_ARTIGO.find((s) => s.value === a.status)?.cls}`}>{STATUS_ARTIGO.find((s) => s.value === a.status)?.label}</span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">{nomeCategoria(a.categoriaId)}</p>
              {a.resumo && <p className="mt-2 line-clamp-2 text-xs text-neutral-400">{a.resumo}</p>}
              <div className="mt-2.5 flex items-center gap-3 text-[11px] text-neutral-500">
                <span className="inline-flex items-center gap-1"><Eye size={12} /> {a.visualizacoesCount}</span>
                <span className="inline-flex items-center gap-1"><ThumbsUp size={12} /> {a.utilCount}</span>
                <span className="inline-flex items-center gap-1"><ThumbsDown size={12} /> {a.naoUtilCount}</span>
              </div>
              <div className="mt-3 flex justify-end gap-1.5">
                <button onClick={() => abrirEdicao(a)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                <button onClick={() => void remover(a)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Artigo" : "Novo Artigo"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editando && <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Sem categoria</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Resumo (aparece na lista, curto)</label>
              <input value={form.resumo} onChange={(e) => setForm({ ...form, resumo: e.target.value })} maxLength={280} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Conteúdo completo</label>
              <textarea rows={8} value={form.conteudo} onChange={(e) => setForm({ ...form, conteudo: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as HelpArticleStatus })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {STATUS_ARTIGO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div className="flex items-end space-y-2.5">
              <label className="flex items-center gap-2 text-sm text-neutral-300">
                <input type="checkbox" checked={form.destaque} onChange={(e) => setForm({ ...form, destaque: e.target.checked })} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                Destacar (Central de Avisos Importantes)
              </label>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tags (separadas por vírgula)</label>
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">URLs de imagens (separadas por vírgula, opcional)</label>
              <input value={form.imagens} onChange={(e) => setForm({ ...form, imagens: e.target.value })} placeholder="https://..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">URL de vídeo (opcional)</label>
              <input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.conteudo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Artigo"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
};

/* ═════════════════════════════════ FAQ ═════════════════════════════════ */

const FORM_FAQ_VAZIO = { tenantId: "", categoriaId: "", pergunta: "", resposta: "" };

const FaqTab: React.FC<{ tenantId: string | null }> = ({ tenantId }) => {
  const rede = useRedeVisao();
  const [itens, setItens] = useState<HelpFaqItem[]>([]);
  const [categorias, setCategorias] = useState<HelpCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_FAQ_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      helpArticlesAdminService.listFaq(tenantId),
      helpArticlesAdminService.listCategories(tenantId),
    ]).then(([f, c]) => { setItens(f); setCategorias(c); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [tenantId]);

  const abrirNovo = () => { setForm({ ...FORM_FAQ_VAZIO, tenantId: tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : tenantId;
    if (!form.pergunta.trim() || !form.resposta.trim()) return;
    setSalvando(true);
    await helpArticlesAdminService.createFaq({ categoriaId: form.categoriaId || null, pergunta: form.pergunta, resposta: form.resposta, ordem: itens.length }, alvoTenant);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (i: HelpFaqItem) => { await helpArticlesAdminService.removeFaq(i.id); carregar(); };

  const mover = async (i: HelpFaqItem, direcao: -1 | 1) => {
    const ordenados = [...itens].sort((a, b) => a.ordem - b.ordem);
    const idx = ordenados.findIndex((x) => x.id === i.id);
    const alvo = ordenados[idx + direcao];
    if (!alvo) return;
    await helpArticlesAdminService.updateFaq(i.id, { ordem: alvo.ordem });
    await helpArticlesAdminService.updateFaq(alvo.id, { ordem: i.ordem });
    carregar();
  };

  const nomeCategoria = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? "Sem categoria";

  return (
    <SectionCard
      title="Perguntas Rápidas (FAQ)"
      description={`${itens.length} pergunta(s). Formato curto pergunta/resposta — pra conteúdo mais longo, use Artigos.`}
      actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Pergunta</button>}
    >
      {loading ? (
        <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
      ) : itens.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-400">Nenhuma pergunta cadastrada.</p>
      ) : (
        <div className="space-y-2.5">
          {itens.sort((a, b) => a.ordem - b.ordem).map((i) => (
            <div key={i.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <HelpCircle size={16} className="mt-0.5 shrink-0 text-sky-400" />
                  <div>
                    <p className="font-semibold text-white">{i.pergunta}</p>
                    <p className="mt-1 text-sm text-neutral-400">{i.resposta}</p>
                    <p className="mt-1 text-xs text-neutral-600">{nomeCategoria(i.categoriaId)}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button onClick={() => void mover(i, -1)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><ArrowUp size={13} /></button>
                  <button onClick={() => void mover(i, 1)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><ArrowDown size={13} /></button>
                  <button onClick={() => void remover(i)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Pergunta</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Sem categoria</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Pergunta</label>
              <input value={form.pergunta} onChange={(e) => setForm({ ...form, pergunta: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Resposta</label>
              <textarea rows={4} value={form.resposta} onChange={(e) => setForm({ ...form, resposta: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.pergunta.trim() || !form.resposta.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Criar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
};
