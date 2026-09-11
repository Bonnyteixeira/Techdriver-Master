import React, { useEffect, useMemo, useState } from "react";
import { Plus, Megaphone, Paperclip, Trash2, Download } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { comunicadosService, Comunicado, CategoriaComunicado } from "../../../../services/central-comunicacao.service";
import { useAuth } from "../../../../contexts/AuthContext";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard } from "../../components/shared";
import { fileToDataUrl } from "../conversas/utils";

const CATEGORIAS: CategoriaComunicado[] = ["Atualizações", "Operações", "Financeiro", "Marketing", "Tecnologia", "Treinamentos", "Expansão"];
const CATEGORIA_COR: Record<CategoriaComunicado, string> = {
  "Atualizações": "text-[#3C82FF] bg-blue-500/10 border-blue-800/40",
  "Operações": "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  "Financeiro": "text-amber-300 bg-amber-500/10 border-amber-800/40",
  "Marketing": "text-purple-300 bg-purple-500/10 border-purple-800/40",
  "Tecnologia": "text-sky-300 bg-sky-500/10 border-sky-800/40",
  "Treinamentos": "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  "Expansão": "text-red-300 bg-red-500/10 border-red-800/40",
};

const FORM_VAZIO = { titulo: "", categoria: CATEGORIAS[0], descricao: "", dataPublicacao: new Date().toISOString().slice(0, 10) };

const Comunicados: React.FC = () => {
  const { user } = useAuth();
  const rede = useRedeVisao();
  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [categoriaFiltro, setCategoriaFiltro] = useState<CategoriaComunicado | "TODAS">("TODAS");
  const [form, setForm] = useState(FORM_VAZIO);
  const [imagem, setImagem] = useState<string | null>(null);
  const [anexo, setAnexo] = useState<{ url: string; nome: string } | null>(null);

  const podePublicar = rede.isMaster;

  const carregar = () => {
    setLoading(true);
    comunicadosService.list().then(setComunicados).finally(() => setLoading(false));
  };

  useEffect(carregar, []);

  const filtrados = useMemo(() => comunicados.filter((c) => categoriaFiltro === "TODAS" || c.categoria === categoriaFiltro), [comunicados, categoriaFiltro]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setImagem(null); setAnexo(null); setModalAberto(true); };

  const salvar = async () => {
    if (!form.titulo.trim() || !form.descricao.trim()) return;
    await comunicadosService.create({
      titulo: form.titulo.trim(), categoria: form.categoria, descricao: form.descricao.trim(),
      imagemUrl: imagem, anexoUrl: anexo?.url ?? null, anexoNome: anexo?.nome ?? null,
      autorId: user?.id ?? "", autorNome: user?.name ?? "Operador", dataPublicacao: form.dataPublicacao,
    }, podePublicar);
    setModalAberto(false);
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este comunicado?")) return;
    await comunicadosService.remove(id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Comunicados"
        subtitle="Canal oficial de comunicados da TechDriver."
        actions={podePublicar ? <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Comunicado</button> : undefined}
      />
      <CentralComunicacaoTopNav />

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setCategoriaFiltro("TODAS")} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === "TODAS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Todas</button>
        {CATEGORIAS.map((c) => (
          <button key={c} onClick={() => setCategoriaFiltro(c)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === c ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{c}</button>
        ))}
      </div>

      <div className="space-y-3">
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando comunicados...</p>
        ) : filtrados.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">Nenhum comunicado publicado.</p>
        ) : filtrados.map((c) => (
          <SectionCard key={c.id} title={c.titulo} description={`${c.autorNome} · ${fmtDate(c.dataPublicacao)}`} actions={podePublicar ? <button onClick={() => void remover(c.id)} className="text-neutral-500 hover:text-red-400"><Trash2 size={15} /></button> : undefined}>
            <div className="space-y-2.5">
              <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CATEGORIA_COR[c.categoria]}`}>{c.categoria}</span>
              {c.imagemUrl && <img src={c.imagemUrl} alt={c.titulo} className="max-h-64 w-full rounded-lg object-cover" />}
              <p className="whitespace-pre-wrap text-sm text-neutral-300">{c.descricao}</p>
              {c.anexoUrl && (
                <a href={c.anexoUrl} download={c.anexoNome ?? "anexo"} className="inline-flex items-center gap-1.5 text-xs text-[#3C82FF] hover:underline">
                  <Paperclip size={13} /> {c.anexoNome} <Download size={12} />
                </a>
              )}
            </div>
          </SectionCard>
        ))}
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Megaphone size={17} /> Novo Comunicado</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título *</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
                <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaComunicado })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data de Publicação</label>
                <input type="date" value={form.dataPublicacao} onChange={(e) => setForm({ ...form, dataPublicacao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição *</label>
              <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={4} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Imagem</label>
                <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImagem(await fileToDataUrl(f)); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-neutral-300" />
              </div>
              <div className="space-y-1">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Anexo</label>
                <input type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setAnexo({ url: await fileToDataUrl(f), nome: f.name }); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-neutral-300" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.descricao.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Publicar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Comunicados;
