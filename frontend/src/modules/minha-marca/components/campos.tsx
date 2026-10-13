import React, { useRef, useState } from "react";
import { AlertTriangle, Check, Link2, Loader2, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { CardGlow } from "../../../components/ui/card-glow";
import { HEX, normalizarHex } from "./cores";

/* ─── Card de seção com o efeito de cor do sistema ─────────────────────── */

export const Secao: React.FC<{ icone: React.ReactNode; titulo: string; descricao?: string; cor?: string; numero?: number; acoes?: React.ReactNode; children: React.ReactNode }> = ({ icone, titulo, descricao, cor = "#3C82FF", numero, acoes, children }) => (
  <section className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6" style={{ boxShadow: `0 18px 44px -34px ${cor}` }}>
    <CardGlow accent={cor} />
    <div className="relative mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${cor}1f`, color: cor, boxShadow: `0 0 14px ${cor}33` }}>{icone}</span>
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            {numero !== undefined && <span className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold" style={{ background: `${cor}26`, color: cor }}>PASSO {numero}</span>}
            {titulo}
          </h2>
          {descricao && <p className="mt-0.5 text-[13px] text-neutral-400">{descricao}</p>}
        </div>
      </div>
      {acoes}
    </div>
    <div className="relative">{children}</div>
  </section>
);

/* ─── Imagem da marca: enviar arquivo (ou colar URL), prévia e remover ─── */

const TIPOS_ACEITOS = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

export interface RegraImagem {
  /** Texto curto de recomendação exibido no campo. */
  dica: string;
  /** Avisos (não bloqueiam) a partir das dimensões reais da imagem. */
  avisos: (largura: number, altura: number) => string[];
  /** Formato da área de prévia. */
  proporcao: "quadrada" | "larga" | "vertical";
}

const lerArquivo = (f: File) => new Promise<string>((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => erro(new Error("Não foi possível ler o arquivo."));
  r.readAsDataURL(f);
});
const medir = (src: string) => new Promise<{ w: number; h: number }>((ok, erro) => {
  const img = new Image();
  img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
  img.onerror = () => erro(new Error("Arquivo de imagem inválido."));
  img.src = src;
});

export const CampoImagem: React.FC<{
  rotulo: string;
  valor: string | null;
  regra: RegraImagem;
  fundo: string;
  desabilitado?: boolean;
  /** Envia o arquivo ao backend e devolve a URL pública curta. */
  enviar: (dataUrl: string, nome: string) => Promise<string>;
  onChange: (url: string | null) => void;
}> = ({ rotulo, valor, regra, fundo, desabilitado, enviar, onChange }) => {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [modoUrl, setModoUrl] = useState(false);
  const [url, setUrl] = useState("");
  const [quebrada, setQuebrada] = useState(false);

  const processar = async (f: File | undefined) => {
    if (!f || desabilitado) return;
    setErro(null); setAvisos([]);
    if (!TIPOS_ACEITOS.includes(f.type)) return setErro("Formato não aceito — envie PNG, JPG ou WEBP (SVG não é aceito por segurança).");
    if (f.size > MAX_BYTES) return setErro(`Imagem com ${(f.size / 1024 / 1024).toFixed(1)} MB — o limite é 2 MB.`);
    setEnviando(true);
    try {
      const dataUrl = await lerArquivo(f);
      const { w, h } = await medir(dataUrl);
      setAvisos(regra.avisos(w, h));
      const publica = await enviar(dataUrl, f.name);
      setQuebrada(false);
      onChange(publica);
    } catch (e) {
      setErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? (e as Error).message ?? "Falha no envio.");
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  };

  const aplicarUrl = () => {
    const v = url.trim();
    if (!/^(https?:\/\/\S+|\/\S*)$/i.test(v)) return setErro("Use um endereço http(s):// ou um caminho que comece com /.");
    setErro(null); setQuebrada(false); onChange(v); setModoUrl(false); setUrl("");
  };

  const area = regra.proporcao === "quadrada" ? "aspect-square max-h-40" : regra.proporcao === "vertical" ? "aspect-[9/16] max-h-56" : "aspect-[16/7] max-h-36";

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate whitespace-nowrap text-sm font-medium text-neutral-200">{rotulo}</span>
        {valor && !desabilitado && (
          <button type="button" onClick={() => { onChange(null); setAvisos([]); }} className="flex shrink-0 items-center gap-1 text-xs text-neutral-500 transition hover:text-rose-300">
            <Trash2 size={12} /> Remover
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={desabilitado ? -1 : 0}
        aria-label={`${valor ? "Trocar" : "Enviar"} ${rotulo.toLowerCase()}`}
        onClick={() => !desabilitado && input.current?.click()}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !desabilitado) { e.preventDefault(); input.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); if (!desabilitado) setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); void processar(e.dataTransfer.files?.[0]); }}
        className={`group relative flex w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-all duration-200 ${area} ${
          desabilitado ? "cursor-not-allowed opacity-60" : "cursor-pointer"
        } ${arrastando ? "border-[#3C82FF] bg-[#0055FF]/10" : "border-neutral-700 hover:border-[#3C82FF]/70"}`}
        style={{ background: valor ? fundo : undefined }}
      >
        {valor && !quebrada ? (
          <img src={valor} alt={`${rotulo} atual`} onError={() => setQuebrada(true)} className="h-full w-full object-contain p-3" />
        ) : (
          <div className="flex flex-col items-center gap-1.5 px-3 text-center">
            {valor && quebrada ? <AlertTriangle size={22} className="text-amber-400" /> : <UploadCloud size={24} className="text-neutral-500 transition group-hover:text-[#3C82FF]" />}
            <span className="text-xs font-semibold text-neutral-300">{valor && quebrada ? "Imagem não carregou" : "Arraste ou clique para enviar"}</span>
            <span className="text-[11px] text-neutral-500">PNG, JPG ou WEBP · até 2 MB</span>
          </div>
        )}
        {valor && !quebrada && !desabilitado && (
          <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/60 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
            <RefreshCw size={14} /> Trocar imagem
          </span>
        )}
        {enviando && (
          <span className="absolute inset-0 flex items-center justify-center gap-2 bg-black/70 text-xs font-semibold text-white">
            <Loader2 size={16} className="animate-spin" /> Enviando…
          </span>
        )}
      </div>
      <input ref={input} type="file" accept={TIPOS_ACEITOS.join(",")} className="hidden" onChange={(e) => void processar(e.target.files?.[0])} />

      <p className="text-[11px] leading-relaxed text-neutral-500">{regra.dica}</p>
      {erro && <p className="flex items-start gap-1.5 text-xs text-rose-300"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{erro}</p>}
      {avisos.map((a) => <p key={a} className="flex items-start gap-1.5 text-xs text-amber-300"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{a}</p>)}

      {!desabilitado && (modoUrl ? (
        <div className="flex gap-1.5">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && aplicarUrl()}
            placeholder="https://… ou /caminho"
            aria-label={`Endereço da imagem — ${rotulo}`}
            className="h-8 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 text-xs text-white outline-none focus:border-blue-500"
          />
          <button type="button" onClick={aplicarUrl} className="rounded-lg bg-[#0055FF] px-2.5 text-xs font-semibold text-white"><Check size={13} /></button>
        </div>
      ) : (
        <button type="button" onClick={() => setModoUrl(true)} className="flex items-center gap-1 self-start text-[11px] text-neutral-500 transition hover:text-[#6B9BFF]">
          <Link2 size={12} /> Usar um endereço (URL) em vez de enviar
        </button>
      ))}
    </div>
  );
};

/* ─── Cor da marca: amostra clicável + hex validado ────────────────────── */

export const CampoCor: React.FC<{ rotulo: string; uso: string; valor: string; desabilitado?: boolean; onChange: (hex: string) => void }> = ({ rotulo, uso, valor, desabilitado, onChange }) => {
  const [texto, setTexto] = useState(valor);
  const [ultimo, setUltimo] = useState(valor);
  // Sincroniza o texto quando a cor muda por fora (paleta, descartar, troca de operação).
  if (valor !== ultimo) { setUltimo(valor); setTexto(valor); }
  const invalido = !HEX.test(texto.startsWith("#") ? texto : `#${texto}`);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-neutral-200">{rotulo}</span>
      <div className={`flex items-center gap-2 rounded-xl border bg-neutral-950 p-1.5 transition ${invalido ? "border-rose-700/70" : "border-neutral-700 focus-within:border-blue-500"}`}>
        <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-1 ring-white/15" style={{ background: valor }} title="Escolher cor">
          <input type="color" value={valor} disabled={desabilitado} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={`${rotulo} — seletor`} />
        </label>
        <input
          value={texto}
          disabled={desabilitado}
          // setUltimo(n): a mudança veio da digitação — não reescreve o texto no meio
          // (senão "#6D2" viraria "#66DD22" antes de terminar "#6D28D9").
          onChange={(e) => { setTexto(e.target.value); const n = normalizarHex(e.target.value); if (n) { setUltimo(n); onChange(n); } }}
          onBlur={() => setTexto(valor)}
          aria-label={`${rotulo} — código hexadecimal`}
          aria-invalid={invalido}
          className="h-9 min-w-0 flex-1 bg-transparent font-mono text-sm uppercase text-white outline-none"
        />
      </div>
      <span className="text-[11px] text-neutral-500">{invalido ? "Use um código como #0055FF" : uso}</span>
    </div>
  );
};

