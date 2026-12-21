import React, { useEffect, useState } from "react";
import {
  AlertTriangle, CheckCircle2, ChevronDown, Clock, Download, Eye, FileImage, FileText, FileX, History, Loader2, RefreshCw, Upload, XCircle, ZoomIn, ZoomOut,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../../components/ui/dialog";
import { CardGlow } from "../../../components/ui/card-glow";
import { dataBR, dataPassou } from "../../../components/PerfilPessoa";
import {
  ArquivoDocumentoMotorista, documentosEnviadosService, EnvioDocumentoResumo, SituacaoDocumentoMotorista,
} from "../../../services/motoristas-mock.service";
import { Motorista } from "../../../services/motoristas.service";
import { useCarregamento } from "../../../hooks/useCarregamento";

/* Documentos do motorista (página de detalhes) — os tipos que a operação exige
   (catálogo de Tipos de Documento) cruzados com o que o motorista enviou.
   Somente leitura: aprovar/reprovar continua em Aprovações. O arquivo é
   baixado só ao abrir, por rota autenticada e com a checagem de tenant do
   backend; nada aqui altera os documentos. */

const ACCENT = "#3C82FF";

type Situacao = "APROVADO" | "PENDENTE" | "REPROVADO" | "NAO_ENVIADO" | "INDISPONIVEL";

const SITUACAO: Record<Situacao, { rotulo: string; cor: string; icone: React.ReactNode }> = {
  APROVADO: { rotulo: "Aprovado", cor: "#00C896", icone: <CheckCircle2 size={14} /> },
  PENDENTE: { rotulo: "Enviado · em análise", cor: "#3C82FF", icone: <Clock size={14} /> },
  REPROVADO: { rotulo: "Reprovado", cor: "#EF4444", icone: <XCircle size={14} /> },
  NAO_ENVIADO: { rotulo: "Pendente de envio", cor: "#F59E0B", icone: <AlertTriangle size={14} /> },
  INDISPONIVEL: { rotulo: "Arquivo indisponível", cor: "#737373", icone: <FileX size={14} /> },
};

const situacaoDe = (envio: EnvioDocumentoResumo | null): Situacao =>
  !envio ? "NAO_ENVIADO" : !envio.temArquivo ? "INDISPONIVEL" : envio.status;

const Selo: React.FC<{ situacao: Situacao; opcional?: boolean }> = ({ situacao, opcional }) => {
  const s = SITUACAO[situacao];
  const cor = situacao === "NAO_ENVIADO" && opcional ? "#737373" : s.cor;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: `${cor}55`, background: `${cor}1a`, color: cor }}>
      {s.icone} {situacao === "NAO_ENVIADO" && opcional ? "Não enviado" : s.rotulo}
    </span>
  );
};

/* ─── Visualizador ─────────────────────────────────────────────────────── */

export type FonteDocumento =
  | { tipo: "enviado"; documentoId: string; titulo: string }
  /** Arquivos antigos guardados no próprio cadastro (URL ou data URL). */
  | { tipo: "cadastro"; url: string; titulo: string };

const ehPdf = (mime: string) => mime === "application/pdf";
const ehImagem = (mime: string) => mime.startsWith("image/");

const mimeDeUrl = (url: string) => {
  const m = /^data:([^;,]+)/.exec(url)?.[1];
  if (m) return m;
  if (/\.pdf(\?|$)/i.test(url)) return "application/pdf";
  if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) return "image/*";
  return "application/octet-stream";
};

// Só http(s), caminho relativo ou data URL de imagem/PDF — nada de javascript: etc.
const URL_CADASTRO_SEGURA = /^(https?:\/\/|\/|data:(image\/|application\/pdf))/i;

export const VisualizadorDocumento: React.FC<{ fonte: FonteDocumento | null; onClose: () => void }> = ({ fonte, onClose }) => (
  <Dialog open={!!fonte} onOpenChange={(o) => !o && onClose()}>
    {/* z-[70]: acima do menu lateral (z-[60]). */}
    <DialogContent className="z-[70] max-w-4xl border-neutral-800 bg-neutral-950 p-3 sm:p-4">
      {/* key: cada documento aberto começa com estado limpo. */}
      {fonte && <ConteudoVisualizador key={fonte.tipo === "enviado" ? fonte.documentoId : fonte.url} fonte={fonte} />}
    </DialogContent>
  </Dialog>
);

const ConteudoVisualizador: React.FC<{ fonte: FonteDocumento }> = ({ fonte }) => {
  const doCadastro = fonte.tipo === "cadastro";
  const cadastroValido = doCadastro && URL_CADASTRO_SEGURA.test(fonte.url);
  const [arquivo, setArquivo] = useState<ArquivoDocumentoMotorista | null>(
    cadastroValido ? { url: fonte.url, mime: mimeDeUrl(fonte.url), nome: fonte.titulo, tamanho: 0 } : null,
  );
  const [erro, setErro] = useState<string | null>(doCadastro && !cadastroValido ? "Endereço do arquivo inválido." : null);
  const [carregando, setCarregando] = useState(!doCadastro);
  const [zoom, setZoom] = useState(false);
  const [imagemFalhou, setImagemFalhou] = useState(false);

  useEffect(() => {
    if (fonte.tipo !== "enviado") return undefined;
    let ativo = true;
    let criado: string | null = null;
    documentosEnviadosService.arquivo(fonte.documentoId)
      .then((a) => { criado = a.url; if (ativo) setArquivo(a); else URL.revokeObjectURL(a.url); })
      .catch((e) => {
        if (!ativo) return;
        const st = (e as { response?: { status?: number } })?.response?.status;
        setErro(st === 404 ? "Este documento não tem arquivo armazenado." : st === 403 ? "Você não tem permissão para abrir este documento." : "Não foi possível abrir o arquivo agora. Tente novamente.");
      })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; if (criado) URL.revokeObjectURL(criado); };
  }, [fonte]);

  const nomeDownload = arquivo?.nome && arquivo.nome !== fonte.titulo ? arquivo.nome : `${fonte.titulo}${arquivo && ehPdf(arquivo.mime) ? ".pdf" : ""}`;

  return (
    <>
        <DialogTitle className="pr-8 text-base">{fonte.titulo}</DialogTitle>
        <DialogDescription className="sr-only">Visualização do documento enviado pelo motorista.</DialogDescription>

        <div className="mt-3 flex min-h-[320px] items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-black/40">
          {carregando ? (
            <span className="flex items-center gap-2 text-sm text-neutral-400"><Loader2 size={18} className="animate-spin" /> Abrindo documento…</span>
          ) : erro ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <FileX size={28} className="text-neutral-500" />
              <p className="text-sm text-neutral-300">{erro}</p>
            </div>
          ) : arquivo && ehPdf(arquivo.mime) ? (
            <iframe title={fonte.titulo} src={arquivo.url} className="h-[72vh] w-full bg-white" />
          ) : arquivo && (ehImagem(arquivo.mime)) && !imagemFalhou ? (
            <div className={`max-h-[72vh] w-full overflow-auto ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`} onClick={() => setZoom((z) => !z)}>
              <img src={arquivo.url} alt={fonte.titulo} onError={() => setImagemFalhou(true)} className={`mx-auto transition-all duration-300 ${zoom ? "max-w-none" : "max-h-[70vh] max-w-full object-contain"}`} />
            </div>
          ) : arquivo ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <FileText size={28} className="text-neutral-500" />
              <p className="text-sm text-neutral-300">{imagemFalhou ? "Não foi possível exibir esta imagem." : "Este formato não pode ser exibido no navegador."} Use o botão Baixar.</p>
            </div>
          ) : null}
        </div>

        {arquivo && !erro && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-neutral-500">{ehPdf(arquivo.mime) ? "PDF" : ehImagem(arquivo.mime) ? "Imagem" : "Arquivo"}{arquivo.tamanho ? ` · ${(arquivo.tamanho / 1024 / 1024).toFixed(2).replace(".", ",")} MB` : ""}</span>
            <div className="flex gap-2">
              {ehImagem(arquivo.mime) && !imagemFalhou && (
                <button type="button" onClick={() => setZoom((z) => !z)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-neutral-600">
                  {zoom ? <><ZoomOut size={13} /> Ajustar à tela</> : <><ZoomIn size={13} /> Tamanho real</>}
                </button>
              )}
              <a href={arquivo.url} download={nomeDownload} className="inline-flex items-center gap-1.5 rounded-lg border border-[#0047DD] bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]">
                <Download size={13} /> Baixar
              </a>
            </div>
          </div>
        )}
    </>
  );
};

/* ─── Card de um tipo de documento ─────────────────────────────────────── */

const TIPOS_ENVIO = ["application/pdf", "image/jpeg", "image/png"]; // mesmos do validador do backend (IsSafeFileBase64)
const MAX_ENVIO = 10 * 1024 * 1024;

const lerComoDataUrl = (f: File) => new Promise<string>((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => erro(new Error("Não foi possível ler o arquivo."));
  r.readAsDataURL(f);
});

/** Decisão sobre o envio atual de um documento (tela de Análise de Cadastro). */
export interface AcoesAnaliseDocumento {
  aprovar: (documentoId: string) => Promise<void>;
  /** Abre o diálogo de motivo; a página chama `recarregar` da seção depois de decidir. */
  reprovar: (documentoId: string, nomeTipo: string) => void;
  pedirReenvio: (documentoId: string) => Promise<void>;
}

/** Miniatura da imagem enviada — baixada pela rota autenticada só quando o card entra na tela. */
const Miniatura: React.FC<{ documentoId: string; titulo: string; onAbrir: () => void }> = ({ documentoId, titulo, onAbrir }) => {
  const [estado, setEstado] = useState<{ url: string; mime: string } | "erro" | null>(null);
  const [visivel, setVisivel] = useState(false);
  const ref = React.useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || visivel) return undefined;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisivel(true); obs.disconnect(); } }, { rootMargin: "200px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [visivel]);

  useEffect(() => {
    if (!visivel) return undefined;
    let ativo = true;
    let criado: string | null = null;
    documentosEnviadosService.arquivo(documentoId)
      .then((a) => { criado = a.url; if (ativo) setEstado({ url: a.url, mime: a.mime }); else URL.revokeObjectURL(a.url); })
      .catch(() => { if (ativo) setEstado("erro"); });
    return () => { ativo = false; if (criado) URL.revokeObjectURL(criado); };
  }, [documentoId, visivel]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={(e) => { e.stopPropagation(); onAbrir(); }}
      title={`Ampliar ${titulo}`}
      className="relative flex h-36 w-full items-center justify-center overflow-hidden border-y border-neutral-800/80 bg-black/40"
    >
      {estado === null ? (
        <Loader2 size={18} className="animate-spin text-neutral-600" />
      ) : estado === "erro" ? (
        <span className="flex flex-col items-center gap-1 text-[11px] text-neutral-500"><FileX size={18} /> Não foi possível carregar</span>
      ) : ehImagem(estado.mime) ? (
        <>
          <img src={estado.url} alt={titulo} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white"><ZoomIn size={11} /> Ampliar</span>
        </>
      ) : (
        <span className="flex flex-col items-center gap-1 text-xs text-neutral-300"><FileText size={22} className="text-red-300" /> {ehPdf(estado.mime) ? "PDF — clique para abrir" : "Arquivo — clique para abrir"}</span>
      )}
    </button>
  );
};

const CardDocumento: React.FC<{
  item: SituacaoDocumentoMotorista;
  abrir: (f: FonteDocumento) => void;
  /** Envio pelo painel em nome do motorista (entra "em análise", segue para Aprovações). */
  enviar?: (tipoDocumentoId: string, arquivo: File) => Promise<void>;
  analise?: AcoesAnaliseDocumento;
  miniatura?: boolean;
}> = ({ item, abrir, enviar, analise, miniatura }) => {
  const [decidindo, setDecidindo] = useState<"aprovar" | "reenvio" | null>(null);
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const inputArquivo = React.useRef<HTMLInputElement>(null);
  const aoEscolher = async (f: File | undefined) => {
    if (inputArquivo.current) inputArquivo.current.value = "";
    if (!f || !enviar) return;
    setErroEnvio(null);
    if (!TIPOS_ENVIO.includes(f.type)) return setErroEnvio("Envie PDF, JPG ou PNG.");
    if (f.size > MAX_ENVIO) return setErroEnvio(`Arquivo com ${(f.size / 1024 / 1024).toFixed(1)} MB — o limite é 10 MB.`);
    setEnviando(true);
    try { await enviar(item.tipoDocumentoId, f); }
    catch (e) {
      const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
      setErroEnvio(Array.isArray(m) ? m.join(" ") : m ?? "Não foi possível enviar o arquivo.");
    } finally { setEnviando(false); }
  };
  const envio = item.atual;
  const situacao = situacaoDe(envio);
  const cor = situacao === "NAO_ENVIADO" && !item.obrigatorio ? "#737373" : SITUACAO[situacao].cor;
  const vencido = item.controlarVencimento && envio?.validade ? dataPassou(envio.validade) : false;
  const podeAbrir = !!envio?.temArquivo;
  const abrirEnvio = (e: EnvioDocumentoResumo, sufixo = "") => abrir({ tipo: "enviado", documentoId: e.documentoId, titulo: `${item.nome}${sufixo}` });

  return (
    <article
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700 ${podeAbrir ? "cursor-pointer" : ""}`}
      style={{ boxShadow: `0 14px 32px -26px ${cor}` }}
      onClick={() => podeAbrir && envio && abrirEnvio(envio)}
      onKeyDown={(e) => { if (e.key === "Enter" && podeAbrir && envio) abrirEnvio(envio); }}
      tabIndex={podeAbrir ? 0 : -1}
      aria-label={podeAbrir ? `Abrir ${item.nome}` : `${item.nome}: ${SITUACAO[situacao].rotulo}`}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
      <span className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-35" style={{ background: cor }} />

      <div className="relative flex items-start gap-3 p-4 pb-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105" style={{ background: `${cor}1f`, color: cor }}>
          {situacao === "NAO_ENVIADO" ? <FileX size={18} /> : envio?.arquivoNome && /\.pdf$/i.test(envio.arquivoNome) ? <FileText size={18} /> : <FileImage size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-snug text-white">{item.nome}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Selo situacao={situacao} opcional={!item.obrigatorio} />
            {item.obrigatorio ? <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">Obrigatório</span> : <span className="text-[10px] uppercase tracking-wide text-neutral-600">Opcional</span>}
            {!item.ativo && <span className="text-[10px] uppercase tracking-wide text-neutral-600">· tipo desativado</span>}
          </div>
        </div>
      </div>

      {miniatura && podeAbrir && envio && (
        <Miniatura key={envio.documentoId} documentoId={envio.documentoId} titulo={item.nome} onAbrir={() => abrirEnvio(envio)} />
      )}

      <div className={`relative flex-1 space-y-1 px-4 pb-3 text-xs text-neutral-400 ${miniatura && podeAbrir ? "pt-3" : ""}`}>
        {item.descricao && <p className="line-clamp-2 text-neutral-500">{item.descricao}</p>}
        {item.exigirFrenteVerso && <p className="text-neutral-500">Exige frente e verso.</p>}
        {envio ? (
          <>
            <p>Enviado em <span className="text-neutral-300">{dataBR(envio.enviadoEm)}</span>{envio.decididoEm ? <> · {envio.status === "APROVADO" ? "aprovado" : "analisado"} em <span className="text-neutral-300">{dataBR(envio.decididoEm)}</span></> : null}</p>
            {item.controlarVencimento && (
              envio.validade
                ? <p className={vencido ? "font-semibold text-red-400" : ""}>{vencido ? "Vencido em" : "Válido até"} {dataBR(envio.validade)}</p>
                : <p className="text-neutral-600">Validade não informada</p>
            )}
            {envio.status === "REPROVADO" && envio.motivoReprovacao && <p className="rounded-md border border-red-900/40 bg-red-950/20 px-2 py-1 text-red-300">Motivo: {envio.motivoReprovacao}</p>}
            {!envio.temArquivo && <p className="text-neutral-500">O envio foi registrado, mas o arquivo não está armazenado.</p>}
          </>
        ) : (
          <p className={item.obrigatorio ? "text-amber-300/90" : "text-neutral-600"}>{item.obrigatorio ? "O motorista ainda não enviou este documento." : "Não enviado (opcional)."}</p>
        )}
      </div>

      <div className="relative flex items-center justify-between gap-2 border-t border-neutral-800/80 px-4 py-2" onClick={(e) => e.stopPropagation()}>
        {item.anteriores.length > 0 ? (
          <button type="button" onClick={() => setMostrarHistorico((v) => !v)} aria-expanded={mostrarHistorico} className="inline-flex items-center gap-1 text-[11px] text-neutral-500 transition hover:text-neutral-200">
            <History size={12} /> {item.anteriores.length} envio{item.anteriores.length > 1 ? "s" : ""} anterior{item.anteriores.length > 1 ? "es" : ""}
            <ChevronDown size={12} className={`transition ${mostrarHistorico ? "rotate-180" : ""}`} />
          </button>
        ) : <span />}
        <div className="flex items-center gap-1">
          {enviar && item.ativo && (
            <>
              <button type="button" disabled={enviando} onClick={() => inputArquivo.current?.click()} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-neutral-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50">
                {enviando ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} {enviando ? "Enviando…" : envio ? "Substituir" : "Enviar arquivo"}
              </button>
              <input ref={inputArquivo} type="file" accept={TIPOS_ENVIO.join(",")} className="hidden" onChange={(e) => void aoEscolher(e.target.files?.[0])} />
            </>
          )}
          {podeAbrir && envio && (
            <button type="button" onClick={() => abrirEnvio(envio)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#6B9BFF] transition hover:bg-[#0055FF]/10 hover:text-white">
              <Eye size={13} /> Abrir
            </button>
          )}
        </div>
      </div>
      {analise && envio?.status === "PENDENTE" && (
        <div className="relative grid grid-cols-3 gap-1.5 border-t border-neutral-800/80 bg-neutral-950/60 p-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={!!decidindo}
            onClick={async () => { setDecidindo("aprovar"); try { await analise.aprovar(envio.documentoId); } finally { setDecidindo(null); } }}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-700/50 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            {decidindo === "aprovar" ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Aprovar
          </button>
          <button
            type="button"
            disabled={!!decidindo}
            onClick={() => analise.reprovar(envio.documentoId, item.nome)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-700/50 bg-red-500/10 px-2 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
          >
            <XCircle size={12} /> Reprovar
          </button>
          <button
            type="button"
            disabled={!!decidindo}
            onClick={async () => { setDecidindo("reenvio"); try { await analise.pedirReenvio(envio.documentoId); } finally { setDecidindo(null); } }}
            title="Reprova este envio pedindo que o motorista mande o arquivo de novo"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-[11px] font-semibold text-neutral-300 transition hover:border-amber-500/60 hover:text-white disabled:opacity-50"
          >
            {decidindo === "reenvio" ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Reenvio
          </button>
        </div>
      )}
      {erroEnvio && <p className="relative border-t border-neutral-800/80 px-4 py-2 text-[11px] text-red-300" onClick={(e) => e.stopPropagation()}>{erroEnvio}</p>}

      {mostrarHistorico && (
        <ul className="relative space-y-1 border-t border-neutral-800/80 bg-neutral-950/60 px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
          {item.anteriores.map((a) => (
            <li key={a.documentoId} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex min-w-0 items-center gap-1.5 text-neutral-400">
                <Selo situacao={situacaoDe(a)} /> <span className="truncate">{dataBR(a.enviadoEm)}</span>
              </span>
              {a.temArquivo && (
                <button type="button" onClick={() => abrirEnvio(a, ` (envio de ${dataBR(a.enviadoEm)})`)} className="shrink-0 text-[#6B9BFF] transition hover:text-white">Abrir</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
};

/* ─── Seção ────────────────────────────────────────────────────────────── */

export const DocumentosMotoristaSection: React.FC<{
  motorista: Motorista;
  /** Tela de Análise de Cadastro: aprovar/reprovar/pedir reenvio do envio atual. */
  analise?: AcoesAnaliseDocumento;
  /** Mostra a imagem enviada dentro do card (análise). */
  miniaturas?: boolean;
  /** Muda para forçar a releitura (ex.: depois de reprovar pelo diálogo da página). */
  versao?: number;
  /** Situação carregada — a página monta a Central de Pendências com ela. */
  onCarregado?: (itens: SituacaoDocumentoMotorista[]) => void;
}> = ({ motorista, analise, miniaturas, versao = 0, onCarregado }) => {
  const [itens, setItens] = useState<SituacaoDocumentoMotorista[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<FonteDocumento | null>(null);
  const avisar = React.useRef(onCarregado);
  useEffect(() => { avisar.current = onCarregado; });

  const { loading, recarregar } = useCarregamento((ativo) => {
    setErro(null);
    return documentosEnviadosService.situacao(motorista.id)
      .then((r) => { if (ativo()) { setItens(r); avisar.current?.(r); } })
      .catch((e) => {
        if (!ativo()) return;
        const st = (e as { response?: { status?: number } })?.response?.status;
        setItens([]);
        setErro(st === 403 ? "Você não tem permissão para ver os documentos deste motorista." : "Não foi possível carregar os documentos agora.");
      });
  }, [motorista.id, versao]);

  // Decisão pelo card: executa e relê a situação (status e histórico mudam).
  const acoes: AcoesAnaliseDocumento | undefined = analise && {
    aprovar: async (id) => { await analise.aprovar(id); await recarregar(); },
    reprovar: analise.reprovar,
    pedirReenvio: async (id) => { await analise.pedirReenvio(id); await recarregar(); },
  };

  // Envio pelo painel (POST /motoristas/documentos — tenant do motorista e do tipo conferidos no backend).
  // Cria um novo envio "em análise"; os anteriores continuam no histórico do card.
  const enviar = async (tipoDocumentoId: string, arquivo: File) => {
    const dataUrl = await lerComoDataUrl(arquivo);
    await documentosEnviadosService.enviar(motorista.id, tipoDocumentoId, dataUrl, arquivo.name);
    await recarregar();
  };

  // Arquivos antigos guardados no próprio cadastro (autocadastro anterior ao catálogo de tipos).
  const doCadastro = [
    { rotulo: "CNH — frente", url: motorista.cnhFrontUrl },
    { rotulo: "CNH — verso", url: motorista.cnhBackUrl },
    { rotulo: "Comprovante de residência", url: motorista.addressProofUrl },
  ].filter((a): a is { rotulo: string; url: string } => !!a.url);

  const ativos = itens.filter((i) => i.ativo);
  const obrigatorios = ativos.filter((i) => i.obrigatorio);
  const aprovadosObrig = obrigatorios.filter((i) => situacaoDe(i.atual) === "APROVADO").length;
  const pct = obrigatorios.length ? Math.round((aprovadosObrig / obrigatorios.length) * 100) : 100;
  const contagem = (s: Situacao) => itens.filter((i) => situacaoDe(i.atual) === s).length;
  const vencidos = itens.filter((i) => i.controlarVencimento && i.atual?.validade && dataPassou(i.atual.validade)).length;

  return (
    <section className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ boxShadow: `0 16px 40px -26px ${ACCENT}55` }}>
      <CardGlow accent={ACCENT} />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Documentos</h2>
          <p className="mt-0.5 text-sm text-neutral-400">Documentos exigidos pela operação e o que o motorista enviou. Clique para abrir o arquivo.</p>
        </div>
        {!loading && !erro && obrigatorios.length > 0 && (
          <div className="min-w-[200px]">
            <div className="flex items-baseline justify-between text-xs text-neutral-400">
              <span>Obrigatórios aprovados</span>
              <span className="font-semibold tabular-nums text-white">{aprovadosObrig}/{obrigatorios.length}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-800">
              <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: pct === 100 ? "#00C896" : ACCENT }} />
            </div>
          </div>
        )}
      </div>

      <div className="relative mt-4">
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-neutral-800/40" />)}</div>
        ) : erro ? (
          <p className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</p>
        ) : (
          <>
            {itens.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1.5 text-[11px]">
                {(["APROVADO", "PENDENTE", "REPROVADO", "NAO_ENVIADO", "INDISPONIVEL"] as Situacao[]).filter((s) => contagem(s) > 0).map((s) => (
                  <span key={s} className="rounded-full border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-neutral-400">
                    <span style={{ color: SITUACAO[s].cor }}>●</span> {SITUACAO[s].rotulo}: <b className="text-neutral-200">{contagem(s)}</b>
                  </span>
                ))}
                {vencidos > 0 && <span className="rounded-full border border-red-900/50 bg-red-950/30 px-2 py-0.5 font-semibold text-red-300">{vencidos} vencido{vencidos > 1 ? "s" : ""}</span>}
              </div>
            )}

            {itens.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-800 px-4 py-8 text-center text-sm text-neutral-500">
                A operação deste motorista ainda não tem tipos de documento configurados (Motoristas → Documentos Obrigatórios).
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {itens.map((i) => <CardDocumento key={i.tipoDocumentoId} item={i} abrir={setAberto} enviar={enviar} analise={acoes} miniatura={miniaturas} />)}
              </div>
            )}

            {doCadastro.length > 0 && (
              <div className="mt-5 border-t border-neutral-800 pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500">Arquivos enviados no cadastro inicial</p>
                {miniaturas ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {doCadastro.map((a) => (
                      <button key={a.rotulo} type="button" onClick={() => setAberto({ tipo: "cadastro", url: a.url, titulo: a.rotulo })} className="group overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950 text-left transition hover:-translate-y-0.5 hover:border-[#3C82FF]/60">
                        <span className="flex h-36 items-center justify-center overflow-hidden bg-black/40">
                          {URL_CADASTRO_SEGURA.test(a.url) && ehImagem(mimeDeUrl(a.url))
                            ? <img src={a.url} alt={a.rotulo} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                            : <FileText size={22} className="text-neutral-500" />}
                        </span>
                        <span className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-neutral-200"><Eye size={13} /> {a.rotulo}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                <div className="flex flex-wrap gap-2">
                  {doCadastro.map((a) => (
                    <button key={a.rotulo} type="button" onClick={() => setAberto({ tipo: "cadastro", url: a.url, titulo: a.rotulo })} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:-translate-y-0.5 hover:border-[#3C82FF]/60 hover:text-white">
                      <Eye size={13} /> {a.rotulo}
                    </button>
                  ))}
                </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <VisualizadorDocumento fonte={aberto} onClose={() => setAberto(null)} />
    </section>
  );
};
