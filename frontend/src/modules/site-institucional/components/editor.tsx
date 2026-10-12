import React, { useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, EyeOff, ImagePlus, Loader2, Plus, RotateCcw, Save, Trash2, Upload } from "lucide-react";
import { Input } from "../../../components/ui/input";
import { Textarea } from "../../../components/ui/textarea";
import NumberInput from "../../../components/ui/number-input";
import { Switch } from "../../../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { useToast } from "../../../components/ui/toast";
import { useCarregamento } from "../../../hooks/useCarregamento";
import {
  CampoSchema, EstadoSecao, SecaoSchema, SiteMidia, SiteSchema, mensagemDeErro, siteContentService,
} from "../../../services/site-content.service";
import { ICONES_PREVIA } from "./icones";
import { btnPrimario, btnSecundario } from "./shared";

/* ─── Dados do módulo (schema + estado das seções) ─────────────────────── */

export function useSiteDados() {
  const [schema, setSchema] = useState<SiteSchema | null>(null);
  const [estados, setEstados] = useState<Record<string, EstadoSecao>>({});
  const [erro, setErro] = useState<string | null>(null);
  const { loading, recarregar } = useCarregamento(async (ativo) => {
    try {
      const [s, e] = await Promise.all([siteContentService.schema(), siteContentService.listar()]);
      if (!ativo()) return;
      setSchema(s);
      setEstados(Object.fromEntries(e.map((x) => [x.chave, x])));
      setErro(null);
    } catch (err) {
      if (ativo()) setErro(mensagemDeErro(err));
    }
  }, []);
  const atualizarEstado = (e: EstadoSecao) => setEstados((prev) => ({ ...prev, [e.chave]: e }));
  const pendentes = Object.values(estados).filter((e) => e.temRascunho);
  return { schema, estados, erro, loading, recarregar, atualizarEstado, pendentes };
}

/* ─── Valor inicial de um item novo de lista ───────────────────────────── */

export function valorVazio(campo: CampoSchema): unknown {
  switch (campo.tipo) {
    case "numero": return 0;
    case "booleano": return false;
    case "icone": return "Check";
    case "opcao": return campo.opcoes?.[0]?.valor ?? "";
    case "lista": return [];
    default: return "";
  }
}
const itemVazio = (campos: CampoSchema[]) => Object.fromEntries(campos.map((c) => [c.chave, valorVazio(c)]));

/* ─── Biblioteca de mídia (seletor) ────────────────────────────────────── */

export async function lerArquivoComoDataUrl(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(arquivo);
  });
}

export const MediaPicker: React.FC<{ aberto: boolean; onFechar: () => void; onEscolher: (url: string) => void }> = ({ aberto, onFechar, onEscolher }) => {
  const { toast } = useToast();
  const [midias, setMidias] = useState<SiteMidia[]>([]);
  const [enviando, setEnviando] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { loading, recarregar } = useCarregamento(async (ativo) => {
    if (!aberto) return;
    const m = await siteContentService.listarMidia().catch(() => []);
    if (ativo()) setMidias(m);
  }, [aberto]);

  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const m = await siteContentService.enviarMidia(await lerArquivoComoDataUrl(arquivo), arquivo.name);
      await recarregar();
      onEscolher(m.url);
    } catch (e) {
      toast({ variant: "destructive", title: "Imagem não enviada", description: mensagemDeErro(e) });
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-3xl border-neutral-800 bg-neutral-950 text-white">
        <DialogHeader>
          <DialogTitle>Biblioteca de Mídia</DialogTitle>
          <DialogDescription>Escolha uma imagem ou envie uma nova (JPG, PNG ou WEBP, até 5 MB).</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void enviar(e.target.files?.[0])} />
          <button type="button" className={btnPrimario} disabled={enviando} onClick={() => input.current?.click()}>
            {enviando ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Enviar imagem
          </button>
        </div>
        <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
          {loading && <p className="col-span-full py-8 text-center text-sm text-neutral-500">Carregando…</p>}
          {!loading && midias.length === 0 && (
            <p className="col-span-full py-8 text-center text-sm text-neutral-500">Nenhuma imagem enviada ainda.</p>
          )}
          {midias.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onEscolher(m.url)}
              className="group overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900 text-left transition hover:border-[#0055FF]"
            >
              <img src={m.url} alt={m.nome} className="h-28 w-full object-cover" loading="lazy" />
              <p className="truncate px-2 py-1.5 text-xs text-neutral-400 group-hover:text-white">{m.nome}</p>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

/* ─── Campos ───────────────────────────────────────────────────────────── */

const rotuloCls = "mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-neutral-400";
const selectCls = "h-9 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-white transition hover:border-neutral-600 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/20";

/** URL de imagem como o painel consegue exibir: /assets/... é do site, não do painel. */
export function urlDeImagem(url: string, siteUrl: string): string {
  return url.startsWith("/assets/") ? `${siteUrl}${url}` : url;
}

const Contador: React.FC<{ valor: string; max?: number }> = ({ valor, max }) =>
  max ? <span className={valor.length > max ? "text-red-400" : "text-neutral-600"}>{valor.length}/{max}</span> : null;

interface CampoProps {
  campo: CampoSchema;
  valor: unknown;
  onChange: (v: unknown) => void;
  schema: SiteSchema;
  siteUrl: string;
}

export const CampoEditor: React.FC<CampoProps> = ({ campo, valor, onChange, schema, siteUrl }) => {
  const [picker, setPicker] = useState(false);
  const ajuda = campo.ajuda ? <p className="mt-1 text-[11px] text-neutral-500">{campo.ajuda}</p> : null;
  const id = useId();

  switch (campo.tipo) {
    case "texto":
    case "textoLongo": {
      const v = String(valor ?? "");
      const max = campo.max ?? (campo.tipo === "texto" ? 200 : 2000);
      return (
        <div>
          <label htmlFor={id} className={rotuloCls}>
            <span>{campo.rotulo}{campo.opcional && <span className="text-neutral-600"> (opcional)</span>}</span>
            <Contador valor={v} max={max} />
          </label>
          {campo.tipo === "texto"
            ? <Input id={id} value={v} onChange={(e) => onChange(e.target.value)} />
            : <Textarea id={id} value={v} rows={3} onChange={(e) => onChange(e.target.value)} />}
          {ajuda}
        </div>
      );
    }
    case "numero":
      return (
        <div>
          <label htmlFor={id} className={rotuloCls}>{campo.rotulo}</label>
          <NumberInput
            id={id}
            value={Number(valor ?? 0)}
            onChange={onChange}
            className="flex h-9 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/20"
          />
          {ajuda}
        </div>
      );
    case "booleano":
      return (
        <label className="flex items-center gap-3 text-sm text-neutral-200">
          <Switch checked={!!valor} onCheckedChange={onChange} /> {campo.rotulo}
        </label>
      );
    case "icone": {
      const Previa = ICONES_PREVIA[String(valor)];
      return (
        <div>
          <label htmlFor={id} className={rotuloCls}>{campo.rotulo}</label>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-[#3C82FF]">
              {Previa ? <Previa size={17} /> : null}
            </span>
            <select id={id} value={String(valor ?? "")} onChange={(e) => onChange(e.target.value)} className={selectCls}>
              {schema.icones.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      );
    }
    case "opcao":
      return (
        <div>
          <label htmlFor={id} className={rotuloCls}>{campo.rotulo}</label>
          <select id={id} value={String(valor ?? "")} onChange={(e) => onChange(e.target.value)} className={selectCls}>
            {(campo.opcoes ?? []).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </select>
        </div>
      );
    case "link": {
      const v = String(valor ?? "");
      const interno = schema.linksInternos.some((l) => l.valor === v);
      const modo = v === "" ? "" : interno ? v : "__externo";
      return (
        <div>
          <label htmlFor={id} className={rotuloCls}>
            <span>{campo.rotulo}</span>
            {v === "" && campo.opcional !== false && <span className="text-amber-400">sem link — não aparece no site</span>}
          </label>
          <select
            id={id}
            value={modo}
            onChange={(e) => onChange(e.target.value === "__externo" ? "https://" : e.target.value)}
            className={selectCls}
          >
            {campo.opcional !== false && <option value="">Sem link</option>}
            {schema.linksInternos.map((l) => <option key={l.valor} value={l.valor}>{l.rotulo}</option>)}
            <option value="__externo">Outro endereço (https://, e-mail ou telefone)</option>
          </select>
          {modo === "__externo" && (
            <Input className="mt-2" value={v} placeholder="https://… · mailto:… · tel:+55…" onChange={(e) => onChange(e.target.value)} />
          )}
          {ajuda}
        </div>
      );
    }
    case "imagem": {
      const v = String(valor ?? "");
      return (
        <div>
          <span className={rotuloCls}>{campo.rotulo}</span>
          <div className="flex items-start gap-3">
            <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-700 bg-neutral-900">
              {v ? <img src={urlDeImagem(v, siteUrl)} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={22} className="text-neutral-600" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <button type="button" className={`${btnSecundario} justify-center`} onClick={() => setPicker(true)}>
                <ImagePlus size={16} /> Escolher da biblioteca
              </button>
              <Input value={v} placeholder="ou cole um endereço https://" onChange={(e) => onChange(e.target.value)} />
            </div>
          </div>
          {ajuda}
          <MediaPicker aberto={picker} onFechar={() => setPicker(false)} onEscolher={(url) => { onChange(url); setPicker(false); }} />
        </div>
      );
    }
    case "lista":
      return <ListaEditor campo={campo} valor={Array.isArray(valor) ? valor : []} onChange={onChange} schema={schema} siteUrl={siteUrl} />;
  }
};

const resumoDoItem = (item: Record<string, unknown>, campos: CampoSchema[]) => {
  const primeiro = campos.find((c) => (c.tipo === "texto" || c.tipo === "textoLongo") && String(item[c.chave] ?? "").trim());
  return primeiro ? String(item[primeiro.chave]) : "";
};

const ListaEditor: React.FC<Omit<CampoProps, "valor"> & { valor: unknown[] }> = ({ campo, valor, onChange, schema, siteUrl }) => {
  const [aberto, setAberto] = useState<number | null>(null);
  const campos = campo.campos ?? [];
  const max = campo.maxItens ?? 24;
  const min = campo.minItens ?? 0;
  const itens = valor as Record<string, unknown>[];
  const rotuloItem = campo.itemRotulo ?? "Item";

  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= itens.length) return;
    const copia = [...itens];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    onChange(copia);
    setAberto(aberto === i ? j : aberto);
  };

  return (
    <div>
      <div className={rotuloCls}>
        <span>{campo.rotulo}</span>
        <span className="text-neutral-600">{itens.length}/{max}</span>
      </div>
      {campo.ajuda && <p className="-mt-1 mb-2 text-[11px] text-neutral-500">{campo.ajuda}</p>}
      <div className="space-y-2">
        {itens.map((item, i) => (
          <div key={i} className={`rounded-lg border ${aberto === i ? "border-[#0055FF]/60 bg-neutral-900" : "border-neutral-800 bg-neutral-900/60"}`}>
            <div className="flex items-center gap-2 px-3 py-2">
              <button type="button" onClick={() => setAberto(aberto === i ? null : i)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
                {aberto === i ? <ChevronDown size={15} className="shrink-0 text-neutral-500" /> : <ChevronRight size={15} className="shrink-0 text-neutral-500" />}
                <span className="shrink-0 text-xs font-semibold text-neutral-500">{rotuloItem} {i + 1}</span>
                <span className="truncate text-neutral-200">{resumoDoItem(item, campos)}</span>
              </button>
              <button type="button" aria-label={`Subir ${rotuloItem} ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)} className="rounded p-1.5 text-neutral-500 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30">
                <ArrowUp size={14} />
              </button>
              <button type="button" aria-label={`Descer ${rotuloItem} ${i + 1}`} disabled={i === itens.length - 1} onClick={() => mover(i, 1)} className="rounded p-1.5 text-neutral-500 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30">
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                aria-label={`Remover ${rotuloItem} ${i + 1}`}
                disabled={itens.length <= min}
                onClick={() => { onChange(itens.filter((_, j) => j !== i)); setAberto(null); }}
                className="rounded p-1.5 text-neutral-500 transition hover:bg-red-950 hover:text-red-300 disabled:opacity-30"
              >
                <Trash2 size={14} />
              </button>
            </div>
            {aberto === i && (
              <div className="space-y-3 border-t border-neutral-800 px-3 py-3">
                {campos.map((c) => (
                  <CampoEditor
                    key={c.chave}
                    campo={c}
                    valor={item[c.chave]}
                    onChange={(v) => onChange(itens.map((it, j) => (j === i ? { ...it, [c.chave]: v } : it)))}
                    schema={schema}
                    siteUrl={siteUrl}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
        {itens.length < max && (
          <button
            type="button"
            onClick={() => { onChange([...itens, itemVazio(campos)]); setAberto(itens.length); }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-700 py-2 text-sm font-semibold text-[#3C82FF] transition hover:border-[#0055FF] hover:bg-[#0055FF]/5"
          >
            <Plus size={15} /> Adicionar {rotuloItem.toLowerCase()}
          </button>
        )}
      </div>
    </div>
  );
};

/* ─── Seção (formulário completo com salvar / descartar) ───────────────── */

interface SecaoEditorProps {
  secao: SecaoSchema;
  estado: EstadoSecao | undefined;
  schema: SiteSchema;
  siteUrl: string;
  onSalvo: (e: EstadoSecao) => void;
  /** Avisa o pai a cada edição (para a pré-visualização ao vivo). */
  onRascunhoLocal?: (chave: string, conteudo: Record<string, unknown>) => void;
}

export const SecaoEditor: React.FC<SecaoEditorProps> = ({ secao, estado, schema, siteUrl, onSalvo, onRascunhoLocal }) => {
  const { toast } = useToast();
  const base = estado?.conteudo ?? secao.padrao;
  const [local, setLocal] = useState<Record<string, unknown>>(base);
  const [salvando, setSalvando] = useState(false);
  // Recarregou do servidor (salvou, descartou, trocou de seção) → o formulário acompanha.
  const assinatura = JSON.stringify(base);
  const [ultima, setUltima] = useState(assinatura);
  if (assinatura !== ultima) {
    setUltima(assinatura);
    setLocal(base);
  }
  const alteradoNaTela = JSON.stringify(local) !== assinatura;
  const visivel = local._visivel !== false;

  const mudar = (chave: string, v: unknown) => {
    const novo = { ...local, [chave]: v };
    setLocal(novo);
    onRascunhoLocal?.(secao.chave, novo);
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      const e = await siteContentService.salvarRascunho(secao.chave, local);
      onSalvo(e);
      toast({ variant: "success", title: "Rascunho salvo", description: e.temRascunho ? "Publique na aba Publicação para ir ao ar." : "Igual ao que já está no site." });
    } catch (err) {
      toast({ variant: "destructive", title: "Não foi possível salvar", description: mensagemDeErro(err) });
    } finally {
      setSalvando(false);
    }
  };

  const descartar = async () => {
    try {
      await siteContentService.descartarRascunho(secao.chave);
      const e = { ...(estado as EstadoSecao), conteudo: estado?.publicado ?? secao.padrao, temRascunho: false, rascunhoAtualizadoEm: null, rascunhoAtualizadoPor: null };
      onSalvo(e);
      onRascunhoLocal?.(secao.chave, e.conteudo);
    } catch (err) {
      toast({ variant: "destructive", title: "Não foi possível descartar", description: mensagemDeErro(err) });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-white">
            {secao.nome}
            {estado?.temRascunho && <span className="rounded-full border border-amber-700/50 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">Rascunho não publicado</span>}
          </h2>
          {secao.descricao && <p className="mt-1 text-sm text-neutral-400">{secao.descricao}</p>}
          {estado?.rascunhoAtualizadoEm && (
            <p className="mt-1 text-xs text-neutral-500">
              Rascunho salvo em {new Date(estado.rascunhoAtualizadoEm).toLocaleString("pt-BR")}{estado.rascunhoAtualizadoPor ? ` por ${estado.rascunhoAtualizadoPor}` : ""}
            </p>
          )}
        </div>
        {secao.ocultavel && (
          <label className="flex items-center gap-2 text-sm text-neutral-200">
            {visivel ? <Eye size={16} className="text-[#3C82FF]" /> : <EyeOff size={16} className="text-neutral-500" />}
            <Switch checked={visivel} onCheckedChange={(v) => mudar("_visivel", v)} />
            {visivel ? "Visível no site" : "Oculta no site"}
          </label>
        )}
      </div>

      <div className={`space-y-4 ${visivel ? "" : "opacity-60"}`}>
        {secao.campos.map((c) => (
          <CampoEditor key={c.chave} campo={c} valor={local[c.chave]} onChange={(v) => mudar(c.chave, v)} schema={schema} siteUrl={siteUrl} />
        ))}
      </div>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-neutral-800 bg-neutral-900/95 px-4 py-3 backdrop-blur">
        {alteradoNaTela && <span className="mr-auto text-xs text-amber-300">Alterações ainda não salvas</span>}
        {estado?.temRascunho && !alteradoNaTela && (
          <button type="button" className={btnSecundario} onClick={() => void descartar()}>
            <RotateCcw size={15} /> Descartar rascunho
          </button>
        )}
        {alteradoNaTela && (
          <button type="button" className={btnSecundario} onClick={() => { setLocal(base); onRascunhoLocal?.(secao.chave, base); }}>
            Desfazer
          </button>
        )}
        <button type="button" className={btnPrimario} disabled={!alteradoNaTela || salvando} onClick={() => void salvar()}>
          {salvando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar rascunho
        </button>
      </div>
    </div>
  );
};
