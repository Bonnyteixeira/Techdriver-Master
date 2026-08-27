import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Palette } from "lucide-react";
import { Switch } from "../../../components/ui/switch";
import { cn } from "../../../lib/utils";
import { useAuth } from "../../../contexts/AuthContext";
import { settingsService } from "../../../services/settings.service";
import { listarCidades, City } from "../../../services/cities.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import {
  CercaGeografica, LatLng, RegrasOperacionais, StatusCerca, TipoCobertura, TipoDesenho,
  CategoriaUrbana, TipoAreaOperacional,
} from "../../../services/cercas-geograficas.service";
import CercaMapEditor from "../components/CercaMapEditor";
import { FullscreenMapContainer } from "../../../components/FullscreenMapContainer";

export interface CercaFormValues {
  nome: string;
  descricao: string;
  status: StatusCerca;
  cidadeId: string;
  cidadeNome: string;
  tipoCobertura: TipoCobertura;
  tipoDesenho: TipoDesenho;
  poligono: LatLng[];
  circuloCentro: LatLng | null;
  circuloRaioMetros: number;
  centro: LatLng;
  areaKm2: number;
  categoriasTodas: boolean;
  categoriasIds: string[];
  regras: RegrasOperacionais;
  cor: string;
  transparencia: number;
  // Usados só quando o form é aberto pela Central de Inteligência Urbana (props
  // categoriaUrbana/onlyAreaOperacionalFields abaixo) — cercas-geograficas
  // tradicional nunca seta/lê estes campos, ficam sempre null/undefined aqui.
  categoriaUrbana?: CategoriaUrbana | null;
  tipoAreaOperacional?: TipoAreaOperacional | null;
  multiplicadorTarifa?: number | null;
  prioridadeDistribuicao?: number | null;
}

const CITY_COORDS: Record<string, LatLng> = {
  "catanduva": { lat: -21.1381, lng: -48.9739 },
  "são josé do rio preto": { lat: -20.8113, lng: -49.3758 },
  "sao jose do rio preto": { lat: -20.8113, lng: -49.3758 },
  "araraquara": { lat: -21.7845, lng: -48.1756 },
};
const DEFAULT_CENTER: LatLng = { lat: -22.4, lng: -48.8 };

function coordenadaDaCidade(nome: string): LatLng {
  const chave = nome.trim().toLowerCase();
  return CITY_COORDS[chave] ?? DEFAULT_CENTER;
}

export const DEFAULT_CERCA_FORM: CercaFormValues = {
  nome: "",
  descricao: "",
  status: "Ativa",
  cidadeId: "",
  cidadeNome: "",
  tipoCobertura: "PERSONALIZADA",
  tipoDesenho: "POLIGONO",
  poligono: [],
  circuloCentro: null,
  circuloRaioMetros: 0,
  centro: DEFAULT_CENTER,
  areaKm2: 0,
  categoriasTodas: true,
  categoriasIds: [],
  regras: {
    permitirEmbarque: true,
    permitirDesembarque: true,
    permitirInicioCorrida: true,
    permitirFinalizacaoCorrida: true,
  },
  cor: "#0055FF",
  transparencia: 35,
  categoriaUrbana: null,
  tipoAreaOperacional: null,
  multiplicadorTarifa: null,
  prioridadeDistribuicao: null,
};

const CORES_PRESET = ["#0055FF", "#00C896", "#F59E0B", "#EF4444", "#A855F7", "#EC4899"];

const SectionCard = ({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
    <div className="mt-3.5">{children}</div>
  </section>
);

export interface CercaFormProps {
  initialValue?: Partial<CercaFormValues>;
  onSubmit: (values: CercaFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  // Setado pelas telas "Zonas Urbanas"/"Áreas Operacionais" da Central de
  // Inteligência Urbana — fixa a categoria (o usuário não escolhe) e, quando
  // AREA_OPERACIONAL, exibe a seção extra de impacto tarifário/distribuição.
  // Omitido (undefined) = comportamento 100% igual ao form tradicional de
  // cercas-geograficas, categoriaUrbana nunca é setado nem exibido.
  categoriaUrbana?: CategoriaUrbana;
}

const CercaForm: React.FC<CercaFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel, categoriaUrbana }) => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [form, setForm] = useState<CercaFormValues>({
    ...DEFAULT_CERCA_FORM,
    ...initialValue,
    ...(categoriaUrbana ? { categoriaUrbana } : {}),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [cidades, setCidades] = useState<City[]>([]);
  const [buscaCidade, setBuscaCidade] = useState("");
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [categoriasAbertas, setCategoriasAbertas] = useState(form.categoriasTodas === false);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    listarCidades({ tenantId }).then(setCidades).catch(() => setCidades([]));
    serviceCategoriesService.list(tenantId, true).then(setCategorias).catch(() => setCategorias([]));
  }, [tenantId]);

  const handleChange = <K extends keyof CercaFormValues>(field: K, value: CercaFormValues[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined as unknown as string }));
  };

  const handleSelecionarCidade = (cidade: City) => {
    handleChange("cidadeId", cidade.id);
    handleChange("cidadeNome", `${cidade.name}/${cidade.state}`);
    setBuscaCidade("");
    // Recentraliza o mapa na cidade escolhida — mesmo em cerca personalizada,
    // para o usuário não precisar procurar a região manualmente antes de desenhar.
    if (form.tipoCobertura === "CIDADE_INTEIRA" || (form.poligono.length === 0 && !form.circuloCentro)) {
      handleChange("centro", coordenadaDaCidade(cidade.name));
    }
  };

  const handleTipoCobertura = (tipo: TipoCobertura) => {
    handleChange("tipoCobertura", tipo);
    if (tipo === "CIDADE_INTEIRA") {
      handleChange("centro", coordenadaDaCidade(form.cidadeNome.split("/")[0] || ""));
    }
  };

  const handleTipoDesenho = (tipo: TipoDesenho) => {
    handleChange("tipoDesenho", tipo);
    handleChange("poligono", []);
    handleChange("circuloCentro", null);
    handleChange("circuloRaioMetros", 0);
    handleChange("areaKm2", 0);
  };

  const handleLimparDesenho = () => {
    handleChange("poligono", []);
    handleChange("circuloCentro", null);
    handleChange("circuloRaioMetros", 0);
    handleChange("areaKm2", 0);
  };

  const toggleCategoria = (id: string) => {
    setForm((prev) => ({
      ...prev,
      categoriasIds: prev.categoriasIds.includes(id)
        ? prev.categoriasIds.filter((c) => c !== id)
        : [...prev.categoriasIds, id],
    }));
  };

  const cidadesFiltradas = useMemo(
    () => cidades.filter((c) => `${c.name} ${c.state}`.toLowerCase().includes(buscaCidade.toLowerCase())),
    [cidades, buscaCidade]
  );

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.nome.trim()) next.nome = "Nome da cerca é obrigatório";
    if (!form.cidadeId) next.cidadeId = "Selecione a cidade";
    if (form.tipoCobertura === "PERSONALIZADA") {
      const temGeometria = form.tipoDesenho === "POLIGONO" ? form.poligono.length >= 3 : !!form.circuloCentro;
      if (!temGeometria) next.geometria = "Desenhe a área da cerca no mapa";
    }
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

  const modoCidadeInteira = form.tipoCobertura === "CIDADE_INTEIRA";

  return (
    <form onSubmit={handleSubmit} className="space-y-5 text-white">
      {/* SEÇÃO 01 — INFORMAÇÕES DA CERCA */}
      <SectionCard title="Informações da Cerca">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome da Cerca</label>
            <input
              value={form.nome}
              onChange={(e) => handleChange("nome", e.target.value)}
              placeholder="Centro Expandido"
              className={cn(
                "w-full rounded-lg border px-3.5 py-2.5 bg-neutral-800 text-sm text-white outline-none transition",
                errors.nome ? "border-red-500" : "border-neutral-700 focus:border-blue-500"
              )}
            />
            {errors.nome && <p className="text-xs text-red-400">{errors.nome}</p>}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
            <textarea
              value={form.descricao}
              onChange={(e) => handleChange("descricao", e.target.value)}
              rows={3}
              placeholder="Área central de maior movimentação da cidade."
              className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select
              value={form.status}
              onChange={(e) => handleChange("status", e.target.value as StatusCerca)}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            >
              <option value="Ativa">Ativo</option>
              <option value="Inativa">Inativo</option>
            </select>
          </div>
        </div>
      </SectionCard>

      {/* SEÇÃO 02 — CIDADE */}
      <SectionCard title="Cidade">
        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
          <input
            list="cercas-cidades-list"
            value={buscaCidade || form.cidadeNome}
            onChange={(e) => {
              setBuscaCidade(e.target.value);
              const match = cidades.find((c) => `${c.name}/${c.state}` === e.target.value);
              if (match) handleSelecionarCidade(match);
            }}
            placeholder="Buscar cidade cadastrada..."
            className={cn(
              "w-full max-w-md rounded-lg border px-3.5 py-2.5 bg-neutral-800 text-sm text-white outline-none transition",
              errors.cidadeId ? "border-red-500" : "border-neutral-700 focus:border-blue-500"
            )}
          />
          <datalist id="cercas-cidades-list">
            {cidadesFiltradas.map((c) => (
              <option key={c.id} value={`${c.name}/${c.state}`} />
            ))}
          </datalist>
          {errors.cidadeId && <p className="text-xs text-red-400">{errors.cidadeId}</p>}
        </div>
      </SectionCard>

      {/* SEÇÃO 03 — TIPO DE COBERTURA */}
      <SectionCard title="Cobertura da Área">
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { value: "CIDADE_INTEIRA", label: "Cidade Inteira" },
            { value: "PERSONALIZADA", label: "Cerca Personalizada" },
          ] as { value: TipoCobertura; label: string }[]).map((opt) => (
            <label
              key={opt.value}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition",
                form.tipoCobertura === opt.value ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"
              )}
            >
              <input
                type="radio"
                name="tipoCobertura"
                checked={form.tipoCobertura === opt.value}
                onChange={() => handleTipoCobertura(opt.value)}
                className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500"
              />
              {opt.label}
            </label>
          ))}
        </div>

        {modoCidadeInteira && (
          <div className="mt-4 rounded-xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
            Esta cerca utilizará toda a área territorial da cidade selecionada.
          </div>
        )}

        {!modoCidadeInteira && (
          <div className="mt-4 space-y-4">
            <div className="flex gap-3">
              {([
                { value: "POLIGONO", label: "Polígono" },
                { value: "CIRCULO", label: "Círculo" },
              ] as { value: TipoDesenho; label: string }[]).map((opt) => (
                <label
                  key={opt.value}
                  className={cn(
                    "flex flex-1 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm transition",
                    form.tipoDesenho === opt.value ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"
                  )}
                >
                  <input
                    type="radio"
                    name="tipoDesenho"
                    checked={form.tipoDesenho === opt.value}
                    onChange={() => handleTipoDesenho(opt.value)}
                    className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            {errors.geometria && <p className="text-xs text-red-400">{errors.geometria}</p>}
          </div>
        )}

        <FullscreenMapContainer className="relative mt-4 h-[420px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <CercaMapEditor
            apiKey={apiKey}
            center={form.centro}
            zoom={modoCidadeInteira ? 12 : form.poligono.length || form.circuloCentro ? 13 : 12}
            modoCidadeInteira={modoCidadeInteira}
            tipoDesenho={form.tipoDesenho}
            poligono={form.poligono}
            circuloCentro={form.circuloCentro}
            circuloRaioMetros={form.circuloRaioMetros}
            cor={form.cor}
            transparencia={form.transparencia}
            onChangePoligono={(pontos) => handleChange("poligono", pontos)}
            onChangeCirculo={(centro, raio) => { handleChange("circuloCentro", centro); handleChange("circuloRaioMetros", raio); }}
            onAreaChange={(area) => handleChange("areaKm2", area)}
            onClear={handleLimparDesenho}
          />
        </FullscreenMapContainer>
      </SectionCard>

      {/* SEÇÃO 04 — CATEGORIAS PERMITIDAS */}
      <SectionCard title="Categorias Aplicáveis">
        <div className="flex gap-3">
          {([
            { value: true, label: "Todas as Categorias" },
            { value: false, label: "Categorias Específicas" },
          ] as { value: boolean; label: string }[]).map((opt) => (
            <label
              key={String(opt.value)}
              className={cn(
                "flex flex-1 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm transition",
                form.categoriasTodas === opt.value ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"
              )}
            >
              <input
                type="radio"
                name="categoriasTodas"
                checked={form.categoriasTodas === opt.value}
                onChange={() => {
                  handleChange("categoriasTodas", opt.value);
                  if (!opt.value) setCategoriasAbertas(true);
                }}
                className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500"
              />
              {opt.label}
            </label>
          ))}
        </div>

        {!form.categoriasTodas && (
          <div className="mt-4 rounded-xl border border-neutral-800 bg-neutral-950">
            <button
              type="button"
              onClick={() => setCategoriasAbertas((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-neutral-200"
            >
              Selecionar Categorias
              <ChevronDown size={16} className={cn("transition-transform", categoriasAbertas && "rotate-180")} />
            </button>
            {categoriasAbertas && (
              <div className="grid gap-2 border-t border-neutral-800 p-4 sm:grid-cols-2">
                {categorias.length === 0 && <p className="text-sm text-neutral-500">Nenhuma categoria ativa encontrada.</p>}
                {categorias.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2.5 text-sm text-neutral-300">
                    <input
                      type="checkbox"
                      checked={form.categoriasIds.includes(cat.id)}
                      onChange={() => toggleCategoria(cat.id)}
                      className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                    />
                    {cat.name}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* SEÇÃO 05 — CONFIGURAÇÕES OPERACIONAIS */}
      <SectionCard title="Regras Operacionais">
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { field: "permitirEmbarque", label: "Permitir Embarque" },
            { field: "permitirDesembarque", label: "Permitir Desembarque" },
            { field: "permitirInicioCorrida", label: "Permitir Início de Corrida" },
            { field: "permitirFinalizacaoCorrida", label: "Permitir Finalização de Corrida" },
          ] as { field: keyof RegrasOperacionais; label: string }[]).map((opt) => (
            <label key={opt.field} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300 transition hover:border-blue-500">
              <span>{opt.label}</span>
              <Switch
                checked={form.regras[opt.field]}
                onCheckedChange={(checked) => handleChange("regras", { ...form.regras, [opt.field]: checked })}
              />
            </label>
          ))}
        </div>
      </SectionCard>

      {/* SEÇÃO 05B — IMPACTO OPERACIONAL (só nas Áreas Operacionais da Central de Inteligência Urbana) */}
      {categoriaUrbana === "AREA_OPERACIONAL" && (
        <SectionCard title="Impacto Operacional" description="Como esta área influencia tarifa e distribuição de corridas.">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Área</label>
              <select
                value={form.tipoAreaOperacional ?? ""}
                onChange={(e) => handleChange("tipoAreaOperacional", (e.target.value || null) as TipoAreaOperacional | null)}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
              >
                <option value="">Selecione</option>
                <option value="PREMIUM">Premium</option>
                <option value="RESTRITA">Restrita</option>
                <option value="EMBARQUE">Embarque</option>
                <option value="ALTA_DEMANDA">Alta Demanda</option>
                <option value="CORPORATIVA">Corporativa</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Multiplicador de Tarifa</label>
              <input
                type="number" min={0} step={0.1}
                value={form.multiplicadorTarifa ?? ""}
                onChange={(e) => handleChange("multiplicadorTarifa", e.target.value === "" ? null : Number(e.target.value))}
                placeholder="Ex.: 1.5"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Prioridade de Distribuição</label>
              <input
                type="number" min={0} step={1}
                value={form.prioridadeDistribuicao ?? ""}
                onChange={(e) => handleChange("prioridadeDistribuicao", e.target.value === "" ? null : Number(e.target.value))}
                placeholder="Ex.: 1"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
              />
            </div>
          </div>
        </SectionCard>
      )}

      {/* SEÇÃO 06 — IDENTIDADE VISUAL */}
      <SectionCard title="Visualização no Mapa">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cor da Cerca</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.cor}
                onChange={(e) => handleChange("cor", e.target.value)}
                className="h-10 w-14 cursor-pointer rounded-lg border border-neutral-700 bg-neutral-800"
              />
              <div className="flex flex-wrap gap-1.5">
                {CORES_PRESET.map((cor) => (
                  <button
                    key={cor}
                    type="button"
                    onClick={() => handleChange("cor", cor)}
                    className={cn("h-7 w-7 rounded-full border-2 transition", form.cor === cor ? "border-white" : "border-transparent")}
                    style={{ backgroundColor: cor }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Transparência ({form.transparencia}%)</label>
            <input
              type="range"
              min={0}
              max={100}
              value={form.transparencia}
              onChange={(e) => handleChange("transparencia", Number(e.target.value))}
              className="w-full accent-[#0055FF]"
            />
          </div>
        </div>

        {/* PREVIEW */}
        <div className="mt-5 flex items-center gap-4 rounded-xl border border-neutral-800 bg-neutral-950 p-4">
          <div
            className="h-14 w-14 shrink-0 rounded-full border-2"
            style={{ backgroundColor: form.cor, opacity: form.transparencia / 100, borderColor: form.cor }}
          />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-neutral-500"><Palette size={12} /> Preview</p>
            <p className="truncate text-sm font-semibold text-white">{form.nome || "Nome da cerca"}</p>
            <p className="text-xs text-neutral-400">
              {form.cidadeNome || "Cidade não selecionada"} · {modoCidadeInteira ? "Cidade Inteira" : form.tipoDesenho === "POLIGONO" ? "Polígono" : "Círculo"}
              {!modoCidadeInteira && form.areaKm2 > 0 && ` · ${form.areaKm2.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km²`}
            </p>
          </div>
        </div>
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

export function cercaToFormValues(cerca: CercaGeografica): CercaFormValues {
  return {
    nome: cerca.nome,
    descricao: cerca.descricao,
    status: cerca.status,
    cidadeId: cerca.cidadeId,
    cidadeNome: cerca.cidadeNome,
    tipoCobertura: cerca.tipoCobertura,
    tipoDesenho: cerca.tipoDesenho,
    poligono: cerca.poligono,
    circuloCentro: cerca.circuloCentro,
    circuloRaioMetros: cerca.circuloRaioMetros,
    centro: cerca.centro,
    areaKm2: cerca.areaKm2,
    categoriasTodas: cerca.categoriasTodas,
    categoriasIds: cerca.categoriasIds,
    regras: cerca.regras,
    cor: cerca.cor,
    transparencia: cerca.transparencia,
    categoriaUrbana: cerca.categoriaUrbana ?? null,
    tipoAreaOperacional: cerca.tipoAreaOperacional ?? null,
    multiplicadorTarifa: cerca.multiplicadorTarifa ?? null,
    prioridadeDistribuicao: cerca.prioridadeDistribuicao ?? null,
  };
}

export default CercaForm;
