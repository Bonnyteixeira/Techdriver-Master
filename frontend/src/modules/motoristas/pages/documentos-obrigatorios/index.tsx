import React, { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Edit3, FileText, Plus, Trash2, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import NumberInput from "../../../../components/ui/number-input";
import { tiposDocumentoService, TipoDocumento } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";

const DEFAULT_FORM: Omit<TipoDocumento, "id"> = {
  nome: "", descricao: "", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 1, tamanhoMaximoMb: 5, ordem: 1,
  obrigatorio: true, exigirFrenteVerso: false, permitirReenvio: true, exigirAprovacaoManual: true, controlarVencimento: false, ativo: true,
};

const DocumentosObrigatorios: React.FC = () => {
  const [tipos, setTipos] = useState<TipoDocumento[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<TipoDocumento, "id">>(DEFAULT_FORM);

  const load = () => {
    setLoading(true);
    tiposDocumentoService.list().then(setTipos).finally(() => setLoading(false));
  };

  useEffect(load, []);

  const abrirNovo = () => {
    setEditandoId(null);
    setForm({ ...DEFAULT_FORM, ordem: tipos.length + 1 });
    setModalAberto(true);
  };

  const abrirEditar = (tipo: TipoDocumento) => {
    setEditandoId(tipo.id);
    const { id, ...rest } = tipo;
    setForm(rest);
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim()) return;
    if (editandoId) {
      const atualizado = await tiposDocumentoService.update(editandoId, form);
      if (atualizado) setTipos((prev) => prev.map((t) => (t.id === editandoId ? atualizado : t)));
    } else {
      const novo = await tiposDocumentoService.create(form);
      setTipos((prev) => [...prev, novo].sort((a, b) => a.ordem - b.ordem));
    }
    setModalAberto(false);
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este tipo de documento?")) return;
    await tiposDocumentoService.remove(id);
    setTipos((prev) => prev.filter((t) => t.id !== id));
  };

  const toggleAtivo = async (tipo: TipoDocumento) => {
    const atualizado = await tiposDocumentoService.update(tipo.id, { ativo: !tipo.ativo });
    if (atualizado) setTipos((prev) => prev.map((t) => (t.id === tipo.id ? atualizado : t)));
  };

  const mover = async (tipo: TipoDocumento, direcao: -1 | 1) => {
    const ordenados = [...tipos].sort((a, b) => a.ordem - b.ordem);
    const idx = ordenados.findIndex((t) => t.id === tipo.id);
    const vizinho = ordenados[idx + direcao];
    if (!vizinho) return;
    await tiposDocumentoService.update(tipo.id, { ordem: vizinho.ordem });
    await tiposDocumentoService.update(vizinho.id, { ordem: tipo.ordem });
    load();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Documentos Obrigatórios"
        subtitle="Defina quais documentos serão exigidos no aplicativo do motorista."
        helpKey="motoristas.documentos_obrigatorios"
        back
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Documento</button>}
      />
      <MotoristasTopNav />

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Obrigatório</th>
              <th className="px-4 py-3">Validade</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ordem</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : tipos.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum documento configurado.</td></tr>
            ) : tipos.map((tipo) => (
              <tr key={tipo.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle">
                  <p className="flex items-center gap-1.5 font-semibold text-white"><FileText size={14} className="text-neutral-500" /> {tipo.nome}</p>
                  <p className="text-xs text-neutral-500">{tipo.descricao}</p>
                </td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{tipo.tipoArquivo}</td>
                <td className="px-4 py-2.5 align-middle">
                  {tipo.obrigatorio
                    ? <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300"><CheckCircle2 size={11} /> Sim</span>
                    : <span className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-xs font-semibold text-neutral-400"><XCircle size={11} /> Não</span>}
                </td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{tipo.controlarVencimento ? "Controla vencimento" : "—"}</td>
                <td className="px-4 py-2.5 align-middle">
                  <button onClick={() => void toggleAtivo(tipo)} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tipo.ativo ? "bg-emerald-500/10 text-emerald-300" : "bg-neutral-800 text-neutral-400"}`}>{tipo.ativo ? "Ativo" : "Inativo"}</button>
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex items-center gap-1">
                    <span className="text-neutral-300">{tipo.ordem}</span>
                    <button onClick={() => void mover(tipo, -1)} className="text-neutral-500 hover:text-white"><ChevronUp size={14} /></button>
                    <button onClick={() => void mover(tipo, 1)} className="text-neutral-500 hover:text-white"><ChevronDown size={14} /></button>
                  </div>
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => abrirEditar(tipo)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-blue-500 hover:text-white transition"><Edit3 size={14} /></button>
                    <button onClick={() => void remover(tipo.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-red-500 hover:text-white transition"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar Documento" : "Novo Documento"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Documento</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Arquivo</label>
              <input value={form.tipoArquivo} onChange={(e) => setForm({ ...form, tipoArquivo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Qtd. de Arquivos</label>
              <NumberInput decimal={false} value={form.quantidadeArquivos} onChange={(n) => setForm({ ...form, quantidadeArquivos: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tamanho Máximo (MB)</label>
              <NumberInput decimal={false} value={form.tamanhoMaximoMb} onChange={(n) => setForm({ ...form, tamanhoMaximoMb: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Ordem de Exibição</label>
              <NumberInput decimal={false} value={form.ordem} onChange={(n) => setForm({ ...form, ordem: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 grid grid-cols-2 gap-2 pt-1">
              {([
                { key: "obrigatorio", label: "Documento Obrigatório" },
                { key: "exigirFrenteVerso", label: "Exigir Frente e Verso" },
                { key: "permitirReenvio", label: "Permitir Reenvio" },
                { key: "exigirAprovacaoManual", label: "Exigir Aprovação Manual" },
                { key: "controlarVencimento", label: "Controlar Vencimento" },
              ] as { key: keyof typeof form; label: string }[]).map((opt) => (
                <label key={opt.key} className="flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-xs text-neutral-300">
                  <input type="checkbox" checked={form[opt.key] as boolean} onChange={(e) => setForm({ ...form, [opt.key]: e.target.checked })} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Salvar Documento</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DocumentosObrigatorios;
