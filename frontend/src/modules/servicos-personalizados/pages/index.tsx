import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Car, Clock, Pencil, Plus, Search, Sparkles, Trash2, TrendingUp, Users, X, type LucideIcon } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../components/AvisoFranquiaObrigatoria";
import NumberInput from "../../../components/ui/number-input";
import CardGlow from "../../../components/ui/card-glow";
import ServicosTopNav from "../components/ServicosTopNav";
import IconeServico from "../components/IconeServico";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useTenantObrigatorio } from "../../../hooks/useTenantObrigatorio";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { useToast } from "../../../components/ui/toast";
import {
  servicosService, mensagemErro, brl, ICONES_SERVICO, CORES_SERVICO,
  type ServicoPersonalizado, type ServicoForm,
} from "../../../services/servicos-personalizados.service";

const FORM_VAZIO: ServicoForm = { nome: "", descricao: "", icone: "Wifi", cor: CORES_SERVICO[0], valor: 0, ativo: true };

/* ─── Painel lateral de criar/editar ─────────────────────────────────────── */

const PainelServico: React.FC<{
  inicial: ServicoPersonalizado | null;
  onFechar: () => void;
  onSalvar: (f: ServicoForm) => Promise<void>;
}> = ({ inicial, onFechar, onSalvar }) => {
  const [form, setForm] = useState<ServicoForm>(() => inicial
    ? { nome: inicial.nome, descricao: inicial.descricao ?? "", icone: inicial.icone, cor: inicial.cor, valor: inicial.valor, ativo: inicial.status === "ATIVO" }
    : FORM_VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const set = <K extends keyof ServicoForm>(k: K, v: ServicoForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return setErro("Informe o nome do serviço.");
    if (!(form.valor >= 0.01 && form.valor <= 999.99)) return setErro("Informe o preço do serviço (entre R$ 0,01 e R$ 999,99).");
    setErro(null);
    setSalvando(true);
    try {
      await onSalvar(form);
    } catch (err) {
      setErro(mensagemErro(err, "Não foi possível salvar o serviço."));
    } finally {
      setSalvando(false);
    }
  };

  // Portal no <body>: o conteúdo da página fica numa camada abaixo do cabeçalho e do menu.
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) onFechar(); }}>
      <form onSubmit={salvar} role="dialog" aria-modal="true" aria-labelledby="titulo-servico"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950 shadow-2xl animate-fade-in">
        <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4">
          <h2 id="titulo-servico" className="text-lg font-semibold">{inicial ? "Editar serviço" : "Novo serviço"}</h2>
          <button type="button" onClick={onFechar} disabled={salvando} aria-label="Fechar" className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Prévia de como aparece no app */}
          <div className="flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${form.cor}22`, color: form.cor }}>
              <IconeServico nome={form.icone} size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{form.nome.trim() || "Nome do serviço"}</p>
              <p className="truncate text-xs text-neutral-400">{form.descricao.trim() || "Como o passageiro vê no app"}</p>
            </div>
            <span className="text-sm font-bold text-emerald-300">+ {brl(form.valor || 0)}</span>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-neutral-300">Nome</span>
            <input value={form.nome} onChange={(e) => set("nome", e.target.value)} maxLength={60} autoFocus placeholder="Ex.: Wi-Fi a bordo"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none" />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-neutral-300">Descrição <span className="text-neutral-500">(opcional)</span></span>
            <textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} maxLength={240} rows={2} placeholder="Ex.: Internet grátis durante a corrida"
              className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none" />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-neutral-300">Preço fixo</span>
            <div className="flex items-center rounded-lg border border-neutral-700 bg-neutral-900 focus-within:border-[#0055FF]">
              <span className="pl-3 text-sm text-neutral-400">R$</span>
              <NumberInput value={form.valor} onChange={(n) => set("valor", n)} min={0} max={999.99} step={0.5} placeholder="8,00"
                className="w-full bg-transparent px-2 py-2 text-sm outline-none" />
            </div>
            <span className="block text-xs text-neutral-500">Somado ao valor da corrida quando o passageiro escolhe o serviço.</span>
          </label>

          <div className="space-y-1.5">
            <span className="text-sm font-medium text-neutral-300">Ícone</span>
            <div className="grid grid-cols-8 gap-1.5">
              {ICONES_SERVICO.map((nome) => (
                <button key={nome} type="button" onClick={() => set("icone", nome)} aria-label={nome} aria-pressed={form.icone === nome}
                  className={`flex aspect-square items-center justify-center rounded-lg border transition ${form.icone === nome ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white"}`}>
                  <IconeServico nome={nome} size={17} />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-sm font-medium text-neutral-300">Cor</span>
            <div className="flex flex-wrap gap-2">
              {CORES_SERVICO.map((cor) => (
                <button key={cor} type="button" onClick={() => set("cor", cor)} aria-label={`Cor ${cor}`} aria-pressed={form.cor === cor}
                  className={`h-8 w-8 rounded-full border-2 transition ${form.cor === cor ? "scale-110 border-white" : "border-transparent"}`} style={{ backgroundColor: cor }} />
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-neutral-800 p-4">
            <span>
              <span className="block text-sm font-medium">Disponível no app</span>
              <span className="block text-xs text-neutral-500">
                {inicial ? "Desligado, o serviço some do app do passageiro." : "Ao salvar ligado, os motoristas são avisados para ativar o serviço."}
              </span>
            </span>
            <input type="checkbox" className="peer sr-only" checked={form.ativo} onChange={(e) => set("ativo", e.target.checked)} />
            <span aria-hidden className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-[#0055FF] ${form.ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${form.ativo ? "left-[22px]" : "left-0.5"}`} />
            </span>
          </label>

          {erro && <p role="alert" className="rounded-lg border border-red-800/40 bg-red-950/30 px-3 py-2 text-sm text-red-300">{erro}</p>}
        </div>

        <div className="flex gap-2 border-t border-neutral-800 px-6 py-4">
          <button type="button" onClick={onFechar} disabled={salvando} className="flex-1 rounded-xl border border-neutral-700 px-4 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-800">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="flex-1 rounded-xl bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-60">
            {salvando ? "Salvando..." : inicial ? "Salvar" : "Criar serviço"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
};

/* ─── Cartão do serviço ───────────────────────────────────────────────────── */

function tempoDesde(iso: string | null): string {
  if (!iso) return "Ainda não usado";
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return "Usado hoje";
  if (dias === 1) return "Usado ontem";
  if (dias < 30) return `Usado há ${dias} dias`;
  return `Último uso em ${new Date(iso).toLocaleDateString("pt-BR")}`;
}

const Metrica: React.FC<{ icone: LucideIcon; rotulo: string; valor: string; dica: string }> = ({ icone: Icone, rotulo, valor, dica }) => (
  <div title={dica} className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-500"><Icone size={11} /> {rotulo}</p>
    <p className="mt-1 truncate text-sm font-bold tabular-nums">{valor}</p>
  </div>
);

const CartaoServico: React.FC<{
  servico: ServicoPersonalizado;
  podeEditar: boolean;
  ocupado: boolean;
  onAlternar: () => void;
  onEditar: () => void;
  onExcluir: () => void;
}> = ({ servico: s, podeEditar, ocupado, onAlternar, onEditar, onExcluir }) => {
  const ativo = s.status === "ATIVO";
  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-neutral-700 hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] ${ativo ? "" : "saturate-[0.35]"}`}>
      <CardGlow accent={s.cor} secondary={ativo ? s.cor : undefined} />
      <div className="relative flex flex-1 flex-col">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset transition duration-300 group-hover:scale-105"
            style={{ background: `linear-gradient(135deg, ${s.cor}40, ${s.cor}10)`, color: s.cor, boxShadow: `0 8px 24px -10px ${s.cor}`, ["--tw-ring-color" as string]: `${s.cor}55` }}>
            <IconeServico nome={s.icone} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold">{s.nome}</h3>
            <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ativo ? "bg-emerald-500/10 text-emerald-300" : "bg-neutral-500/15 text-neutral-400"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${ativo ? "animate-pulse bg-emerald-400" : "bg-neutral-500"}`} />
              {ativo ? "Disponível no app" : "Pausado"}
            </span>
          </div>
          <button role="switch" aria-checked={ativo} aria-label={ativo ? `Pausar ${s.nome}` : `Ativar ${s.nome}`}
            disabled={!podeEditar || ocupado} onClick={onAlternar} title={ativo ? "Pausar (some do app)" : "Ativar no app"}
            className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ativo ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </div>

        <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-neutral-400">{s.descricao || "Sem descrição."}</p>

        <div className="mt-4 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight tabular-nums">{brl(s.valor)}</span>
          <span className="text-xs text-neutral-500">por corrida</span>
        </div>

        <div className="mb-4 mt-4 grid grid-cols-3 gap-2">
          <Metrica icone={Users} rotulo="Motoristas" valor={String(s.motoristasAceitaram)} dica="Motoristas que ativaram este serviço" />
          <Metrica icone={Car} rotulo="Corridas" valor={String(s.corridas30d)} dica="Corridas finalizadas com o serviço nos últimos 30 dias" />
          <Metrica icone={TrendingUp} rotulo="Receita" valor={brl(s.receita30d)} dica="Valor cobrado pelo serviço nos últimos 30 dias" />
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-4">
          <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500"><Clock size={12} /> {tempoDesde(s.ultimoUso)} · 30 dias</span>
          {podeEditar && (
            <div className="flex gap-1.5">
              <button onClick={onEditar} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900/60 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:text-white">
                <Pencil size={12} /> Editar
              </button>
              <button onClick={onExcluir} aria-label={`Excluir ${s.nome}`} className="inline-flex items-center rounded-lg border border-neutral-700 bg-neutral-900/60 px-2.5 py-1.5 text-neutral-400 transition hover:border-red-800 hover:bg-red-950/40 hover:text-red-300">
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

/* ─── Tela ───────────────────────────────────────────────────────────────── */

const ServicosPersonalizados: React.FC = () => {
  const rede = useRedeVisao();
  const { toast } = useToast();
  const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();
  const tenantId = rede.tenantId;

  const [servicos, setServicos] = useState<ServicoPersonalizado[]>([]);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [painel, setPainel] = useState<{ servico: ServicoPersonalizado | null } | null>(null);
  const [excluindo, setExcluindo] = useState<ServicoPersonalizado | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const { loading, recarregar } = useCarregamento(async (ativo) => {
    setErroCarga(null);
    try {
      const lista = await servicosService.listar(tenantId || undefined);
      if (ativo()) setServicos(lista);
    } catch (e) {
      if (ativo()) setErroCarga(mensagemErro(e, "Não foi possível carregar os serviços."));
    }
  }, [tenantId]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return q ? servicos.filter((s) => s.nome.toLowerCase().includes(q) || (s.descricao ?? "").toLowerCase().includes(q)) : servicos;
  }, [servicos, busca]);

  const ativos = servicos.filter((s) => s.status === "ATIVO").length;
  const podeEditar = !precisaFranquia;

  const abrirNovo = () => { if (exigirFranquia()) setPainel({ servico: null }); };

  const salvar = async (f: ServicoForm) => {
    const editando = painel?.servico;
    if (editando) await servicosService.atualizar(editando.id, f);
    else await servicosService.criar(tenantId as string, f);
    setPainel(null);
    toast({
      title: editando ? "Serviço atualizado" : "Serviço criado",
      description: !editando && f.ativo ? "Já aparece no app. Os motoristas foram avisados para ativar." : undefined,
      variant: "success",
    });
    await recarregar();
  };

  const alternarAtivo = async (s: ServicoPersonalizado) => {
    const novo = s.status === "ATIVO" ? "INATIVO" : "ATIVO";
    setOcupado(s.id);
    setServicos((lista) => lista.map((x) => (x.id === s.id ? { ...x, status: novo } : x)));
    try {
      await servicosService.definirStatus(s.id, novo);
      if (novo === "ATIVO") toast({ title: `${s.nome} ativado`, description: "Os motoristas que ainda não oferecem foram avisados.", variant: "success" });
    } catch (e) {
      toast({ title: "Não foi possível alterar", description: mensagemErro(e, "Tente novamente."), variant: "destructive" });
      await recarregar();
    } finally {
      setOcupado(null);
    }
  };

  const confirmarExclusao = async () => {
    if (!excluindo) return;
    const s = excluindo;
    setOcupado(s.id);
    try {
      // Arquiva (não apaga): corridas antigas continuam mostrando o serviço no recibo.
      await servicosService.definirStatus(s.id, "ARQUIVADO");
      setServicos((lista) => lista.filter((x) => x.id !== s.id));
      toast({ title: "Serviço excluído", description: `${s.nome} saiu do app do passageiro e do motorista.`, variant: "success" });
    } catch (e) {
      toast({ title: "Não foi possível excluir", description: mensagemErro(e, "Tente novamente."), variant: "destructive" });
    } finally {
      setOcupado(null);
      setExcluindo(null);
    }
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Serviços Personalizados</h1>
          <p className="text-sm text-neutral-400">
            Extras com preço fixo que o passageiro escolhe no app e que somam no valor da corrida. O motorista ativa os que oferece.
          </p>
        </div>
        <button onClick={abrirNovo} title={precisaFranquia ? "Selecione uma franquia na barra Visualização da Rede" : undefined}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
          <Plus size={16} /> Novo serviço
        </button>
      </div>

      <ServicosTopNav />

      <RedeVisaoBar />
      {precisaFranquia && <AvisoFranquiaObrigatoria />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-neutral-400">
          <span className="font-semibold text-white">{servicos.length}</span> {servicos.length === 1 ? "serviço" : "serviços"}
          {" · "}<span className="font-semibold text-emerald-300">{ativos}</span> {ativos === 1 ? "disponível" : "disponíveis"} no app
        </p>
        <div className="relative sm:w-72">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar serviço"
            className="w-full rounded-lg border border-neutral-800 bg-neutral-900 py-2 pl-9 pr-3 text-sm outline-none" />
        </div>
      </div>

      {erroCarga && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">{erroCarga}</div>}

      {loading && servicos.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl border border-neutral-800 bg-neutral-900/50" />)}
        </div>
      ) : filtrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-800 px-6 py-14 text-center">
          <Sparkles className="mx-auto mb-3 text-neutral-600" size={30} />
          <p className="font-semibold">{busca ? "Nenhum serviço encontrado" : "Nenhum serviço criado ainda"}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-500">
            {busca ? "Tente outro nome." : "Crie extras como Wi-Fi, Pet ou Cadeirinha infantil para aumentar a receita das corridas."}
          </p>
          {!busca && podeEditar && (
            <button onClick={abrirNovo} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold hover:bg-[#1A6BFF]">
              <Plus size={15} /> Criar primeiro serviço
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtrados.map((s) => (
            <CartaoServico key={s.id} servico={s} podeEditar={podeEditar} ocupado={ocupado === s.id}
              onAlternar={() => alternarAtivo(s)} onEditar={() => setPainel({ servico: s })} onExcluir={() => setExcluindo(s)} />
          ))}
        </div>
      )}

      {painel && <PainelServico inicial={painel.servico} onFechar={() => setPainel(null)} onSalvar={salvar} />}

      {excluindo && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" aria-labelledby="titulo-excluir" className="w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
            <h2 id="titulo-excluir" className="text-lg font-semibold">Excluir {excluindo.nome}?</h2>
            <p className="mt-2 text-sm text-neutral-400">
              O serviço sai do app do passageiro e da lista dos motoristas. Corridas já feitas continuam mostrando o serviço no recibo.
            </p>
            <div className="mt-6 flex gap-2">
              <button onClick={() => setExcluindo(null)} disabled={ocupado === excluindo.id} className="flex-1 rounded-xl border border-neutral-700 py-2.5 text-sm font-semibold hover:bg-neutral-800">Cancelar</button>
              <button onClick={confirmarExclusao} disabled={ocupado === excluindo.id} className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold hover:bg-red-500 disabled:opacity-60">
                {ocupado === excluindo.id ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

export default ServicosPersonalizados;
