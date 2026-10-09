import React, { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Users2, Building2, UserX, Crown } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { departamentosService, Departamento, funcionariosService, Funcionario } from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, EstadoLista, IconAction, BarraProgresso, Avatar, corDoIndice, Paginacao, usePaginacao } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

interface FormDepartamento { nome: string; descricao: string; gestorResponsavelId: string; }
const FORM_VAZIO: FormDepartamento = { nome: "", descricao: "", gestorResponsavelId: "" };

const Departamentos: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormDepartamento>(FORM_VAZIO);

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([departamentosService.list(rede.tenantId), funcionariosService.list(rede.tenantId)])
      .then(([d, f]) => { setDepartamentos(d); setFuncionarios(f); });
  }, [rede.tenantId]);

  const nomeFuncionario = useMemo(() => new Map(funcionarios.map((f) => [f.id, f.nome])), [funcionarios]);
  const qtdPorDepartamento = useMemo(() => {
    const contagem = new Map<string, number>();
    funcionarios.forEach((f) => { if (f.departamentoId) contagem.set(f.departamentoId, (contagem.get(f.departamentoId) ?? 0) + 1); });
    return contagem;
  }, [funcionarios]);
  const alocados = funcionarios.filter((f) => f.departamentoId).length;
  const comGestor = departamentos.filter((d) => d.gestorResponsavelId).length;
  const maiorDepartamento = Math.max(1, ...qtdPorDepartamento.values());
  const pag = usePaginacao(departamentos, 9);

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
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader
        title="Departamentos"
        subtitle="Estrutura de departamentos da Matriz e das Franquias."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Departamento</button>}
      />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Building2 size={16} />} label="Departamentos" value={loading ? "—" : departamentos.length} sub="estrutura cadastrada" accent="#A855F7" />
        <StatTile icon={<Users2 size={16} />} label="Func. Alocados" value={loading ? "—" : alocados} sub={loading ? undefined : `de ${funcionarios.length} funcionários`} accent="#3C82FF" />
        <StatTile icon={<UserX size={16} />} label="Sem Departamento" value={loading ? "—" : funcionarios.length - alocados} sub="aguardando alocação" accent="#F59E0B" />
        <StatTile icon={<Crown size={16} />} label="Com Gestor" value={loading ? "—" : comGestor} sub={loading ? undefined : `${departamentos.length - comGestor} sem gestor definido`} accent="#22C55E" />
      </div>

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <EstadoLista loading />
        ) : departamentos.length === 0 ? (
          <EstadoLista><Building2 size={22} className="text-neutral-600" /> Nenhum departamento cadastrado.</EstadoLista>
        ) : pag.itens.map((d, i) => {
          const cor = corDoIndice((pag.pagina - 1) * pag.porPagina + i);
          const qtd = qtdPorDepartamento.get(d.id) ?? 0;
          const gestor = d.gestorResponsavelId ? nomeFuncionario.get(d.gestorResponsavelId) : undefined;
          return (
            <SectionCard
              key={d.id}
              title={d.nome}
              description={d.descricao || undefined}
              accent={cor}
              icon={<Building2 size={16} />}
              className="transition-transform duration-200 hover:-translate-y-0.5"
              actions={
                <div className="flex shrink-0 gap-1.5">
                  <IconAction title="Editar" onClick={() => abrirEdicao(d)}><Pencil size={14} /></IconAction>
                  <IconAction title="Excluir" tone="red" onClick={() => void remover(d)}><Trash2 size={14} /></IconAction>
                </div>
              }
            >
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-neutral-400"><Users2 size={13} /> Funcionários</span>
                    <span className="font-semibold tabular-nums text-white">{qtd} <span className="font-normal text-neutral-500">· {funcionarios.length > 0 ? ((qtd / funcionarios.length) * 100).toFixed(0) : 0}% da equipe</span></span>
                  </div>
                  <BarraProgresso valor={qtd} max={maiorDepartamento} cor={cor} />
                </div>
                <div className="flex items-center gap-2.5 rounded-lg border border-neutral-800/80 bg-neutral-950/50 px-2.5 py-2">
                  {gestor ? <Avatar nome={gestor} size={26} /> : <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-neutral-800 text-neutral-600"><Crown size={12} /></span>}
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">Gestor</p>
                    <p className={`truncate text-sm ${gestor ? "text-white" : "text-neutral-500"}`}>{gestor ?? "Não definido"}</p>
                  </div>
                </div>
              </div>
            </SectionCard>
          );
        })}
      </div>
      {!loading && <Paginacao solta pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="departamento(s)" />}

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
