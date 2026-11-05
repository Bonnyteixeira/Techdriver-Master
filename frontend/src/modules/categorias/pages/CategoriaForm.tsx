import React, { useRef, useState } from 'react';
import { Calculator, ImagePlus, Info, X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../../components/ui/tooltip';
import { Switch } from '../../../components/ui/switch';
import { cn } from '../../../lib/utils';
import GlobalHelp from '../../../components/help/GlobalHelp';
import { ServiceType, serviceCategoriesService, CategoryFareSimulation } from '../../../services/service-categories.service';
import { useCarregamento } from '../../../hooks/useCarregamento';
import NumberInput from '../../../components/ui/number-input';

export type VehicleType =
  | 'CARRO'
  | 'MOTO'
  | 'SUV'
  | 'VAN'
  | 'TAXI'
  | 'UTILITARIO'
  | 'OUTRO';

export interface CategoryFormValues {
  name: string;
  description: string;
  serviceType: ServiceType;
  vehicleType: VehicleType;
  active: boolean;
  imageUrl: string;
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  minimumFare: number;
  includedDistanceKm: number;
  includedTimeMinutes: number;
  toleranceMinutes: number;
  waitFeePerMinute: number;
  maxWaitMinutes: number;
  cancellationFee: number;
  freeCancellationMinutes: number;
  allowsScheduling: boolean;
  allowsIntercity: boolean;
  allowsInterstate: boolean;
  requiresManualApproval: boolean;
  // RN-077 — o que o passageiro vê antes de pedir (null = não informado).
  maxPassengers: number | null;
  maxLuggage: number | null;
  allowsPets: boolean;
}

export interface CategoryFormProps {
  initialValue?: Partial<CategoryFormValues>;
  onSubmit: (form: CategoryFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
}

export const VEHICLE_TYPE_OPTIONS: Array<{ value: VehicleType; label: string }> = [
  { value: 'CARRO', label: 'Carro' },
  { value: 'MOTO', label: 'Moto' },
  { value: 'SUV', label: 'SUV' },
  { value: 'VAN', label: 'Van' },
  { value: 'TAXI', label: 'Táxi' },
  { value: 'UTILITARIO', label: 'Utilitário' },
  { value: 'OUTRO', label: 'Outro' },
];

export const DEFAULT_FORM: CategoryFormValues = {
  name: '',
  description: '',
  serviceType: 'PASSENGER',
  vehicleType: 'CARRO',
  active: true,
  imageUrl: '',
  baseFare: 4.5,
  pricePerKm: 1.8,
  pricePerMinute: 0.4,
  minimumFare: 8.0,
  includedDistanceKm: 1,
  includedTimeMinutes: 5,
  toleranceMinutes: 5,
  waitFeePerMinute: 0.5,
  maxWaitMinutes: 10,
  cancellationFee: 5.0,
  freeCancellationMinutes: 2,
  allowsScheduling: false,
  allowsIntercity: false,
  allowsInterstate: false,
  requiresManualApproval: false,
  maxPassengers: null,
  maxLuggage: null,
  allowsPets: false,
};

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/* input com máscara monetária — digita-se em centavos, formata-se como R$ */
const CurrencyField = ({
  label, value, onChange, error, helpKey,
}: { label: string; value: number; onChange: (v: number) => void; error?: string; helpKey?: string }) => (
  <div className="space-y-1.5">
    <div className="flex items-center gap-1.5">
      <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{label}</label>
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </div>
    <input
      inputMode="numeric"
      value={formatCurrency(value || 0)}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '');
        onChange(digits ? parseInt(digits, 10) / 100 : 0);
      }}
      className={cn(
        'w-full rounded-lg border px-3 py-2 bg-neutral-950 text-sm text-white outline-none transition focus:border-blue-500',
        error ? 'border-red-500' : 'border-neutral-700'
      )}
    />
    {error && <p className="text-xs text-red-400">{error}</p>}
  </div>
);

const NumberField = ({
  label, value, onChange, suffix, min = 0,
}: { label: string; value: number; onChange: (v: number) => void; suffix?: string; min?: number }) => (
  <div className="space-y-1.5">
    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{label}{suffix ? ` (${suffix})` : ''}</label>
    <input
      type="number"
      min={min}
      step="1"
      value={value}
      onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
      className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500"
    />
  </div>
);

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

const CategoryForm: React.FC<CategoryFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel }) => {
  const [form, setForm] = useState<CategoryFormValues>({ ...DEFAULT_FORM, ...initialValue });
  const [loading, setLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [simDistancia, setSimDistancia] = useState(10);
  const [simTempo, setSimTempo] = useState(15);
  const [simResult, setSimResult] = useState<CategoryFareSimulation | null>(null);
  const [simErro, setSimErro] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const pricingReady = form.baseFare > 0 && form.pricePerKm > 0 && form.pricePerMinute > 0;

  // CAT-04 — o simulador chama o MESMO motor de tarifa da corrida real
  // (PricingRule → categoria → tarifa dinâmica → serviços). Nunca mais um
  // cálculo local que diverge do que o passageiro paga.
  const simulacao = useCarregamento(async (ativo) => {
    if (!pricingReady) { setSimResult(null); return; }
    setSimErro(null);
    await new Promise((r) => setTimeout(r, 400)); // debounce: só simula quando o usuário para de digitar
    if (!ativo()) return;
    try {
      const r = await serviceCategoriesService.simulatePayload(
        {
          vehicleType: form.vehicleType,
          baseFare: form.baseFare,
          pricePerKm: form.pricePerKm,
          pricePerMinute: form.pricePerMinute,
          minimumFare: form.minimumFare,
        },
        simDistancia,
        simTempo,
      );
      if (ativo()) setSimResult(r);
    } catch (e: unknown) {
      if (ativo()) setSimErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Não foi possível simular.');
    }
  }, [pricingReady, simDistancia, simTempo, form.vehicleType, form.baseFare, form.pricePerKm, form.pricePerMinute, form.minimumFare]);
  const simLoading = pricingReady && simulacao.loading;

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = 'Nome é obrigatório';
    if (!form.description.trim()) nextErrors.description = 'Descrição é obrigatória';
    if (!form.baseFare || form.baseFare < 0) nextErrors.baseFare = 'Preço base deve ser válido';
    if (!form.pricePerKm || form.pricePerKm < 0) nextErrors.pricePerKm = 'Preço por km deve ser válido';
    if (!form.pricePerMinute || form.pricePerMinute < 0) nextErrors.pricePerMinute = 'Preço por minuto deve ser válido';
    if (!form.minimumFare || form.minimumFare < 0) nextErrors.minimumFare = 'Preço mínimo deve ser válido';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleChange = (field: keyof CategoryFormValues, value: string | boolean | number | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleImageFile = (file?: File) => {
    if (!file) return;
    // A imagem vai em base64 dentro do JSON do POST/PATCH. base64 infla ~33%,
    // então 6 MB de arquivo ≈ 8 MB de corpo — bem abaixo do limite de 25 MB do
    // backend/nginx. Barrar aqui evita um 413 sem mensagem clara lá na frente.
    const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
    if (file.size > MAX_IMAGE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        imageUrl: `Imagem muito grande (${(file.size / 1024 / 1024).toFixed(1)} MB). Use uma imagem de até 6 MB.`,
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        setForm((prev) => ({ ...prev, imageUrl: result }));
        setErrors((prev) => ({ ...prev, imageUrl: undefined }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImageDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(false);
    handleImageFile(event.dataTransfer.files?.[0]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) {
      // Sem isto, se algum campo obrigatório estivesse inválido o clique em
      // "Salvar" (no fim do formulário) não fazia nada visível — parecia bug.
      setTimeout(() => {
        formRef.current?.querySelector('.text-red-400')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }
    setLoading(true);
    try {
      // RN-077 — campo vazio (0) = não informado.
      await onSubmit({ ...form, maxPassengers: form.maxPassengers || null, maxLuggage: form.maxLuggage || null });
    } finally {
      // Sem isto, um erro no onSubmit deixava o botão preso em "Salvando…"
      // pra sempre, sem feedback. O tratamento do erro em si é da tela pai.
      setLoading(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5 text-white">
      {/* SEÇÃO 01 — DADOS DA CATEGORIA */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Dados da Categoria"
          description="Campos principais para identificação e status da categoria."
          tooltip="Nome, descrição, tipo de veículo e status são usados em todo o app."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome da Categoria</label>
            <input
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Executivo"
              className={cn(
                'w-full rounded-lg border px-3 py-2 bg-neutral-950 text-sm text-white outline-none transition',
                errors.name ? 'border-red-500' : 'border-neutral-700 focus:border-blue-500'
              )}
            />
            {errors.name && <p className="text-xs text-red-400">{errors.name}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Veículo</label>
            <select
              value={form.vehicleType}
              onChange={(e) => handleChange('vehicleType', e.target.value as VehicleType)}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500"
            >
              {VEHICLE_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
            <textarea
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              rows={3}
              placeholder="Categoria destinada a veículos executivos com maior conforto."
              className={cn(
                'w-full rounded-lg border px-3 py-2 bg-neutral-950 text-sm text-white outline-none transition resize-none',
                errors.description ? 'border-red-500' : 'border-neutral-700 focus:border-blue-500'
              )}
            />
            {errors.description && <p className="text-xs text-red-400">{errors.description}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <div className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2">
              <Switch checked={form.active} onCheckedChange={(checked) => handleChange('active', checked)} />
              <span className="text-sm text-neutral-200">{form.active ? 'Ativo' : 'Inativo'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* SEÇÃO 02 — IMAGEM DA CATEGORIA */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Imagem da Categoria"
          description="Uma única imagem principal, usada para representar a categoria nos aplicativos."
          tooltip="Formatos aceitos: PNG, JPG, JPEG e WEBP."
        />

        <div className="mt-5">
          {form.imageUrl ? (
            <div className="relative overflow-hidden rounded-xl border border-neutral-700 bg-neutral-950">
              <img src={form.imageUrl} alt="Imagem da categoria" className="h-48 w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/70 to-transparent p-3">
                <label className="cursor-pointer rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white transition">
                  Substituir
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleImageFile(e.target.files?.[0] ?? undefined)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleChange('imageUrl', '')}
                  className="rounded-lg bg-red-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 transition inline-flex items-center gap-1"
                >
                  <X size={13} /> Remover
                </button>
              </div>
            </div>
          ) : (
            <label
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleImageDrop}
              className={cn(
                'flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition',
                dragActive ? 'border-blue-500 bg-blue-500/5' : 'border-neutral-700 bg-neutral-950 hover:border-blue-500'
              )}
            >
              <div className="flex flex-col items-center gap-2 text-neutral-400">
                <ImagePlus size={28} />
                <span className="text-sm">Arraste uma imagem ou clique para selecionar</span>
                <span className="text-xs text-neutral-500">PNG, JPG, JPEG ou WEBP</span>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleImageFile(e.target.files?.[0] ?? undefined)}
              />
            </label>
          )}
          {errors.imageUrl && <p className="mt-2 text-xs text-red-400">{errors.imageUrl}</p>}
        </div>
      </section>

      {/* SEÇÃO 03 — CONFIGURAÇÃO DE PRECIFICAÇÃO */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Configuração de Precificação"
          description="Regras de tarifa completa para a categoria."
          tooltip="Os valores são aplicados ao calcular o preço das corridas."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2 xl:grid-cols-3">
          <CurrencyField label="Preço Base" value={form.baseFare} onChange={(v) => handleChange('baseFare', v)} error={errors.baseFare} helpKey="categorias.preco_base" />
          <CurrencyField label="Preço por Quilômetro" value={form.pricePerKm} onChange={(v) => handleChange('pricePerKm', v)} error={errors.pricePerKm} helpKey="categorias.preco_por_km" />
          <CurrencyField label="Preço por Minuto" value={form.pricePerMinute} onChange={(v) => handleChange('pricePerMinute', v)} error={errors.pricePerMinute} helpKey="categorias.preco_por_minuto" />
          <CurrencyField label="Valor Mínimo da Corrida" value={form.minimumFare} onChange={(v) => handleChange('minimumFare', v)} error={errors.minimumFare} helpKey="categorias.valor_minimo_corrida" />
          <NumberField label="Distância Inclusa" suffix="km" value={form.includedDistanceKm} onChange={(v) => handleChange('includedDistanceKm', v)} />
          <NumberField label="Tempo Incluso" suffix="min" value={form.includedTimeMinutes} onChange={(v) => handleChange('includedTimeMinutes', v)} />
        </div>
      </section>

      {/* SIMULADOR DE TARIFA */}
      <section className="bg-neutral-900 border border-blue-500/30 rounded-xl p-5 shadow-[0_0_0_1px_rgba(59,130,246,0.05)]">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
            <Calculator size={18} />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Simulador de Tarifa</h2>
            <p className="text-sm text-neutral-400 mt-1">Roda o mesmo cálculo da corrida real (regra de preço da operação, tarifa dinâmica e serviços).</p>
          </div>
        </div>

        {!pricingReady ? (
          <p className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
            Preencha os valores de precificação para utilizar o simulador.
          </p>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="grid gap-4 content-start sm:grid-cols-2 lg:grid-cols-1">
              <NumberField label="Distância" suffix="km" value={simDistancia} onChange={setSimDistancia} />
              <NumberField label="Tempo" suffix="min" value={simTempo} onChange={setSimTempo} />
            </div>

            <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
              {simErro ? (
                <p className="text-sm text-red-400">{simErro}</p>
              ) : simLoading && !simResult ? (
                <p className="text-sm text-neutral-500">Calculando...</p>
              ) : simResult ? (
                <>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between text-neutral-300">
                      <span>Tarifa base{simResult.breakdown.fonte === 'PRICING_RULE' ? ' (regra de preço da operação)' : ''}</span>
                      <span>{formatCurrency(simResult.tarifaBase)}</span>
                    </div>
                    {simResult.acrescimoPercentual > 0 && (
                      <div className="flex items-center justify-between text-amber-300">
                        <span>Tarifa dinâmica (+{simResult.acrescimoPercentual}%)</span>
                        <span>{formatCurrency(simResult.taxasAdicionais)}</span>
                      </div>
                    )}
                    {simResult.totalServicos > 0 && (
                      <div className="flex items-center justify-between text-neutral-300">
                        <span>Serviços adicionais</span>
                        <span>{formatCurrency(simResult.totalServicos)}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 border-t border-neutral-800 pt-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Tarifa Estimada</p>
                    <p className="mt-1 text-3xl font-extrabold text-[#0055FF]">{formatCurrency(simResult.total)}</p>
                    {simResult.breakdown.fonte === 'PRICING_RULE' && (
                      <p className="mt-1 text-[11px] text-amber-400">Esta operação tem uma regra de preço ativa — os valores de base/km/minuto acima não entram no cálculo da corrida.</p>
                    )}
                    {simResult.breakdown.minimumApplied && (
                      <p className="mt-1 text-[11px] text-neutral-500">Valor mínimo da corrida aplicado.</p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-neutral-500">Ajuste distância e tempo para simular.</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* SEÇÃO 04 — CONFIGURAÇÃO DE ESPERA */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Configuração de Espera"
          description="Tempo gratuito e cobrança por espera do motorista."
          tooltip="Esses valores aparecem quando o motorista espera pelo passageiro."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2 xl:grid-cols-3">
          <NumberField label="Tempo de Tolerância" suffix="min" value={form.toleranceMinutes} onChange={(v) => handleChange('toleranceMinutes', v)} />
          <CurrencyField label="Taxa por Minuto de Espera" value={form.waitFeePerMinute} onChange={(v) => handleChange('waitFeePerMinute', v)} />
          <NumberField label="Tempo Máximo de Espera" suffix="min" value={form.maxWaitMinutes} onChange={(v) => handleChange('maxWaitMinutes', v)} />
        </div>
      </section>

      {/* SEÇÃO 05 — CONFIGURAÇÃO DE CANCELAMENTO */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Configuração de Cancelamento"
          description="Defina quando o cancelamento é gratuito e quando há taxa."
          tooltip="Cancelamento automático após o tempo gratuito."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2">
          <CurrencyField label="Taxa de Cancelamento" value={form.cancellationFee} onChange={(v) => handleChange('cancellationFee', v)} />
          <NumberField label="Tempo para Cancelamento Gratuito" suffix="min" value={form.freeCancellationMinutes} onChange={(v) => handleChange('freeCancellationMinutes', v)} />
        </div>
      </section>

      {/* SEÇÃO 06 — CAPACIDADE E COMODIDADES (RN-077) */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Capacidade e Comodidades"
          description="O que o passageiro vê no app antes de escolher a categoria."
          tooltip="Deixe em branco o que não quiser informar — o app não mostra nada nesse caso."
        />

        <div className="grid gap-4 mt-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiros (máx.)</label>
            <NumberInput decimal={false} value={form.maxPassengers} onChange={(n) => handleChange('maxPassengers', n)} placeholder="Não informado" className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Bagagens (máx.)</label>
            <NumberInput decimal={false} value={form.maxLuggage} onChange={(n) => handleChange('maxLuggage', n)} placeholder="Não informado" className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500" />
          </div>
          <label className="flex items-center justify-between gap-3 self-end rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-300 transition hover:border-blue-500">
            <span>Aceita pet</span>
            <Switch checked={form.allowsPets} onCheckedChange={(checked) => handleChange('allowsPets', checked)} />
          </label>
        </div>
      </section>

      {/* SEÇÃO 07 — CONFIGURAÇÕES OPERACIONAIS */}
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <SectionHeader
          title="Configurações Operacionais"
          description="Controle o comportamento da categoria na plataforma."
          tooltip="Agrupe parâmetros de visibilidade e aprovação do serviço."
        />

        <div className="grid gap-3 mt-5 sm:grid-cols-2 xl:grid-cols-3">
          {([
            { field: 'allowsScheduling', label: 'Permitir Agendamento' },
            { field: 'allowsIntercity', label: 'Permitir Corridas Intermunicipais' },
            { field: 'allowsInterstate', label: 'Permitir Corridas Interestaduais' },
            { field: 'requiresManualApproval', label: 'Exigir Aprovação Manual' },
          ] as const).map((option) => (
            <label key={option.field} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-300 transition hover:border-blue-500">
              <span>{option.label}</span>
              <Switch
                checked={form[option.field]}
                onCheckedChange={(checked) => handleChange(option.field, checked)}
              />
            </label>
          ))}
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

export { CategoryForm };
