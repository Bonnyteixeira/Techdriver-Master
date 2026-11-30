import React, { useMemo, useState } from "react";
import {
  CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Edit3, FileText, Layers, Plus, RefreshCw, ShieldCheck, Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { useToast } from "../../../../components/ui/toast";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useTenantObrigatorio } from "../../../../hooks/useTenantObrigatorio";
import { useCarregamento } from "../../../../hooks/useCarregamento";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { tiposDocumentoService, TipoDocumento } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, StatTile } from "../../components/shared";

type FormDoc = Omit<TipoDocumento, "id">;
type Erros = Partial<Record<"nome" | "formatos" | "quantidadeArquivos" | "tamanhoMaximoMb", string>>;

/** Formatos oferecidos como opção rápida. `tipoArquivo` continua sendo a mesma
 *  string livre de antes ("PDF, JPG, PNG") — formatos legados fora desta lista
 *  são preservados e aparecem como chips extras. */
const FORMATOS_PADRAO = ["PDF", "JPG", "PNG"];

const DEFAULT_FORM: FormDoc = {
  nome: "", descricao: "", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 1, tamanhoMaximoMb: 5, ordem: 1,
  obrigatorio: true, exigirFrenteVerso: false, permitirReenvio: true, exigirAprovacaoManual: true, controlarVencimento: false, ativo: true,
};

const REGRAS: { key: keyof FormDoc; label: string; descricao: string }[] = [
  { key: "obrigatorio", label: "Documento obrigatório", descricao: "O motorista só conclui o cadastro depois de enviar este documento." },
  { key: "exigirFrenteVerso", label: "Exigir frente e verso", descricao: "O app pede uma foto de cada lado do documento." },
  { key: "permitirReenvio", label: "Permitir reenvio", descricao: "O motorista pode enviar de novo se o documento for reprovado." },
  { key: "exigirAprovacaoManual", label: "Exigir aprovação manual", descricao: "Um operador precisa aprovar o envio na tela Aprovações." },
  { key: "controlarVencimento", label: "Controlar vencimento", descricao: "Pede a data de validade e avisa antes de vencer (ver Configurações)." },
  { key: "ativo", label: "Ativo", descricao: "Documentos inativos deixam de ser pedidos no aplicativo." },
];

const parseFormatos = (s: string): string[] =>
  Array.from(new Set(s.split(/[,;/\s]+/).map((f) => f.trim().toUpperCase().replace(/^\./, "")).filter(Boolean)));

const msgErro = (e: any, fallback: string): string =>
  e?.response?.data?.message
    ? (Array.isArray(e.response.data.message) ? e.response.data.message.join(" · ") : String(e.response.data.message))
    : fallback;

const labelCls = "mb-1.5 block text-sm font-medium text-neutral-400";
const numCls = (erro?: string) =>
  `flex h-9 w-full rounded-lg border bg-neutral-800 px-3 py-1 text-sm text-white shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-neutral-600 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 ${erro ? "border-red-600" : "border-neutral-700"}`;

const RegraBadge: React.FC<{ icon: React.ReactNode; label: string }> = ({ icon, label }) => (
  <span title={label} className="inline-flex items-center gap-1 rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-[11px] text-neutral-300">
    {icon} {label}
  </span>
);

const DocumentosObrigatorios: React.FC = () => {
  const { toast } = useToast();
  const { precisaFranquia, exigirFranquia, tenantId } = useTenantObrigatorio();

  const [tipos, setTipos] = useState<TipoDocumento[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormDoc>(DEFAULT_FORM);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState(false);
  const [paraRemover, setParaRemover] = useState<TipoDocumento | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const { loading, recarregar: load } = useCarregamento(() => {
    return tiposDocumentoService.list(tenantId || undefined).then(setTipos).catch((e) => {
      toast({ variant: "destructive", title: "Erro ao carregar", description: msgErro(e, "Não foi possível carregar os documentos.") });
    });
  }, [tenantId]);

  const { tenants } = useRedeVisao();
  const nomeFranquia = (id?: string) => (id ? tenants.find((t) => t.id === id)?.name ?? "Franquia não identificada" : "—");
  // Visão "Toda a Rede": agrupa por franquia (nome) e, dentro dela, pela ordem.
  const mostrarFranquia = precisaFranquia;
  const colunas = mostrarFranquia ? 7 : 6;
  const ordenados = useMemo(() => [...tipos].sort((a, b) =>
    (mostrarFranquia ? nomeFranquia(a.tenantId).localeCompare(nomeFranquia(b.tenantId), "pt-BR") : 0) || a.ordem - b.ordem,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [tipos, mostrarFranquia, tenants]);
  /** Irmãos para reordenar: só documentos da mesma franquia. */
  const irmaos = (tipo: TipoDocumento) => ordenados.filter((t) => t.tenantId === tipo.tenantId);
  const stats = useMemo(() => ({
    total: tipos.length,
    obrigatorios: tipos.filter((t) => t.obrigatorio && t.ativo).length,
    vencimento: tipos.filter((t) => t.controlarVencimento && t.ativo).length,
    inativos: tipos.filter((t) => !t.ativo).length,
  }), [tipos]);

  const formatos = parseFormatos(form.tipoArquivo);
  const opcoesFormato = Array.from(new Set([...FORMATOS_PADRAO, ...formatos]));

  const set = <K extends keyof FormDoc>(key: K, value: FormDoc[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErros((e) => ({ ...e, [key]: undefined }));
  };

  const toggleFormato = (fmt: string) => {
    const atual = parseFormatos(form.tipoArquivo);
    const prox = atual.includes(fmt) ? atual.filter((f) => f !== fmt) : [...atual, fmt];
    setForm((f) => ({ ...f, tipoArquivo: prox.join(", ") }));
    setErros((e) => ({ ...e, formatos: undefined }));
  };

  const abrirNovo = () => {
    if (!exigirFranquia("Você está com Toda a Rede selecionado. Escolha uma franquia na barra acima — os documentos exigidos são configuração de cada unidade.")) return;
    setEditandoId(null);
    setForm({ ...DEFAULT_FORM, ordem: (ordenados.at(-1)?.ordem ?? 0) + 1 });
    setErros({});
    setModalAberto(true);
  };

  const abrirEditar = (tipo: TipoDocumento) => {
    // tenantId não é editável (fica fora do payload de update).
    const { id, tenantId: _dono, ...rest } = tipo;
    setEditandoId(id);
    setForm({ ...DEFAULT_FORM, ...rest, descricao: rest.descricao ?? "" });
    setErros({});
    setModalAberto(true);
  };

  const validar = (): boolean => {
    const e: Erros = {};
    if (!form.nome.trim()) e.nome = "Informe o nome do documento.";
    if (formatos.length === 0) e.formatos = "Selecione ao menos um formato.";
    if (!form.quantidadeArquivos || form.quantidadeArquivos < 1) e.quantidadeArquivos = "Mínimo 1.";
    if (!form.tamanhoMaximoMb || form.tamanhoMaximoMb < 1) e.tamanhoMaximoMb = "Mínimo 1 MB.";
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const salvar = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    if (salvando || !validar()) return;
    const payload: FormDoc = { ...form, nome: form.nome.trim(), descricao: form.descricao.trim(), tipoArquivo: formatos.join(", ") };
    setSalvando(true);
    try {
      if (editandoId) {
        const atualizado = await tiposDocumentoService.update(editandoId, payload);
        if (atualizado) setTipos((prev) => prev.map((t) => (t.id === editandoId ? atualizado : t)));
        toast({ variant: "success", title: "Documento atualizado", description: `${payload.nome} foi salvo.` });
      } else {
        const novo = await tiposDocumentoService.create(payload, tenantId || undefined);
        setTipos((prev) => [...prev, novo]);
        toast({ variant: "success", title: "Documento criado", description: `${payload.nome} agora é pedido no app do motorista.` });
      }
      setModalAberto(false);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: msgErro(e, "Não foi possível salvar o documento.") });
    } finally {
      setSalvando(false);
    }
  };

  const confirmarRemocao = async () => {
    if (!paraRemover) return;
    setRemovendo(true);
    try {
      await tiposDocumentoService.remove(paraRemover.id);
      setTipos((prev) => prev.filter((t) => t.id !== paraRemover.id));
      toast({ variant: "success", title: "Documento removido", description: `${paraRemover.nome} não será mais pedido.` });
      setParaRemover(null);
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao remover", description: msgErro(e, "Não foi possível remover o documento.") });
    } finally {
      setRemovendo(false);
    }
  };

  const toggleAtivo = async (tipo: TipoDocumento) => {
    setOcupado(tipo.id);
    try {
      const atualizado = await tiposDocumentoService.update(tipo.id, { ativo: !tipo.ativo });
      if (atualizado) setTipos((prev) => prev.map((t) => (t.id === tipo.id ? atualizado : t)));
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao alterar status", description: msgErro(e, "Não foi possível alterar o status.") });
    } finally {
      setOcupado(null);
    }
  };

  const mover = async (tipo: TipoDocumento, direcao: -1 | 1) => {
    const grupo = irmaos(tipo);
    const idx = grupo.findIndex((t) => t.id === tipo.id);
    const vizinho = grupo[idx + direcao];
    if (!vizinho) return;
    setOcupado(tipo.id);
    try {
      await tiposDocumentoService.update(tipo.id, { ordem: vizinho.ordem });
      await tiposDocumentoService.update(vizinho.id, { ordem: tipo.ordem });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro ao reordenar", description: msgErro(e, "Não foi possível alterar a ordem.") });
    } finally {
      setOcupado(null);
      load();
    }
  };

  const iconBtn = "flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Documentos Obrigatórios"
        subtitle="Defina quais documentos serão exigidos no aplicativo do motorista."
        helpKey="motoristas.documentos_obrigatorios"
        back
        actions={
          <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Plus size={16} /> Novo Documento
          </button>
        }
      />
      <MotoristasTopNav />

      {precisaFranquia && (
        <AvisoFranquiaObrigatoria>
          Você está com <strong>Toda a Rede</strong> selecionado — a lista mostra os documentos de todas as unidades. Para cadastrar um documento, escolha uma franquia na barra acima.
        </AvisoFranquiaObrigatoria>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={<FileText size={16} />} label="Documentos" value={stats.total} />
        <StatTile icon={<ShieldCheck size={16} />} label="Obrigatórios ativos" value={stats.obrigatorios} accent="#10B981" />
        <StatTile icon={<CalendarClock size={16} />} label="Com vencimento" value={stats.vencimento} accent="#F59E0B" />
        <StatTile icon={<Layers size={16} />} label="Inativos" value={stats.inativos} accent="#737373" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="w-24 px-4 py-3">Ordem</th>
              {mostrarFranquia && <th className="px-4 py-3">Franquia</th>}
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Arquivos</th>
              <th className="px-4 py-3">Regras</th>
              <th className="px-4 py-3">Ativo</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={colunas} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : ordenados.length === 0 ? (
              <tr>
                <td colSpan={colunas} className="px-4 py-12 text-center">
                  <FileText size={28} className="mx-auto mb-2 text-neutral-600" />
                  <p className="font-semibold text-neutral-300">Nenhum documento configurado</p>
                  <p className="mt-1 text-xs text-neutral-500">Cadastre os documentos que o motorista precisa enviar pelo aplicativo (ex.: CNH, comprovante de residência).</p>
                  {!precisaFranquia && (
                    <button onClick={abrirNovo} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
                      <Plus size={15} /> Novo Documento
                    </button>
                  )}
                </td>
              </tr>
            ) : ordenados.map((tipo) => {
              const grupo = irmaos(tipo);
              const pos = grupo.findIndex((t) => t.id === tipo.id);
              return (
              <tr key={tipo.id} className={`border-b border-neutral-800 transition hover:bg-neutral-900/60 ${tipo.ativo ? "" : "opacity-60"}`}>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex items-center gap-1">
                    <span className="w-5 text-center font-semibold text-neutral-300">{tipo.ordem}</span>
                    <div className="flex flex-col">
                      <button aria-label={`Subir ${tipo.nome}`} disabled={pos === 0 || ocupado !== null} onClick={() => void mover(tipo, -1)} className="text-neutral-500 transition hover:text-white disabled:opacity-25 disabled:hover:text-neutral-500"><ChevronUp size={14} /></button>
                      <button aria-label={`Descer ${tipo.nome}`} disabled={pos === grupo.length - 1 || ocupado !== null} onClick={() => void mover(tipo, 1)} className="text-neutral-500 transition hover:text-white disabled:opacity-25 disabled:hover:text-neutral-500"><ChevronDown size={14} /></button>
                    </div>
                  </div>
                </td>
                {mostrarFranquia && (
                  <td className="px-4 py-2.5 align-middle">
                    <span className="inline-flex max-w-[180px] truncate rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-xs font-semibold text-neutral-300" title={nomeFranquia(tipo.tenantId)}>
                      {nomeFranquia(tipo.tenantId)}
                    </span>
                  </td>
                )}
                <td className="px-4 py-2.5 align-middle">
                  <p className="flex items-center gap-2 font-semibold text-white">
                    {tipo.nome}
                    {tipo.obrigatorio
                      ? <span className="rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Obrigatório</span>
                      : <span className="rounded-full border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-[11px] font-semibold text-neutral-400">Opcional</span>}
                  </p>
                  {tipo.descricao && <p className="mt-0.5 max-w-md text-xs text-neutral-500">{tipo.descricao}</p>}
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex flex-wrap gap-1">
                    {parseFormatos(tipo.tipoArquivo).map((f) => (
                      <span key={f} className="rounded border border-blue-800/40 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-blue-300">{f}</span>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {tipo.quantidadeArquivos} {tipo.quantidadeArquivos === 1 ? "arquivo" : "arquivos"} · até {tipo.tamanhoMaximoMb} MB
                  </p>
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex flex-wrap gap-1">
                    {tipo.exigirFrenteVerso && <RegraBadge icon={<Layers size={11} />} label="Frente e verso" />}
                    {tipo.controlarVencimento && <RegraBadge icon={<CalendarClock size={11} />} label="Vencimento" />}
                    {tipo.exigirAprovacaoManual && <RegraBadge icon={<CheckCircle2 size={11} />} label="Aprovação manual" />}
                    {tipo.permitirReenvio && <RegraBadge icon={<RefreshCw size={11} />} label="Reenvio" />}
                    {!tipo.exigirFrenteVerso && !tipo.controlarVencimento && !tipo.exigirAprovacaoManual && !tipo.permitirReenvio && <span className="text-neutral-600">—</span>}
                  </div>
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <Switch
                    aria-label={tipo.ativo ? `Desativar ${tipo.nome}` : `Ativar ${tipo.nome}`}
                    checked={tipo.ativo}
                    disabled={ocupado === tipo.id}
                    onCheckedChange={() => void toggleAtivo(tipo)}
                  />
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex justify-end gap-1.5">
                    <button title="Editar" aria-label={`Editar ${tipo.nome}`} onClick={() => abrirEditar(tipo)} className={`${iconBtn} hover:border-blue-500 hover:text-white`}><Edit3 size={14} /></button>
                    <button title="Remover" aria-label={`Remover ${tipo.nome}`} onClick={() => setParaRemover(tipo)} className={`${iconBtn} hover:border-red-500 hover:text-red-300`}><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ─── Formulário ─────────────────────────────────────────────────── */}
      <Dialog open={modalAberto} onOpenChange={(o) => !salvando && setModalAberto(o)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar Documento" : "Novo Documento"}</DialogTitle>
            <DialogDescription>Como este documento será pedido e validado no aplicativo do motorista.</DialogDescription>
          </DialogHeader>

          <form id="form-tipo-documento" onSubmit={(e) => void salvar(e)} className="space-y-5" noValidate>
            {/* Identificação */}
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Identificação</legend>
              <Input
                label="Nome do documento *"
                autoFocus
                maxLength={120}
                placeholder="Ex.: CNH com EAR"
                value={form.nome}
                error={erros.nome}
                onChange={(e) => set("nome", e.target.value)}
              />
              <Textarea
                label="Instrução para o motorista"
                rows={2}
                maxLength={300}
                placeholder="Ex.: Envie a CNH aberta, com a observação EAR visível e dentro da validade."
                value={form.descricao}
                onChange={(e) => set("descricao", e.target.value)}
              />
            </fieldset>

            {/* Arquivos */}
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Arquivos aceitos</legend>
              <div>
                <span className={labelCls}>Formatos *</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Formatos aceitos">
                  {opcoesFormato.map((fmt) => {
                    const ativo = formatos.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={ativo}
                        onClick={() => toggleFormato(fmt)}
                        className={`min-w-[64px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${ativo ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-400 hover:border-neutral-600"}`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
                {erros.formatos && <p className="mt-1 text-xs text-red-400">{erros.formatos}</p>}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="doc-qtd" className={labelCls}>Qtd. de arquivos *</label>
                  <NumberInput id="doc-qtd" decimal={false} value={form.quantidadeArquivos} onChange={(n) => set("quantidadeArquivos", n)} className={numCls(erros.quantidadeArquivos)} />
                  {erros.quantidadeArquivos && <p className="mt-1 text-xs text-red-400">{erros.quantidadeArquivos}</p>}
                </div>
                <div>
                  <label htmlFor="doc-tam" className={labelCls}>Tamanho máx. (MB) *</label>
                  <NumberInput id="doc-tam" decimal={false} value={form.tamanhoMaximoMb} onChange={(n) => set("tamanhoMaximoMb", n)} className={numCls(erros.tamanhoMaximoMb)} />
                  {erros.tamanhoMaximoMb && <p className="mt-1 text-xs text-red-400">{erros.tamanhoMaximoMb}</p>}
                </div>
                <div>
                  <label htmlFor="doc-ordem" className={labelCls}>Ordem no app</label>
                  <NumberInput id="doc-ordem" decimal={false} value={form.ordem} onChange={(n) => set("ordem", n)} className={numCls()} />
                </div>
              </div>
            </fieldset>

            {/* Regras */}
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Regras de validação</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {REGRAS.map((r) => (
                  <label key={r.key} className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 transition hover:border-neutral-600">
                    <span>
                      <span className="block text-sm text-neutral-200">{r.label}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-neutral-500">{r.descricao}</span>
                    </span>
                    <Switch className="mt-0.5" checked={form[r.key] as boolean} onCheckedChange={(v) => set(r.key, v as never)} />
                  </label>
                ))}
              </div>
            </fieldset>
          </form>

          <DialogFooter>
            <button type="button" disabled={salvando} onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900 disabled:opacity-50">Cancelar</button>
            <button type="submit" form="form-tipo-documento" disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
              {salvando ? "Salvando..." : editandoId ? "Salvar Alterações" : "Criar Documento"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Confirmação de remoção ─────────────────────────────────────── */}
      <Dialog open={!!paraRemover} onOpenChange={(o) => !o && !removendo && setParaRemover(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover documento?</DialogTitle>
            <DialogDescription>
              <strong className="text-neutral-200">{paraRemover?.nome}</strong> deixa de ser pedido no aplicativo. Se só quiser pausar a exigência, desative-o em vez de remover.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" disabled={removendo} onClick={() => setParaRemover(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900 disabled:opacity-50">Cancelar</button>
            <button type="button" disabled={removendo} onClick={() => void confirmarRemocao()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-50">
              {removendo ? "Removendo..." : "Remover"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DocumentosObrigatorios;
