import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, Copy, Info, Plus, Trash2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../../components/ui/tooltip';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../contexts/AuthContext';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { DiaSemana, DIAS_SEMANA, FaixaHoraria, findOverlap, TipoAplicacao } from './data';

export interface DynamicFareFormValues {
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Inativo';
  dias: DiaSemana[];
  horarios: FaixaHoraria[];
  aplicacao: TipoAplicacao;
  categoriasIds: string[];
}

export interface DynamicFareFormProps {
  initialValue?: Partial<DynamicFareFormValues>;
  onSubmit: (form: DynamicFareFormValues) => Promise<void> | void;
  onCancel: () => void;
  submitLabel: string;
}

const DEFAULT_FORM: DynamicFareFormValues = {
  nome: '',
  descricao: '',
  status: 'Ativo',
  dias: [],
  horarios: [],
  aplicacao: 'Todas',
  categoriasIds: [],
};

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function newHorario(): FaixaHoraria {
  return { id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, horaInicio: '06:00', horaFim: '08:00', percentual: 10 };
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

const DynamicFareForm: React.FC<DynamicFareFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel }) => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [form, setForm] = useState<DynamicFareFormValues>({ ...DEFAULT_FORM, ...initialValue });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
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
    if (!validate()) return;
    setLoading(true);
    await onSubmit(form);
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 text-white">
      {/* SEÇÃO 01 — INFORMAÇÕES DA REGRA */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Informações da Regra"
          description="Nome, descrição e status da regra de tarifa dinâmica."
          tooltip="O nome ajuda a identificar rapidamente a regra na listagem."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2">
          <div className="space-y-1.5">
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
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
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
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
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
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Acréscimo (%)</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={horario.percentual}
                  onChange={(e) => updateHorario(horario.id, { percentual: parseInt(e.target.value, 10) || 0 })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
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
              <p className="text-xs text-neutral-500 sm:col-span-4">Faixa {index + 1}: {horario.horaInicio} às {horario.horaFim} → +{horario.percentual}%</p>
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
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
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
      <section className="bg-neutral-900 border border-blue-500/30 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
            <Calculator size={18} />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Simulador de Acréscimo</h2>
            <p className="text-sm text-neutral-400 mt-1">Visualize o impacto da tarifa dinâmica sobre um valor base.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Base</label>
            <input
              inputMode="numeric"
              value={formatCurrency(simValorBase || 0)}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                setSimValorBase(digits ? parseInt(digits, 10) / 100 : 0);
              }}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
            {form.horarios.length === 0 ? (
              <p className="text-sm text-neutral-500">Adicione uma faixa horária para ver a simulação.</p>
            ) : (
              <div className="space-y-3">
                {form.horarios.map((horario) => {
                  const resultado = simValorBase * (1 + horario.percentual / 100);
                  return (
                    <div key={horario.id} className="flex items-center justify-between text-sm">
                      <span className="text-neutral-300">{horario.horaInicio} às {horario.horaFim} <span className="text-blue-300">(+{horario.percentual}%)</span></span>
                      <span className="font-semibold text-white">{formatCurrency(resultado)}</span>
                    </div>
                  );
                })}
                <div className="border-t border-neutral-800 pt-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Maior Tarifa Estimada</p>
                  <p className="mt-1 text-3xl font-extrabold text-[#0055FF]">
                    {formatCurrency(simValorBase * (1 + Math.max(...form.horarios.map((h) => h.percentual)) / 100))}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* RODAPÉ */}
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
