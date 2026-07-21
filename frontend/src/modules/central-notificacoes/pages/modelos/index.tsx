import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Send, Trash2, FileText } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import {
  modelosService, ModeloNotificacao, CATEGORIAS_MODELO, CategoriaModelo,
} from "../../../../services/central-notificacoes-mock.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, CategoriaModeloBadge, ImageUploadArea } from "../../components/shared";

const VAZIO = { nome: "", categoria: "Comunicado" as CategoriaModelo, titulo: "", mensagem: "", imagem: null as string | null, imagemNome: null as string | null };

const Modelos: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [modelos, setModelos] = useState<ModeloNotificacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    modelosService.list(rede.tenantId).then(setModelos).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const criar = async () => {
    if (!form.nome.trim() || !form.titulo.trim() || !form.mensagem.trim()) return;
    setSalvando(true);
    await modelosService.create({ tenantId: rede.tenantId ?? "REDE", ...form });
    setSalvando(false);
    setShowForm(false);
    setForm(VAZIO);
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este modelo?")) return;
    await modelosService.remove(id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader
        title="Modelos"
        subtitle="Biblioteca de mensagens reutilizáveis para novas campanhas."
        actions={<button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Novo Modelo</button>}
      />
      <CentralNotifTopNav />

      {showForm && (
        <SectionCard title="Novo Modelo">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input label="Nome do Modelo *" value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} placeholder="Ex: Boas-vindas ao motorista" />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value as CategoriaModelo }))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-blue-600">
                {CATEGORIAS_MODELO.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2"><Input label="Título *" value={form.titulo} onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))} /></div>
            <div className="sm:col-span-2"><Textarea label="Mensagem *" rows={3} value={form.mensagem} onChange={(e) => setForm((f) => ({ ...f, mensagem: e.target.value }))} /></div>
            <div className="sm:col-span-2"><ImageUploadArea value={form.imagem} nomeArquivo={form.imagemNome} onChange={(dataUrl, nome) => setForm((f) => ({ ...f, imagem: dataUrl, imagemNome: nome }))} onClear={() => setForm((f) => ({ ...f, imagem: null, imagemNome: null }))} /></div>
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={() => void criar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Modelo"}</button>
            <button onClick={() => { setShowForm(false); setForm(VAZIO); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
        </SectionCard>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
      ) : modelos.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-12 text-center">
          <FileText size={36} className="mx-auto mb-3 text-neutral-600" />
          <p className="text-neutral-400">Nenhum modelo cadastrado ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modelos.map((m) => (
            <div key={m.id} className="space-y-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="flex items-start justify-between gap-2">
                <CategoriaModeloBadge categoria={m.categoria} />
                <button onClick={() => void remover(m.id)} title="Remover" className="text-neutral-500 transition hover:text-red-400"><Trash2 size={15} /></button>
              </div>
              <p className="font-semibold text-white">{m.nome}</p>
              {m.imagem && <img src={m.imagem} alt="" className="h-28 w-full rounded-lg object-cover" />}
              <p className="text-sm font-medium text-neutral-300">{m.titulo}</p>
              <p className="line-clamp-2 text-xs text-neutral-500">{m.mensagem}</p>
              <button onClick={() => navigate("/central-notificacoes/nova", { state: { modelo: m } })} className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-700 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800">
                <Send size={12} /> Usar Modelo
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Modelos;
