import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, Plus, Edit3, History, ToggleLeft, ToggleRight, X } from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { useGlobalHelp } from "../../../../contexts/GlobalHelpContext";
import { helpContentService, HelpContent, HelpContentVersion, HelpContentStatus } from "../../../../services/help-content.service";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Input } from "../../../../components/ui/input";
import { useToast } from "../../../../components/ui/toast";
import { fmtDateTime } from "../../../../lib/utils";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

type UserRole = "MASTER_ADMIN" | "SUPER_ADMIN" | string;
const PODE_GERENCIAR: UserRole[] = ["MASTER_ADMIN", "SUPER_ADMIN"];

const FORM_VAZIO = {
  codigo: "", modulo: "", subpagina: "", campo: "", titulo: "", descricao: "",
  exemplo: "", impacto: "", boasPraticas: "", observacoes: "",
};

const CentralAjudaGlobal: React.FC = () => {
  const { user } = useAuth();
  const { reload: recarregarCacheGlobal } = useGlobalHelp();
  const { toast } = useToast();
  const podeGerenciar = PODE_GERENCIAR.includes(user?.role ?? "");

  const [itens, setItens] = useState<HelpContent[]>([]);
  const [loading, setLoading] = useState(true);

  const [filtroModulo, setFiltroModulo] = useState("");
  const [filtroSubpagina, setFiltroSubpagina] = useState("");
  const [filtroCampo, setFiltroCampo] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<HelpContentStatus | "">("");

  const [dialogAberto, setDialogAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [historico, setHistorico] = useState<HelpContentVersion[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);

  const carregar = () => {
    setLoading(true);
    helpContentService
      .list()
      .then(setItens)
      .catch(() => setItens([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (podeGerenciar) carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeGerenciar]);

  const modulos = useMemo(() => Array.from(new Set(itens.map((i) => i.modulo))).sort(), [itens]);
  const subpaginas = useMemo(() => Array.from(new Set(itens.map((i) => i.subpagina).filter(Boolean))).sort() as string[], [itens]);

  const filtrados = useMemo(
    () =>
      itens.filter((i) => {
        if (filtroModulo && i.modulo !== filtroModulo) return false;
        if (filtroSubpagina && i.subpagina !== filtroSubpagina) return false;
        if (filtroCampo && !(i.campo ?? "").toLowerCase().includes(filtroCampo.toLowerCase()) && !i.codigo.toLowerCase().includes(filtroCampo.toLowerCase())) return false;
        if (filtroStatus && i.status !== filtroStatus) return false;
        return true;
      }),
    [itens, filtroModulo, filtroSubpagina, filtroCampo, filtroStatus],
  );

  const abrirNovo = () => {
    setEditandoId(null);
    setForm(FORM_VAZIO);
    setDialogAberto(true);
  };

  const abrirEdicao = (item: HelpContent) => {
    setEditandoId(item.id);
    setForm({
      codigo: item.codigo, modulo: item.modulo, subpagina: item.subpagina ?? "", campo: item.campo ?? "",
      titulo: item.titulo, descricao: item.descricao, exemplo: item.exemplo ?? "", impacto: item.impacto ?? "",
      boasPraticas: item.boasPraticas ?? "", observacoes: item.observacoes ?? "",
    });
    setDialogAberto(true);
  };

  const salvar = async () => {
    if (!form.codigo.trim() || !form.modulo.trim() || !form.titulo.trim() || !form.descricao.trim()) {
      toast({ variant: "destructive", title: "Preencha código, módulo, título e descrição" });
      return;
    }
    setSalvando(true);
    try {
      const payload = {
        modulo: form.modulo.trim(),
        subpagina: form.subpagina.trim() || undefined,
        campo: form.campo.trim() || undefined,
        titulo: form.titulo.trim(),
        descricao: form.descricao.trim(),
        exemplo: form.exemplo.trim() || undefined,
        impacto: form.impacto.trim() || undefined,
        boasPraticas: form.boasPraticas.trim() || undefined,
        observacoes: form.observacoes.trim() || undefined,
      };
      if (editandoId) {
        await helpContentService.update(editandoId, payload);
        toast({ variant: "success", title: "Conteúdo de ajuda atualizado" });
      } else {
        await helpContentService.create({ ...payload, codigo: form.codigo.trim() });
        toast({ variant: "success", title: "Conteúdo de ajuda criado" });
      }
      setDialogAberto(false);
      carregar();
      recarregarCacheGlobal();
    } catch (err: any) {
      toast({ variant: "destructive", title: err?.response?.data?.message ?? "Erro ao salvar conteúdo de ajuda" });
    } finally {
      setSalvando(false);
    }
  };

  const alternarStatus = async (item: HelpContent) => {
    const acao = item.status === "ATIVO" ? helpContentService.deactivate : helpContentService.activate;
    await acao(item.id);
    toast({ variant: "success", title: item.status === "ATIVO" ? "Conteúdo desativado" : "Conteúdo reativado" });
    carregar();
    recarregarCacheGlobal();
  };

  const abrirHistorico = async (item: HelpContent) => {
    setHistoricoAberto(true);
    setCarregandoHistorico(true);
    try {
      const versoes = await helpContentService.versions(item.id);
      setHistorico(versoes);
    } finally {
      setCarregandoHistorico(false);
    }
  };

  if (!podeGerenciar) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="Central de Ajuda Global" subtitle="Administração do conteúdo de ajuda contextual da plataforma (TGHS)." />
        <PlataformaTopNav />
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-16 text-center">
          <ShieldAlert size={32} className="text-amber-400" />
          <p className="text-lg font-semibold">Acesso restrito</p>
          <p className="max-w-md text-sm text-neutral-400">
            A Central de Ajuda Global é administrada exclusivamente pela Matriz. Franquias visualizam o conteúdo diretamente nas telas, através do ícone de ajuda ao lado de cada campo.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="Central de Ajuda Global"
        subtitle="Administração do conteúdo de ajuda contextual exibido em toda a plataforma (TGHS). Franquias só visualizam — criação, edição e desativação são exclusivas da Matriz."
        actions={
          <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0047DD]">
            <Plus size={15} /> Novo Conteúdo
          </button>
        }
      />
      <PlataformaTopNav />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Módulo</label>
          <select value={filtroModulo} onChange={(e) => setFiltroModulo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {modulos.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Subpágina</label>
          <select value={filtroSubpagina} onChange={(e) => setFiltroSubpagina(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {subpaginas.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Campo / Código</label>
          <input value={filtroCampo} onChange={(e) => setFiltroCampo(e.target.value)} placeholder="Buscar..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as HelpContentStatus | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="ATIVO">Ativo</option>
            <option value="INATIVO">Inativo</option>
          </select>
        </div>
      </div>

      <SectionCard title="Conteúdos de Ajuda" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Módulo</th>
                <th className="px-4 py-3">Campo</th>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Atualizado em</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum conteúdo de ajuda encontrado.</td></tr>
              ) : filtrados.map((item) => (
                <tr key={item.id} className="border-b border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-mono text-xs text-neutral-400">{item.codigo}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{item.modulo}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{item.campo ?? "—"}</td>
                  <td className="px-4 py-2.5 font-semibold text-white">{item.titulo}</td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.status === "ATIVO" ? "bg-emerald-500/10 text-emerald-300" : "bg-neutral-700/40 text-neutral-400"}`}>
                      {item.status === "ATIVO" ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-neutral-500">{fmtDateTime(item.updatedAt)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <button onClick={() => abrirEdicao(item)} title="Editar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white">
                        <Edit3 size={15} />
                      </button>
                      <button onClick={() => void abrirHistorico(item)} title="Histórico de versões" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white">
                        <History size={15} />
                      </button>
                      <button
                        onClick={() => void alternarStatus(item)}
                        title={item.status === "ATIVO" ? "Desativar (exclusão lógica)" : "Reativar"}
                        className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
                      >
                        {item.status === "ATIVO" ? <ToggleRight size={15} className="text-emerald-400" /> : <ToggleLeft size={15} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Cadastro/Edição */}
      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar Conteúdo de Ajuda" : "Novo Conteúdo de Ajuda"}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
            <Input label="Código Único" value={form.codigo} onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value }))} disabled={!!editandoId} placeholder="ex: categorias.preco_por_km" />
            <Input label="Módulo" value={form.modulo} onChange={(e) => setForm((f) => ({ ...f, modulo: e.target.value }))} placeholder="ex: categorias" />
            <Input label="Subpágina" value={form.subpagina} onChange={(e) => setForm((f) => ({ ...f, subpagina: e.target.value }))} />
            <Input label="Campo" value={form.campo} onChange={(e) => setForm((f) => ({ ...f, campo: e.target.value }))} />
            <div className="sm:col-span-2">
              <Input label="Título" value={form.titulo} onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))} />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-sm font-medium text-neutral-400">Descrição</label>
              <textarea value={form.descricao} onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))} rows={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <Input label="Exemplo" value={form.exemplo} onChange={(e) => setForm((f) => ({ ...f, exemplo: e.target.value }))} />
            <Input label="Impacto" value={form.impacto} onChange={(e) => setForm((f) => ({ ...f, impacto: e.target.value }))} />
            <div className="sm:col-span-2">
              <Input label="Boas Práticas (exibido como 'Recomendação' no tooltip)" value={form.boasPraticas} onChange={(e) => setForm((f) => ({ ...f, boasPraticas: e.target.value }))} />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-sm font-medium text-neutral-400">Observações (uso interno da Matriz)</label>
              <textarea value={form.observacoes} onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))} rows={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button onClick={() => setDialogAberto(false)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047DD] disabled:opacity-50">
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Histórico de versões */}
      <Dialog open={historicoAberto} onOpenChange={setHistoricoAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Histórico de Alterações</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto">
            {carregandoHistorico ? (
              <p className="py-6 text-center text-sm text-neutral-500">Carregando...</p>
            ) : historico.length === 0 ? (
              <p className="py-6 text-center text-sm text-neutral-400">Nenhuma alteração registrada ainda para este conteúdo.</p>
            ) : (
              historico.map((v) => (
                <div key={v.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                  <div className="flex items-center justify-between text-xs text-neutral-500">
                    <span>{v.userId ?? "—"}</span>
                    <span>{fmtDateTime(v.createdAt)}</span>
                  </div>
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-red-900/40 bg-red-500/5 p-2">
                      <p className="mb-1 font-semibold text-red-300">Antes</p>
                      <pre className="whitespace-pre-wrap break-words text-neutral-400">{JSON.stringify(v.conteudoAnterior, null, 2)}</pre>
                    </div>
                    <div className="rounded-lg border border-emerald-900/40 bg-emerald-500/5 p-2">
                      <p className="mb-1 font-semibold text-emerald-300">Depois</p>
                      <pre className="whitespace-pre-wrap break-words text-neutral-400">{JSON.stringify(v.conteudoNovo, null, 2)}</pre>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <button onClick={() => setHistoricoAberto(false)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-300 hover:bg-neutral-800">
              <X size={14} className="mr-1 inline" /> Fechar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentralAjudaGlobal;
