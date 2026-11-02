import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Save, XCircle } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useToast } from "../../../../components/ui/toast";
import NumberInput from "../../../../components/ui/number-input";
import { ServicosPageHeader, ServicosTopNav, SectionCard, Toggle, ServicoIcon, FranquiaGuard } from "../../components/shared";
import {
  servicosPersonalizadosService, categoriasServicoService, servicoVazio, mensagemErroServicos,
  Servico, CategoriaServico, DisponibilidadeAlvo, CORES_SERVICO, ICONES_SERVICO,
} from "../../../../services/servicos-personalizados-mock.service";
import { useCarregamento } from "../../../../hooks/useCarregamento";

type FormState = Omit<Servico, "id" | "criadoEm" | "atualizadoEm"> & { id?: string };

const DISPONIBILIDADE: { value: DisponibilidadeAlvo; label: string }[] = [
  { value: "PASSAGEIRO", label: "Passageiro" },
  { value: "MOTORISTA", label: "Motorista" },
  { value: "AMBOS", label: "Ambos" },
];

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";
const labelCls = "mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400";

const ServicoFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { toast } = useToast();
  const isEdit = !!id;

  const [form, setForm] = useState<FormState | null>(null);
  const [categorias, setCategorias] = useState<CategoriaServico[]>([]);
  const [salvando, setSalvando] = useState(false);

  const { loading } = useCarregamento(() => {
    const tid = rede.tenantId ?? rede.tenants[0]?.id ?? "";
    return Promise.all([
      categoriasServicoService.list(rede.tenantId),
      isEdit ? servicosPersonalizadosService.get(id!) : Promise.resolve(null),
    ]).then(([cats, svc]) => {
      setCategorias(cats);
      setForm(svc ? { ...svc } : { ...servicoVazio(tid) });
    });
  }, [id, isEdit, rede.tenantId]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const validar = (): string | null => {
    if (!form) return "Formulário não carregado.";
    if (!form.nome.trim()) return "Informe o nome do serviço.";
    if (!form.tenantId) return "Franquia não identificada.";
    return null;
  };

  const salvar = async () => {
    const erro = validar();
    if (erro || !form) { toast({ variant: "destructive", title: "Verifique o formulário", description: erro ?? "" }); return; }
    setSalvando(true);
    try {
      if (isEdit) {
        await servicosPersonalizadosService.update(id!, form, user?.name);
        toast({ variant: "success", title: "Serviço atualizado", description: `“${form.nome}” salvo com sucesso.` });
      } else {
        await servicosPersonalizadosService.create(form, user?.name);
        toast({ variant: "success", title: "Serviço criado", description: `“${form.nome}” adicionado ao catálogo.` });
      }
      navigate("/servicos-personalizados/servicos");
    } catch (error) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: mensagemErroServicos(error, "Não foi possível salvar o serviço.") });
    } finally {
      setSalvando(false);
    }
  };

  if (loading || !form) return <div className="p-6 text-white">Carregando...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader title={isEdit ? "Editar Serviço" : "Novo Serviço"} subtitle={isEdit ? form.nome : "Cadastre um novo serviço adicional."} back />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        {/* Dados Básicos */}
        <SectionCard title="Dados Básicos">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className={labelCls}>Nome</label><input value={form.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex: Pet" className={inputCls} /></div>
            <div><label className={labelCls}>Nome Interno</label><input value={form.nomeInterno} onChange={(e) => set("nomeInterno", e.target.value)} placeholder="pet" className={inputCls} /></div>
            <div><label className={labelCls}>Código</label><input value={form.codigo} onChange={(e) => set("codigo", e.target.value.toUpperCase())} placeholder="PET" className={inputCls} /></div>
            <div>
              <label className={labelCls}>Agrupamento</label>
              <select value={form.categoriaId ?? ""} onChange={(e) => set("categoriaId", e.target.value || null)} className={inputCls}>
                <option value="">Selecione...</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-neutral-500">Só organização visual no catálogo. A compatibilidade com categorias de corrida fica na aba “Compatibilidades”.</p>
            </div>
            <div className="sm:col-span-2"><label className={labelCls}>Descrição</label><textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} rows={2} placeholder="Descreva o serviço para passageiros e motoristas." className={`${inputCls} resize-none`} /></div>
            <div><label className={labelCls}>Ordem de Exibição</label><NumberInput value={form.ordem} onChange={(n) => set("ordem", n)} decimal={false} className={inputCls} /></div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Ícone</label>
              <div className="flex flex-wrap gap-1.5">
                {ICONES_SERVICO.map((ic) => (
                  <button key={ic} type="button" onClick={() => set("icone", ic)} className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${form.icone === ic ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-400 hover:border-neutral-600"}`}>
                    <ServicoIcon name={ic} size={16} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>Cor</label>
              <div className="flex flex-wrap gap-1.5">
                {CORES_SERVICO.map((c) => (
                  <button key={c} type="button" onClick={() => set("cor", c)} className={`h-9 w-9 rounded-lg border-2 transition ${form.cor === c ? "border-white" : "border-transparent"}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Disponibilidade + Status */}
        <div className="grid gap-4 sm:grid-cols-2">
          <SectionCard title="Disponibilidade" description="Quem pode contratar/oferecer este serviço.">
            <div className="flex gap-2">
              {DISPONIBILIDADE.map((d) => (
                <button key={d.value} type="button" onClick={() => set("disponibilidade", d.value)} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition ${form.disponibilidade === d.value ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
                  {d.label}
                </button>
              ))}
            </div>
          </SectionCard>
          <SectionCard title="Status">
            <div className="flex gap-2">
              <button type="button" onClick={() => set("status", "ATIVO")} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition ${form.status === "ATIVO" ? "border-emerald-600 bg-emerald-500/15 text-emerald-200" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>Ativo</button>
              <button type="button" onClick={() => set("status", "INATIVO")} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition ${form.status === "INATIVO" ? "border-neutral-500 bg-neutral-700/40 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>Inativo</button>
            </div>
          </SectionCard>
        </div>

        {/* Recursos Adicionais */}
        <SectionCard title="Recursos Adicionais" description="Ative apenas os recursos necessários para este serviço.">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Upload de Fotos */}
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <Toggle checked={form.uploadFotos.exigir} onChange={(v) => set("uploadFotos", { ...form.uploadFotos, exigir: v })} label="Exigir Upload de Fotos" />
              {form.uploadFotos.exigir && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div><label className={labelCls}>Qtd. Mínima</label><NumberInput value={form.uploadFotos.minimo} onChange={(n) => set("uploadFotos", { ...form.uploadFotos, minimo: n })} decimal={false} className={inputCls} /></div>
                  <div><label className={labelCls}>Qtd. Máxima</label><NumberInput value={form.uploadFotos.maximo} onChange={(n) => set("uploadFotos", { ...form.uploadFotos, maximo: n })} decimal={false} className={inputCls} /></div>
                  <div><label className={labelCls}>Formatos</label><input value={form.uploadFotos.formatos} onChange={(e) => set("uploadFotos", { ...form.uploadFotos, formatos: e.target.value })} className={inputCls} /></div>
                  <div><label className={labelCls}>Tamanho Máx (MB)</label><NumberInput value={form.uploadFotos.tamanhoMaxMb} onChange={(n) => set("uploadFotos", { ...form.uploadFotos, tamanhoMaxMb: n })} className={inputCls} /></div>
                </div>
              )}
            </div>

            {/* Aprovação Operacional */}
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <Toggle checked={form.aprovacao.exigir} onChange={(v) => set("aprovacao", { ...form.aprovacao, exigir: v })} label="Exigir Aprovação Operacional" />
              {form.aprovacao.exigir && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="col-span-2"><label className={labelCls}>Responsável</label><input value={form.aprovacao.responsavel} onChange={(e) => set("aprovacao", { ...form.aprovacao, responsavel: e.target.value })} placeholder="Setor/Pessoa" className={inputCls} /></div>
                  <div><label className={labelCls}>Prazo Máx (h)</label><NumberInput value={form.aprovacao.prazoHoras} onChange={(n) => set("aprovacao", { ...form.aprovacao, prazoHoras: n })} decimal={false} className={inputCls} /></div>
                  <div className="flex items-end"><Toggle checked={form.aprovacao.notificar} onChange={(v) => set("aprovacao", { ...form.aprovacao, notificar: v })} label="Notificação automática" /></div>
                </div>
              )}
            </div>

            {/* Multa */}
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <Toggle checked={form.multa.aplicar} onChange={(v) => set("multa", { ...form.multa, aplicar: v })} label="Aplicar Multa por Cancelamento" />
              {form.multa.aplicar && (
                <div className="mt-3"><label className={labelCls}>Valor da Multa (R$)</label><NumberInput value={form.multa.valor} onChange={(n) => set("multa", { ...form.multa, valor: n })} className={inputCls} /></div>
              )}
            </div>

            {/* Toggles simples */}
            <div className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <Toggle checked={form.permitirAgendamento} onChange={(v) => set("permitirAgendamento", v)} label="Permitir Agendamento" />
              <Toggle checked={form.obrigatorio} onChange={(v) => set("obrigatorio", v)} label="Tornar Serviço Obrigatório" />
              <Toggle checked={form.solicitarObservacao} onChange={(v) => set("solicitarObservacao", v)} label="Solicitar Observação" />
              <Toggle checked={form.permitirAnexos} onChange={(v) => set("permitirAnexos", v)} label="Permitir Anexos" />
              <Toggle checked={form.exigirConfirmacaoMotorista} onChange={(v) => set("exigirConfirmacaoMotorista", v)} label="Exigir Confirmação do Motorista" />
              <Toggle checked={form.exigirConfirmacaoPassageiro} onChange={(v) => set("exigirConfirmacaoPassageiro", v)} label="Exigir Confirmação do Passageiro" />
            </div>
          </div>
        </SectionCard>

        {/* Barra de ação */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
          <button type="button" onClick={() => navigate("/servicos-personalizados/servicos")} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><XCircle size={15} /> Cancelar</button>
          <button type="button" onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Save size={15} /> {salvando ? "Salvando..." : isEdit ? "Salvar Alterações" : "Criar Serviço"}</button>
        </div>
      </FranquiaGuard>
    </div>
  );
};

export default ServicoFormPage;
