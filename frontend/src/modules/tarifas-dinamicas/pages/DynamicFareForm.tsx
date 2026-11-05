import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, Info, Plus, Sparkles, TrendingUp, Trash2, Zap } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../../components/ui/tooltip';
import NumberInput from '../../../components/ui/number-input';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../contexts/AuthContext';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { DiaSemana, DIAS_SEMANA, FaixaHoraria, findOverlap, TipoAplicacao, toMinutes } from './data';

export interface DynamicFareFormValues {
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Inativo';
  dias: DiaSemana[];
  horarios: FaixaHoraria[];
  aplicacao: TipoAplicacao;
  categoriasIds: string[];
  prioridade: number;
  geofenceIds: string[];
  geoEscopo: 'QUALQUER' | 'ORIGEM' | 'DESTINO' | 'ORIGEM_OU_DESTINO';
  // F2-12 — só aplica com demanda alta (pedidos aguardando ÷ motoristas online). null = sempre.
  demandaMinima: number | null;
}

export interface DynamicFareFormProps {
  initialValue?: Partial<DynamicFareFormValues>;
  onSubmit: (form: DynamicFareFormValues) => Promise<void> | void;
  onCancel: () => void;
  submitLabel: string;
  /** tenant alvo — a Matriz passa a franquia selecionada; franqueado usa o próprio (default). */
  tenantId?: string;
}

const DEFAULT_FORM: DynamicFareFormValues = {
  nome: '',
  descricao: '',
  status: 'Ativo',
  dias: [],
  horarios: [],
  aplicacao: 'Todas',
  categoriasIds: [],
  prioridade: 0,
  geofenceIds: [],
  geoEscopo: 'QUALQUER',
  demandaMinima: null,
};

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function newHorario(): FaixaHoraria {
  return { id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, horaInicio: '06:00', horaFim: '08:00', percentual: 10, tipo: 'PERCENTUAL' as const, valorFixo: 0 };
}

/** Anima a transição de um número (ease-out cubic) para o efeito de contagem no simulador. */
function useCountUp(target: number, duration = 450): number {
  const [display, setDisplay] = useState(target);
  const state = useRef({ raf: 0, from: target, start: 0 });

  useEffect(() => {
    const s = state.current;
    s.from = display;
    s.start = 0;
    cancelAnimationFrame(s.raf);
    const tick = (t: number) => {
      if (!s.start) s.start = t;
      const p = Math.min(1, (t - s.start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(s.from + (target - s.from) * eased);
      if (p < 1) s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);

  return display;
}

const SectionHeader = ({ title, description, tooltip }: { title: string; description: string; tooltip: string }) => (
  <div className="flex items-start justify-between gap-4">
    <div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-neutral-400 mt-1">{description}</p>
    </div>
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="rounded-full p-2 bg-neutral-800 text-neutral-300 hover:bg-neutral-700 transition">
            <Info size={16} />
          </button>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  </div>
);

const DynamicFareForm: React.FC<DynamicFareFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel, tenantId: tenantIdProp }) => {
  const { user } = useAuth();
  const tenantId = tenantIdProp ?? user?.tenantId ?? undefined;

  const [form, setForm] = useState<DynamicFareFormValues>({ ...DEFAULT_FORM, ...initialValue });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const [accordionOpen, setAccordionOpen] = useState(false);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [simValorBase, setSimValorBase] = useState(20);

  useEffect(() => {
    serviceCategoriesService
      .list(tenantId, true)
      .then((list) => setCategories([...list].sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setCategories([]));
  }, [tenantId]);

  const handleChange = <K extends keyof DynamicFareFormValues>(field: K, value: DynamicFareFormValues[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const toggleDia = (dia: DiaSemana) => {
    setForm((prev) => ({
      ...prev,
      dias: prev.dias.includes(dia) ? prev.dias.filter((d) => d !== dia) : [...prev.dias, dia],
    }));
  };

  const semanaInteira = form.dias.length === DIAS_SEMANA.length;
  const toggleSemanaInteira = () => {
    handleChange('dias', semanaInteira ? [] : [...DIAS_SEMANA]);
  };

  const addHorario = () => {
    setForm((prev) => ({ ...prev, horarios: [...prev.horarios, newHorario()] }));
  };

  const duplicateHorario = (id: string) => {
    setForm((prev) => {
      const original = prev.horarios.find((h) => h.id === id);
      if (!original) return prev;
      return { ...prev, horarios: [...prev.horarios, { ...original, id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }] };
    });
  };

  const removeHorario = (id: string) => {
    setForm((prev) => ({ ...prev, horarios: prev.horarios.filter((h) => h.id !== id) }));
  };

  const updateHorario = (id: string, patch: Partial<FaixaHoraria>) => {
    setForm((prev) => ({ ...prev, horarios: prev.horarios.map((h) => (h.id === id ? { ...h, ...patch } : h)) }));
    setErrors((prev) => ({ ...prev, horarios: '' }));
  };

  const overlapMessage = useMemo(() => findOverlap(form.horarios), [form.horarios]);

  const toggleCategoria = (id: string) => {
    setForm((prev) => ({
      ...prev,
      categoriasIds: prev.categoriasIds.includes(id) ? prev.categoriasIds.filter((c) => c !== id) : [...prev.categoriasIds, id],
    }));
  };

  const categoriasSelecionadas = useMemo(
    () => categories.filter((c) => form.categoriasIds.includes(c.id)),
    [categories, form.categoriasIds]
  );

  // Simulação alinhada ao cálculo real do backend (`DynamicFaresService.calcularAcrescimoTotal`):
  // cada faixa horária desta regra é um cenário independente (a validação de
  // sobreposição garante que só uma incide por instante), aplicado nos dias já
  // configurados acima. A "maior tarifa" é o pico que o passageiro pode ver sob esta regra.
  const simulacao = useMemo(() => {
    const base = simValorBase || 0;
    const faixasOrdenadas = [...form.horarios].sort((a, b) => toMinutes(a.horaInicio) - toMinutes(b.horaInicio));
    const percentuais = faixasOrdenadas.map((h) => Number(h.percentual) || 0);
    const maiorPercentual = percentuais.length ? Math.max(...percentuais) : 0;
    const maiorValor = base * (1 + maiorPercentual / 100);
    return { base, faixasOrdenadas, maiorPercentual, maiorValor };
  }, [simValorBase, form.horarios]);

  const simuladorAtivo = form.status === 'Ativo' && form.horarios.length > 0;
  const peakAnimado = useCountUp(simuladorAtivo ? simulacao.maiorValor : 0);

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!form.nome.trim()) nextErrors.nome = 'Nome da regra é obrigatório';
    if (form.dias.length === 0) nextErrors.dias = 'Selecione ao menos um dia de aplicação';
    if (form.horarios.length === 0) nextErrors.horarios = 'Adicione ao menos uma faixa horária';
    else if (overlapMessage) nextErrors.horarios = overlapMessage;
    if (form.aplicacao === 'Especificas' && form.categoriasIds.length === 0) {
      nextErrors.categorias = 'Selecione ao menos uma categoria específica';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');

    if (!validate()) {
      setFormError('Revise os campos destacados abaixo antes de salvar a regra.');
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector('[data-invalid="true"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }

    setLoading(true);
    try {
      // F2-12 — campo vazio (0) = não depende de demanda.
      await onSubmit({ ...form, demandaMinima: form.demandaMinima || null });
    } catch (err) {
      const anyErr = err as { response?: { data?: { message?: string | string[] } }; message?: string };
      const apiMessage = anyErr?.response?.data?.message;
      setFormError(
        (Array.isArray(apiMessage) ? apiMessage.join(' · ') : apiMessage) ||
          anyErr?.message ||
          'Não foi possível salvar a regra. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5 text-white">
      {/* SEÇÃO 01 — INFORMAÇÕES DA REGRA */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Informações da Regra"
          description="Nome, descrição e status da regra de tarifa dinâmica."
          tooltip="O nome ajuda a identificar rapidamente a regra na listagem."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2">
          <div className="space-y-1.5" data-invalid={!!errors.nome}>
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome da Regra</label>
            <input
              value={form.nome}
              onChange={(e) => handleChange('nome', e.target.value)}
              placeholder="Pico Sexta Noite"
              className={cn(
                'w-full rounded-lg border px-3.5 py-2.5 bg-neutral-800 text-sm text-white outline-none transition',
                errors.nome ? 'border-red-500' : 'border-neutral-700 focus:border-blue-500'
              )}
            />
            {errors.nome && <p className="text-xs text-red-400">{errors.nome}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select
              value={form.status}
              onChange={(e) => handleChange('status', e.target.value as 'Ativo' | 'Inativo')}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            >
              <option value="Ativo">Ativo</option>
              <option value="Inativo">Inativo</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Prioridade</label>
            <input
              type="number" min={0} max={1000} step={1}
              value={form.prioridade}
              onChange={(e) => handleChange('prioridade', Math.min(1000, Math.max(0, parseInt(e.target.value, 10) || 0)))}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
            <p className="text-[11px] text-neutral-500">No modo <b>Prioridade</b> da operação, só a(s) regra(s) de maior prioridade entre as que casam entram no cálculo. No modo <b>Soma</b> (padrão) é ignorado.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Escopo geográfico</label>
            <select
              value={form.geoEscopo}
              onChange={(e) => handleChange('geoEscopo', e.target.value as DynamicFareFormValues['geoEscopo'])}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            >
              <option value="QUALQUER">Qualquer lugar</option>
              <option value="ORIGEM">Origem dentro das cercas</option>
              <option value="DESTINO">Destino dentro das cercas</option>
              <option value="ORIGEM_OU_DESTINO">Origem OU destino dentro das cercas</option>
            </select>
            {form.geoEscopo !== 'QUALQUER' && (
              <p className="text-[11px] text-amber-400">Vincule as cercas em <b>Cercas Geográficas</b> — sem cerca resolvível a regra não aplica.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Demanda mínima (pedidos por motorista)</label>
            <NumberInput
              value={form.demandaMinima}
              onChange={(n) => handleChange('demandaMinima', n || null)}
              placeholder="Sempre aplicar"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
            <p className="text-[11px] text-neutral-500">Em branco, a regra vale sempre no dia/horário. Preenchido (ex.: 1,5), só vale quando há pelo menos esse número de pedidos aguardando motorista (últimos 15 min) para cada motorista online da operação. Não vale para agendamentos.</p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
            <textarea
              value={form.descricao}
              onChange={(e) => handleChange('descricao', e.target.value)}
              rows={3}
              placeholder="Acréscimo aplicado durante horários de maior demanda."
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition resize-none focus:border-blue-500"
            />
          </div>
        </div>
      </section>

      {/* SEÇÃO 02 — DIAS DE APLICAÇÃO */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5" data-invalid={!!errors.dias}>
        <SectionHeader
          title="Dias de Aplicação"
          description="Selecione os dias da semana em que a regra deve ser aplicada."
          tooltip="É possível selecionar múltiplos dias ou a semana inteira."
        />

        {errors.dias && <p className="mt-3 text-xs text-red-400">{errors.dias}</p>}

        <div className="grid gap-3 mt-5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="flex items-center gap-3 rounded-lg border border-blue-500/40 bg-blue-500/5 px-3.5 py-2.5 text-sm text-blue-200 transition hover:border-blue-500">
            <input type="checkbox" checked={semanaInteira} onChange={toggleSemanaInteira} className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-blue-500" />
            Semana inteira
          </label>
          {DIAS_SEMANA.map((dia) => (
            <label key={dia} className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300 transition hover:border-blue-500">
              <input
                type="checkbox"
                checked={form.dias.includes(dia)}
                onChange={() => toggleDia(dia)}
                className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-blue-500"
              />
              {dia}
            </label>
          ))}
        </div>
      </section>

      {/* SEÇÃO 03 — FAIXAS HORÁRIAS */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5" data-invalid={!!errors.horarios}>
        <div className="flex items-start justify-between gap-4">
          <SectionHeader
            title="Faixas Horárias"
            description="Adicione uma ou mais faixas de horário com o percentual de acréscimo."
            tooltip="Faixas de horário não podem se sobrepor."
          />
        </div>

        {errors.horarios && (
          <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{errors.horarios}</p>
        )}

        <div className="mt-5 space-y-3">
          {form.horarios.map((horario, index) => (
            <div key={horario.id} className="grid gap-3 rounded-lg border border-neutral-700 bg-neutral-950 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Horário Inicial</label>
                <input
                  type="time"
                  value={horario.horaInicio}
                  onChange={(e) => updateHorario(horario.id, { horaInicio: e.target.value })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Horário Final</label>
                <input
                  type="time"
                  value={horario.horaFim}
                  onChange={(e) => updateHorario(horario.id, { horaFim: e.target.value })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                <select
                  value={horario.tipo ?? 'PERCENTUAL'}
                  onChange={(e) => updateHorario(horario.id, { tipo: e.target.value as FaixaHoraria['tipo'] })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
                >
                  <option value="PERCENTUAL">Percentual</option>
                  <option value="FIXO">Valor fixo</option>
                  <option value="MISTO">Misto (% + R$)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Acréscimo (%)</label>
                <input
                  type="number" min={0} max={500} step="1"
                  disabled={(horario.tipo ?? 'PERCENTUAL') === 'FIXO'}
                  value={horario.percentual}
                  onChange={(e) => updateHorario(horario.id, { percentual: Math.min(500, Math.max(0, parseInt(e.target.value, 10) || 0)) })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-40"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor fixo (R$)</label>
                <input
                  type="number" min={0} max={1000} step="0.5"
                  disabled={(horario.tipo ?? 'PERCENTUAL') === 'PERCENTUAL'}
                  value={horario.valorFixo ?? 0}
                  onChange={(e) => updateHorario(horario.id, { valorFixo: Math.min(1000, Math.max(0, Number(e.target.value) || 0)) })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-40"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => duplicateHorario(horario.id)}
                  title="Duplicar Horário"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-blue-500 hover:text-white"
                >
                  <Copy size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => removeHorario(horario.id)}
                  title="Remover Horário"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-800/50 bg-red-950/40 text-red-300 transition hover:bg-red-900/50"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <p className="text-xs text-neutral-500 sm:col-span-4">
                Faixa {index + 1}: {horario.horaInicio} às {horario.horaFim} → {(() => {
                  const t = horario.tipo ?? 'PERCENTUAL';
                  if (t === 'FIXO') return `+ R$ ${Number(horario.valorFixo ?? 0).toFixed(2)}`;
                  if (t === 'MISTO') return `+${horario.percentual}% + R$ ${Number(horario.valorFixo ?? 0).toFixed(2)}`;
                  return `+${horario.percentual}%`;
                })()}
              </p>
            </div>
          ))}

          <button
            type="button"
            onClick={addHorario}
            className="inline-flex items-center gap-2 rounded-lg border border-dashed border-neutral-700 px-4 py-2.5 text-sm font-semibold text-neutral-300 transition hover:border-blue-500 hover:text-white"
          >
            <Plus size={16} /> Adicionar Horário
          </button>
        </div>
      </section>

      {/* SEÇÃO 04 — CATEGORIAS APLICÁVEIS */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5" data-invalid={!!errors.categorias}>
        <SectionHeader
          title="Categorias Aplicáveis"
          description="Defina se a regra vale para todas as categorias ou apenas para algumas."
          tooltip="Somente categorias ativas do seu tenant são exibidas."
        />

        <div className="mt-5 space-y-3">
          <label className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
            <input
              type="radio"
              name="aplicacao"
              checked={form.aplicacao === 'Todas'}
              onChange={() => handleChange('aplicacao', 'Todas')}
              className="h-4 w-4 border-neutral-600 bg-neutral-800 text-blue-500"
            />
            Todas as Categorias
          </label>
          <label className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
            <input
              type="radio"
              name="aplicacao"
              checked={form.aplicacao === 'Especificas'}
              onChange={() => handleChange('aplicacao', 'Especificas')}
              className="h-4 w-4 border-neutral-600 bg-neutral-800 text-blue-500"
            />
            Categorias Específicas
          </label>
        </div>

        {form.aplicacao === 'Especificas' && (
          <div className="mt-4 rounded-lg border border-neutral-700 bg-neutral-950 overflow-hidden">
            <button
              type="button"
              onClick={() => setAccordionOpen((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition"
            >
              Selecionar Categorias
              <ChevronDown size={16} className={cn('transition-transform', accordionOpen && 'rotate-180')} />
            </button>

            {accordionOpen && (
              <div className="border-t border-neutral-800 p-4 grid gap-2 sm:grid-cols-2">
                {categories.length === 0 ? (
                  <p className="text-sm text-neutral-500 sm:col-span-2">Nenhuma categoria ativa encontrada.</p>
                ) : (
                  categories.map((cat) => (
                    <label key={cat.id} className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-neutral-200 transition hover:border-blue-500">
                      <input
                        type="checkbox"
                        checked={form.categoriasIds.includes(cat.id)}
                        onChange={() => toggleCategoria(cat.id)}
                        className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-blue-500"
                      />
                      {cat.name}
                    </label>
                  ))
                )}
              </div>
            )}

            {errors.categorias && <p className="px-4 pb-3 text-xs text-red-400">{errors.categorias}</p>}

            {categoriasSelecionadas.length > 0 && (
              <div className="border-t border-neutral-800 p-4">
                <p className="text-xs uppercase tracking-[0.15em] text-neutral-500 mb-2">Categorias Selecionadas</p>
                <div className="flex flex-wrap gap-2">
                  {categoriasSelecionadas.map((cat) => (
                    <span key={cat.id} className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
                      🏷 {cat.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SEÇÃO 05 — SIMULADOR DE ACRÉSCIMO */}
      <section className="group/sim relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 p-5 transition-colors duration-500 hover:border-blue-500/30">
        {/* brilho ambiente do card */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-blue-500/10 blur-3xl transition-opacity duration-700 group-hover/sim:bg-blue-500/20" />

        <div className="relative">
          <SectionHeader
            title="Simulador de Acréscimo"
            description="Informe um valor base e veja a tarifa resultante em cada faixa horária desta regra."
            tooltip="A simulação usa os dias e as faixas já configurados acima. Na corrida real, o valor final soma todas as regras ativas aplicáveis no momento."
          />

          <div className="grid gap-4 mt-5 lg:grid-cols-[minmax(0,280px)_1fr]">
            {/* Entrada */}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Base da Corrida</label>
              <div className="flex items-center rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 transition-all duration-300 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/15">
                <span className="text-sm font-medium text-neutral-500">R$</span>
                <NumberInput
                  value={simValorBase}
                  onChange={setSimValorBase}
                  placeholder="0,00"
                  className="w-full bg-transparent py-2.5 pl-2 text-sm tabular-nums text-white outline-none"
                />
              </div>
              <div className="flex items-start gap-1.5 text-xs text-neutral-500">
                <Zap size={12} className={cn('mt-0.5 shrink-0', form.dias.length ? 'text-blue-400' : 'text-neutral-600')} />
                <span>
                  {form.dias.length === 0
                    ? 'Selecione os dias de aplicação acima para a regra ter efeito.'
                    : form.dias.length === DIAS_SEMANA.length
                      ? 'Aplicável todos os dias da semana.'
                      : `Aplicável em: ${form.dias.map((d) => d.replace('-feira', '')).join(', ')}.`}
                </span>
              </div>
            </div>

            {/* Resultado */}
            <div className="relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-950 via-neutral-950 to-blue-950/20 p-4">
              {form.status === 'Inativo' ? (
                <div className="flex items-center gap-2.5 py-2 text-sm text-amber-300/90">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
                    <Info size={15} />
                  </span>
                  Regra inativa — nenhum acréscimo é aplicado enquanto o status for &ldquo;Inativo&rdquo;.
                </div>
              ) : form.horarios.length === 0 ? (
                <div className="flex items-center gap-2.5 py-2 text-sm text-neutral-500">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-800">
                    <Plus size={15} />
                  </span>
                  Adicione ao menos uma faixa horária para simular o acréscimo.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {simulacao.faixasOrdenadas.map((h, i) => {
                    const percentual = Number(h.percentual) || 0;
                    const destaque = percentual === simulacao.maiorPercentual && simulacao.maiorPercentual > 0;
                    const largura = simulacao.maiorPercentual > 0 ? Math.max(6, (percentual / simulacao.maiorPercentual) * 100) : 0;
                    return (
                      <div
                        key={h.id}
                        className={cn(
                          'animate-fade-in rounded-lg border px-3.5 py-2.5 transition-all duration-300',
                          destaque
                            ? 'border-blue-500/40 bg-blue-500/[0.07]'
                            : 'border-neutral-800 bg-neutral-900/40 hover:border-blue-500/30 hover:bg-neutral-900'
                        )}
                        style={{ animationDelay: `${i * 45}ms` }}
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="tabular-nums text-neutral-300">
                            {h.horaInicio} <span className="text-neutral-600">–</span> {h.horaFim}
                            <span className={cn('ml-2 font-semibold', destaque ? 'text-blue-300' : 'text-blue-400/80')}>
                              +{percentual}%
                            </span>
                          </span>
                          <span className={cn('font-semibold tabular-nums', destaque ? 'text-white' : 'text-neutral-400')}>
                            {formatCurrency(simulacao.base * (1 + percentual / 100))}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-800/80">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-400 transition-[width] duration-700 ease-out"
                            style={{ width: `${largura}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {/* Pico */}
                  <div
                    key={`peak-${simulacao.maiorPercentual}`}
                    className="animate-fade-in relative mt-1 overflow-hidden rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-500/10 via-blue-500/[0.03] to-transparent p-4"
                  >
                    <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-blue-500/25 blur-3xl" />
                    <div className="relative flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-300">
                        <TrendingUp size={12} /> Pico
                      </span>
                      <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Maior Tarifa Estimada</p>
                    </div>
                    <div className="relative mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <p className="text-[2rem] font-extrabold leading-none tabular-nums text-[#3B82F6] [text-shadow:0_0_28px_rgba(59,130,246,0.45)]">
                        {formatCurrency(peakAnimado)}
                      </p>
                      <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-blue-300">
                        <Sparkles size={13} />
                        +{simulacao.maiorPercentual}% · +{formatCurrency(Math.max(0, simulacao.maiorValor - simulacao.base))}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs text-neutral-500">
            <Info size={13} className="mt-0.5 shrink-0" />
            <span>
              A tarifa dinâmica cobrada na corrida soma <strong className="text-neutral-400">todas as regras ativas</strong>{' '}
              aplicáveis no momento — este simulador considera apenas esta regra.
              {form.aplicacao === 'Especificas' &&
                ' O acréscimo vale somente para as categorias específicas selecionadas acima.'}
            </span>
          </p>
        </div>
      </section>

      {/* RODAPÉ */}
      {(formError || Object.values(errors).some(Boolean)) && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          <p className="font-semibold">{formError || 'Corrija os itens abaixo para salvar a regra:'}</p>
          {Object.values(errors).filter(Boolean).length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-red-300/90">
              {Object.values(errors)
                .filter(Boolean)
                .map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
          Cancelar
        </button>
        <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition disabled:opacity-50">
          {loading ? 'Salvando...' : submitLabel}
        </button>
      </div>
    </form>
  );
};

export default DynamicFareForm;
