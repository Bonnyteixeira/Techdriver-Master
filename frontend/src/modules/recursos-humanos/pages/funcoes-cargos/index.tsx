import React, { useMemo, useState } from "react";
import { Plus, Pencil, Copy, Trash2, Briefcase, Users2, Layers, ShieldCheck, Building2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import {
  funcoesService, Funcao, NIVEIS_HIERARQUICOS, NivelHierarquico,
  departamentosService, Departamento,
  funcionariosService,
  permissoesVazias, contarPermissoesAtivas,
} from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, EstadoLista, IconAction, BarraProgresso, COR_NIVEL, Paginacao, usePaginacao } from "../../components/shared";
import PermissoesTree from "../../components/PermissoesTree";
import { useCarregamento } from "../../../../hooks/useCarregamento";

interface FormFuncao {
  nome: string;
  descricao: string;
  departamentoId: string;
  nivelHierarquico: NivelHierarquico;
}
const FORM_VAZIO: FormFuncao = { nome: "", descricao: "", departamentoId: "", nivelHierarquico: "Operacional" };

const FuncoesCargos: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [qtdPorFuncao, setQtdPorFuncao] = useState<Map<string, number>>(new Map());
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormFuncao>(FORM_VAZIO);
  const [permissoesPadrao, setPermissoesPadrao] = useState(permissoesVazias());

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([funcoesService.list(rede.tenantId), departamentosService.list(rede.tenantId), funcionariosService.list(rede.tenantId)])
      .then(([f, d, func]) => {
        setFuncoes(f);
        setDepartamentos(d);
        const contagem = new Map<string, number>();
        func.forEach((fu) => { if (fu.funcaoId) contagem.set(fu.funcaoId, (contagem.get(fu.funcaoId) ?? 0) + 1); });
        setQtdPorFuncao(contagem);
      });
  }, [rede.tenantId]);

  const nomeDepartamento = useMemo(() => new Map(departamentos.map((d) => [d.id, d.nome])), [departamentos]);
  const comFuncao = useMemo(() => Array.from(qtdPorFuncao.values()).reduce((a, b) => a + b, 0), [qtdPorFuncao]);
  const niveisEmUso = useMemo(() => new Set(funcoes.map((f) => f.nivelHierarquico)).size, [funcoes]);
  const mediaPermissoes = useMemo(() => {
    if (funcoes.length === 0) return 0;
    const soma = funcoes.reduce((acc, f) => {
      const { ativas, total } = contarPermissoesAtivas(f.permissoesPadrao);
      return acc + (total > 0 ? ativas / total : 0);
    }, 0);
    return Math.round((soma / funcoes.length) * 100);
  }, [funcoes]);
  const pag = usePaginacao(funcoes, 9);

  const abrirNovo = () => {
    setForm(FORM_VAZIO);
    setPermissoesPadrao(permissoesVazias());
    setEditandoId(null);
    setModalAberto(true);
  };

  const abrirEdicao = (f: Funcao) => {
    setForm({ nome: f.nome, descricao: f.descricao ?? "", departamentoId: f.departamentoId ?? "", nivelHierarquico: f.nivelHierarquico });
    setPermissoesPadrao(f.permissoesPadrao);
    setEditandoId(f.id);
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim()) return;
    const payload = { nome: form.nome.trim(), descricao: form.descricao.trim() || undefined, departamentoId: form.departamentoId || null, nivelHierarquico: form.nivelHierarquico, permissoesPadrao };
    if (editandoId) await funcoesService.update(editandoId, payload, autor);
    else await funcoesService.create({ ...payload, tenantId: rede.tenantId ?? "" }, autor);
    setModalAberto(false);
    carregar();
  };

  const duplicar = async (f: Funcao) => { await funcoesService.duplicar(f.id, autor); carregar(); };

  const remover = async (f: Funcao) => {
    if (!window.confirm(`Excluir a função "${f.nome}"?`)) return;
    await funcoesService.remove(f.id, autor);
    carregar();
  };

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader
        title="Funções e Cargos"
        subtitle="Defina as funções da equipe e as permissões padrão de cada uma."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Função</button>}
      />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Briefcase size={16} />} label="Funções" value={loading ? "—" : funcoes.length} sub="cargos cadastrados" accent="#F59E0B" />
        <StatTile icon={<Users2 size={16} />} label="Func. com Função" value={loading ? "—" : comFuncao} sub="colaboradores vinculados" accent="#3C82FF" />
        <StatTile icon={<Layers size={16} />} label="Níveis em Uso" value={loading ? "—" : niveisEmUso} sub={`de ${NIVEIS_HIERARQUICOS.length} níveis`} accent="#A855F7" />
        <StatTile icon={<ShieldCheck size={16} />} label="Permissões Médias" value={loading ? "—" : `${mediaPermissoes}%`} sub="concedidas por padrão" accent="#22C55E" />
      </div>

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <EstadoLista loading />
        ) : funcoes.length === 0 ? (
          <EstadoLista><Briefcase size={22} className="text-neutral-600" /> Nenhuma função cadastrada.</EstadoLista>
        ) : pag.itens.map((f) => {
          const { ativas, total } = contarPermissoesAtivas(f.permissoesPadrao);
          const cor = COR_NIVEL[f.nivelHierarquico] ?? "#3C82FF";
          return (
            <SectionCard
              key={f.id}
              title={f.nome}
              description={f.descricao || undefined}
              accent={cor}
              icon={<Briefcase size={16} />}
              className="transition-transform duration-200 hover:-translate-y-0.5"
              actions={
                <div className="flex shrink-0 gap-1.5">
                  <IconAction title="Editar" onClick={() => abrirEdicao(f)}><Pencil size={14} /></IconAction>
                  <IconAction title="Duplicar" onClick={() => void duplicar(f)}><Copy size={14} /></IconAction>
                  <IconAction title="Excluir" tone="red" onClick={() => void remover(f)}><Trash2 size={14} /></IconAction>
                </div>
              }
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: cor, borderColor: `${cor}55`, backgroundColor: `${cor}14` }}>
                    {f.nivelHierarquico}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-800/70 px-2.5 py-0.5 text-[11px] text-neutral-300">
                    <Building2 size={11} /> {(f.departamentoId && nomeDepartamento.get(f.departamentoId)) ?? "Sem departamento"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-neutral-800/80 bg-neutral-950/50 px-2.5 py-2">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">Funcionários</p>
                    <p className="text-base font-bold tabular-nums text-white">{qtdPorFuncao.get(f.id) ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-neutral-800/80 bg-neutral-950/50 px-2.5 py-2">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">Permissões</p>
                    <p className="text-base font-bold tabular-nums text-white">{ativas}<span className="text-xs font-normal text-neutral-500">/{total}</span></p>
                  </div>
                </div>
                <BarraProgresso valor={ativas} max={total} cor={cor} />
              </div>
            </SectionCard>
          );
        })}
      </div>
      {!loading && <Paginacao solta pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="função(ões)" />}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Função" : "Nova Função"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome da Função *</label>
                <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
                <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Departamento</label>
                <select value={form.departamentoId} onChange={(e) => setForm({ ...form, departamentoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Nenhum</option>
                  {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nível Hierárquico</label>
                <select value={form.nivelHierarquico} onChange={(e) => setForm({ ...form, nivelHierarquico: e.target.value as NivelHierarquico })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {NIVEIS_HIERARQUICOS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-3.5">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Permissões Padrão desta Função</p>
              <PermissoesTree value={permissoesPadrao} onChange={setPermissoesPadrao} />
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

export default FuncoesCargos;
