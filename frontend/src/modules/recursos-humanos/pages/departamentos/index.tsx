import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Users2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { departamentosService, Departamento, funcionariosService, Funcionario } from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard } from "../../components/shared";

interface FormDepartamento { nome: string; descricao: string; gestorResponsavelId: string; }
const FORM_VAZIO: FormDepartamento = { nome: "", descricao: "", gestorResponsavelId: "" };

const Departamentos: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormDepartamento>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([departamentosService.list(rede.tenantId), funcionariosService.list(rede.tenantId)])
      .then(([d, f]) => { setDepartamentos(d); setFuncionarios(f); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const nomeFuncionario = useMemo(() => new Map(funcionarios.map((f) => [f.id, f.nome])), [funcionarios]);
  const qtdPorDepartamento = useMemo(() => {
    const contagem = new Map<string, number>();
    funcionarios.forEach((f) => { if (f.departamentoId) contagem.set(f.departamentoId, (contagem.get(f.departamentoId) ?? 0) + 1); });
    return contagem;
  }, [funcionarios]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (d: Departamento) => { setForm({ nome: d.nome, descricao: d.descricao ?? "", gestorResponsavelId: d.gestorResponsavelId ?? "" }); setEditandoId(d.id); setModalAberto(true); };

  const salvar = async () => {
    if (!form.nome.trim()) return;
    const payload = { nome: form.nome.trim(), descricao: form.descricao.trim() || undefined, gestorResponsavelId: form.gestorResponsavelId || null };
    if (editandoId) await departamentosService.update(editandoId, payload, autor);
    else await departamentosService.create({ ...payload, tenantId: rede.tenantId ?? "" }, autor);
    setModalAberto(false);
    carregar();
  };

  const remover = async (d: Departamento) => {
    if (!window.confirm(`Excluir o departamento "${d.nome}"?`)) return;
    await departamentosService.remove(d.id, autor);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader
        title="Departamentos"
        subtitle="Estrutura de departamentos da Matriz e das Franquias."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Departamento</button>}
      />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <p className="col-span-full py-10 text-center text-neutral-500">Carregando...</p>
        ) : departamentos.length === 0 ? (
          <p className="col-span-full py-10 text-center text-neutral-400">Nenhum departamento cadastrado.</p>
        ) : departamentos.map((d) => (
          <SectionCard key={d.id} title={d.nome} description={d.descricao || undefined}>
            <div className="space-y-2 text-sm text-neutral-400">
              <p className="flex items-center gap-1.5"><Users2 size={13} /> {qtdPorDepartamento.get(d.id) ?? 0} funcionário(s)</p>
              <p>Gestor: <span className="text-neutral-200">{(d.gestorResponsavelId && nomeFuncionario.get(d.gestorResponsavelId)) ?? "Não definido"}</span></p>
            </div>
            <div className="mt-3.5 flex gap-1.5">
              <button onClick={() => abrirEdicao(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
              <button onClick={() => void remover(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
            </div>
          </SectionCard>
        ))}
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Departamento" : "Novo Departamento"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Gestor Responsável</label>
              <select value={form.gestorResponsavelId} onChange={(e) => setForm({ ...form, gestorResponsavelId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Não definido</option>
                {funcionarios.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Departamentos;
