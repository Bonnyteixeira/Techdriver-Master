import React, { useEffect, useMemo, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { FotosForm, reduzirImagem, usePosicoesFoto } from "../components/fotos";
import { VeiculoCategoria, VeiculoStatus } from "../../../services/veiculos.service";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import NumberInput from "../../../components/ui/number-input";
import { SectionCard } from "../components/shared";
import GlobalHelp from "../../../components/help/GlobalHelp";

export interface VeiculoFormValues {
  placa: string;
  renavam: string;
  chassi: string;
  marca: string;
  modelo: string;
  versao: string;
  anoFabricacao: string;
  anoModelo: string;
  cor: string;
  quantidadePortas: number;
  quantidadeLugares: number;
  arCondicionado: boolean;
  portaMalasGrande: boolean;
  acessibilidade: boolean;
  motoristaId: string;
  categorias: { economico: boolean; executivo: boolean; suv: boolean; taxi: boolean; moto: boolean };
  serviceCategoryId: string;
  /** Uma foto por posição configurada pela plataforma (código da posição → foto). */
  fotos: FotosForm;
  status: VeiculoStatus;
}

export const DEFAULT_VEICULO_FORM: VeiculoFormValues = {
  placa: "", renavam: "", chassi: "", marca: "", modelo: "", versao: "",
  anoFabricacao: String(new Date().getFullYear()), anoModelo: String(new Date().getFullYear()), cor: "",
  quantidadePortas: 4, quantidadeLugares: 5, arCondicionado: true, portaMalasGrande: false, acessibilidade: false,
  motoristaId: "",
  categorias: { economico: true, executivo: false, suv: false, taxi: false, moto: false },
  serviceCategoryId: "",
  fotos: {},
  status: "ATIVO",
};

const CATEGORIA_BACKEND: Record<keyof VeiculoFormValues["categorias"], VeiculoCategoria> = {
  economico: "ECONOMICO", executivo: "CONFORTO", suv: "SUV", taxi: "PREMIUM", moto: "MOTO",
};

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500";
const labelCls = "block text-xs uppercase tracking-[0.15em] text-neutral-400 mb-1.5";

const Field: React.FC<{ label: string; children: React.ReactNode; error?: string; className?: string; helpKey?: string }> = ({ label, children, error, className, helpKey }) => (
  <div className={className}>
    <label className={`${labelCls} flex items-center gap-1.5`}>
      {label}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </label>
    {children}
    {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
  </div>
);

const PhotoUpload: React.FC<{ label: string; value: string; onChange: (dataUrl: string) => void }> = ({ label, value, onChange }) => {
  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Reduz antes de guardar no formulário (lado ≤ 1600 px, JPEG): é o que vai ao servidor.
  const handleFile = async (file?: File) => {
    if (!file) return;
    setErro(null);
    setProcessando(true);
    try { onChange(await reduzirImagem(file)); }
    catch (e) { setErro((e as Error).message); }
    finally { setProcessando(false); }
  };

  return (
    <div>
      <label className={labelCls}>{label}</label>
      {value ? (
        <div className="group relative overflow-hidden rounded-xl border border-neutral-700 bg-neutral-950">
          <img src={value} alt={label} className="h-28 w-full object-cover transition duration-300 group-hover:scale-105" />
          <button type="button" onClick={() => onChange("")} aria-label={`Remover foto ${label.toLowerCase()}`} className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-red-600 transition">
            <X size={12} />
          </button>
        </div>
      ) : (
        <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-neutral-700 bg-neutral-950 text-neutral-500 transition hover:border-blue-500">
          {processando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
          <span className="text-[11px]">{processando ? "Preparando…" : "Selecionar imagem"}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void handleFile(e.target.files?.[0] ?? undefined); e.target.value = ""; }} />
        </label>
      )}
      {erro && <p className="mt-1 text-xs text-red-400">{erro}</p>}
    </div>
  );
};

export interface VeiculoFormProps {
  initialValue?: Partial<VeiculoFormValues>;
  onSubmit: (values: VeiculoFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
}

const VeiculoForm: React.FC<VeiculoFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel }) => {
  const rede = useRedeVisao();
  const [form, setForm] = useState<VeiculoFormValues>({ ...DEFAULT_VEICULO_FORM, ...initialValue });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [buscaMotorista, setBuscaMotorista] = useState("");
  const [categoriasCorrida, setCategoriasCorrida] = useState<ServiceCategory[]>([]);
  const posicoesFoto = usePosicoesFoto();
  const principal = posicoesFoto.posicoes?.find((p) => p.principal) ?? null;

  useEffect(() => {
    listarMotoristas({ tenantId: rede.tenantId, limit: 200 }).then((res) => setMotoristas(res.data)).catch(() => setMotoristas([]));
    serviceCategoriesService.list(rede.tenantId, true).then(setCategoriasCorrida).catch(() => setCategoriasCorrida([]));
  }, [rede.tenantId]);

  // Categoria de corrida em edição que não está mais na lista ativa (arquivada/inativa) —
  // ainda mostramos a opção pra não perder o vínculo ao salvar outros campos.
  const categoriaCorridaOrfa = form.serviceCategoryId && !categoriasCorrida.some((c) => c.id === form.serviceCategoryId);

  const motoristasFiltrados = useMemo(
    () => motoristas.filter((m) => m.name.toLowerCase().includes(buscaMotorista.toLowerCase())),
    [motoristas, buscaMotorista]
  );
  const motoristaSelecionado = motoristas.find((m) => m.id === form.motoristaId);

  const handleChange = <K extends keyof VeiculoFormValues>(field: K, value: VeiculoFormValues[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined as unknown as string }));
  };

  const formatPlaca = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.placa.trim()) next.placa = "Placa é obrigatória";
    if (!form.marca.trim()) next.marca = "Marca é obrigatória";
    if (!form.modelo.trim()) next.modelo = "Modelo é obrigatório";
    if (!form.cor.trim()) next.cor = "Cor é obrigatória";
    if (!Object.values(form.categorias).some(Boolean)) next.categorias = "Selecione ao menos uma categoria";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    await onSubmit(form);
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* CARD DADOS DO VEÍCULO */}
      <SectionCard title="Dados do Veículo" accent>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Placa" error={errors.placa}>
            <input value={form.placa} onChange={(e) => handleChange("placa", formatPlaca(e.target.value))} className={inputCls} placeholder="ABC1D23" />
          </Field>
          <Field label="Renavam">
            <input value={form.renavam} onChange={(e) => handleChange("renavam", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Chassi">
            <input value={form.chassi} onChange={(e) => handleChange("chassi", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Marca" error={errors.marca}>
            <input value={form.marca} onChange={(e) => handleChange("marca", e.target.value)} className={inputCls} placeholder="Toyota" />
          </Field>
          <Field label="Modelo" error={errors.modelo}>
            <input value={form.modelo} onChange={(e) => handleChange("modelo", e.target.value)} className={inputCls} placeholder="Corolla" />
          </Field>
          <Field label="Versão">
            <input value={form.versao} onChange={(e) => handleChange("versao", e.target.value)} className={inputCls} placeholder="XEi 2.0" />
          </Field>
          <Field label="Ano Fabricação" helpKey="veiculos.ano">
            <input type="number" value={form.anoFabricacao} onChange={(e) => handleChange("anoFabricacao", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Ano Modelo" helpKey="veiculos.ano">
            <input type="number" value={form.anoModelo} onChange={(e) => handleChange("anoModelo", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Cor" error={errors.cor}>
            <input value={form.cor} onChange={(e) => handleChange("cor", e.target.value)} className={inputCls} placeholder="Prata" />
          </Field>
        </div>
      </SectionCard>

      {/* CARD CARACTERÍSTICAS */}
      <SectionCard title="Características" accent>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Field label="Quantidade de Portas">
            <NumberInput decimal={false} value={form.quantidadePortas} onChange={(n) => handleChange("quantidadePortas", n)} className={inputCls} />
          </Field>
          <Field label="Quantidade de Lugares">
            <NumberInput decimal={false} value={form.quantidadeLugares} onChange={(n) => handleChange("quantidadeLugares", n)} className={inputCls} />
          </Field>
          <label className="mt-6 flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
            <input type="checkbox" checked={form.arCondicionado} onChange={(e) => handleChange("arCondicionado", e.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" /> Ar Condicionado
          </label>
          <label className="mt-6 flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
            <input type="checkbox" checked={form.portaMalasGrande} onChange={(e) => handleChange("portaMalasGrande", e.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" /> Porta-Malas Grande
          </label>
          <label className="mt-6 flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
            <input type="checkbox" checked={form.acessibilidade} onChange={(e) => handleChange("acessibilidade", e.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" /> Acessibilidade
          </label>
        </div>
      </SectionCard>

      {/* CARD MOTORISTA RESPONSÁVEL */}
      <SectionCard title="Motorista Responsável" description="Busca dinâmica integrada ao módulo Motoristas." accent>
        <div className="space-y-1.5">
          <label className={labelCls}>Selecionar Motorista</label>
          <input
            list="veiculo-motoristas-list"
            value={buscaMotorista || motoristaSelecionado?.name || ""}
            onChange={(e) => {
              setBuscaMotorista(e.target.value);
              const match = motoristas.find((m) => m.name === e.target.value);
              handleChange("motoristaId", match ? match.id : "");
            }}
            placeholder="Buscar motorista pelo nome..."
            className={`${inputCls} max-w-md`}
          />
          <datalist id="veiculo-motoristas-list">
            {motoristasFiltrados.map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
        </div>
      </SectionCard>

      {/* CARD CATEGORIAS PERMITIDAS */}
      <SectionCard title="Categorias Permitidas" description="Categorias que este veículo está habilitado a operar." helpKey="veiculos.categorias_permitidas" accent>
        <div className="mb-4 max-w-md">
          <label className={labelCls}>Categoria de Corrida (dinâmica)</label>
          <select
            value={form.serviceCategoryId}
            onChange={(e) => handleChange("serviceCategoryId", e.target.value)}
            className={inputCls}
          >
            <option value="">Sem categoria dinâmica</option>
            {categoriasCorrida.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {categoriaCorridaOrfa && <option value={form.serviceCategoryId}>Categoria atual (inativa/arquivada)</option>}
          </select>
          <p className="mt-1 text-[11px] text-neutral-500">
            É a categoria real da operação (configurada em Categorias) usada pelo despacho e pelo app do motorista.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {([
            { key: "economico", label: "Econômico" },
            { key: "executivo", label: "Executivo" },
            { key: "suv", label: "SUV" },
            { key: "taxi", label: "Táxi" },
            { key: "moto", label: "Moto" },
          ] as { key: keyof VeiculoFormValues["categorias"]; label: string }[]).map((cat) => (
            <label key={cat.key} className="flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
              <input
                type="checkbox"
                checked={form.categorias[cat.key]}
                onChange={(e) => handleChange("categorias", { ...form.categorias, [cat.key]: e.target.checked })}
                className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
              />
              {cat.label}
            </label>
          ))}
        </div>
        {errors.categorias && <p className="mt-2 text-xs text-red-400">{errors.categorias}</p>}
      </SectionCard>

      {/* CARD UPLOAD DE IMAGENS */}
      <SectionCard
        title="Fotos do Veículo"
        description={`Uma foto por posição${principal ? ` — a ${principal.rotulo.toLowerCase()} é a foto principal, exibida no app e na listagem` : ""}. Estas fotos são do veículo; a foto do motorista fica no cadastro dele.`}
        accent
      >
        {posicoesFoto.erro ? (
          <p className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-sm text-amber-300">Não foi possível carregar as posições de foto agora. Os demais dados podem ser salvos; recarregue a página para enviar as fotos.</p>
        ) : posicoesFoto.carregando ? (
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-5">{[0, 1, 2].map((i) => <div key={i} className="h-[136px] animate-pulse rounded-xl bg-neutral-800/50" />)}</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
            {posicoesFoto.posicoes!.map((p) => (
              <PhotoUpload key={p.tipo} label={p.rotulo} value={form.fotos[p.tipo] ?? ""} onChange={(v) => handleChange("fotos", { ...form.fotos, [p.tipo]: v })} />
            ))}
          </div>
        )}
      </SectionCard>

      {/* RODAPÉ */}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
          Cancelar
        </button>
        <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">
          {loading ? "Salvando..." : submitLabel}
        </button>
      </div>
    </form>
  );
};

export { CATEGORIA_BACKEND };
export default VeiculoForm;
