import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ExternalLink, Eye, EyeOff, Loader2, Monitor, RefreshCw, Smartphone, Upload } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { EstadoSecao, PaginaId, mensagemDeErro, siteContentService } from "../../../services/site-content.service";
import { COR_DA_PAGINA, SiteTopNav, SitePageHeader, SITE_ROLES, SITE_URL, urlDaPagina, btnPrimario, btnSecundario } from "../components/shared";
import { SecaoEditor, useSiteDados } from "../components/editor";
import { CardGlow } from "../../../components/ui/card-glow";

type PaginaDoSite = Exclude<PaginaId, "global">;

// Ordem em que as seções aparecem em cada página do site (site/pages/*).
// Seções compartilhadas aparecem em várias páginas e são editadas uma vez só.
const ORDEM: Record<PaginaDoSite, string[]> = {
  inicio: ["inicio.carrossel", "inicio.sobre", "inicio.modelos", "compartilhado.recursos", "inicio.presenca", "inicio.depoimentos", "contato.investidor"],
  franquias: ["franquias.hero", "franquias.vantagens", "franquias.incluso", "franquias.jornada", "franquias.formulario", "franquias.chamada"],
  "white-label": ["white-label.hero", "white-label.como-funciona", "white-label.pacote", "compartilhado.recursos", "contato.investidor"],
  solucoes: ["solucoes.hero", "compartilhado.recursos", "solucoes.dashboards", "contato.investidor"],
  sistema: ["sistema.hero", "sistema.pilares", "sistema.detalhes", "sistema.infraestrutura", "contato.investidor"],
  funcionalidades: ["funcionalidades.hero", "funcionalidades.abas", "funcionalidades.comparativo", "funcionalidades.chamada", "contato.investidor"],
  motorista: ["motorista.hero", "motorista.ganhos", "motorista.passos", "motorista.planos", "motorista.recursos-app", "motorista.seguranca", "motorista.faq", "motorista.download"],
  contato: ["contato.hero", "contato.assuntos", "contato.formulario"],
};
const NOMES: Record<PaginaDoSite, string> = {
  inicio: "Início", franquias: "Franquias", "white-label": "White-Label", solucoes: "Soluções",
  sistema: "Sistema", funcionalidades: "Funcionalidades", motorista: "Motorista", contato: "Contato",
};
const ROTAS: Record<PaginaDoSite, string> = {
  inicio: "/", franquias: "/franquias", "white-label": "/white-label", solucoes: "/solucoes",
  sistema: "/sistema", funcionalidades: "/funcionalidades", motorista: "/motorista", contato: "/contato",
};
const COMPARTILHADAS = new Set(["compartilhado.recursos", "contato.investidor"]);
const PAGINAS = Object.keys(ORDEM) as PaginaDoSite[];
// Uma cor de destaque por página: o efeito em cores acompanha a página aberta.
const COR = COR_DA_PAGINA as Record<PaginaDoSite, string>;

// Origem do site, para o postMessage da pré-visualização ir só para ele.
const ORIGEM_SITE = (() => { try { return new URL(SITE_URL).origin; } catch { return "*"; } })();

const cartao = "rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950";

const Paginas: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { schema, estados, erro, loading, recarregar, atualizarEstado, pendentes } = useSiteDados();
  // ?pagina=<id> (vindo do Dashboard) abre direto aquela página.
  const [params] = useSearchParams();
  const inicial = (PAGINAS as string[]).includes(params.get("pagina") ?? "") ? (params.get("pagina") as PaginaDoSite) : "inicio";
  const [pagina, setPagina] = useState<PaginaDoSite>(inicial);
  const [chave, setChave] = useState<string>(ORDEM[inicial][0]);
  const [largura, setLargura] = useState<"desktop" | "celular">("desktop");
  const [alternando, setAlternando] = useState<string | null>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const rascunhosLocais = useRef<Record<string, Record<string, unknown>>>({});

  const enviarPrevia = useCallback(() => {
    const conteudo = { ...Object.fromEntries(Object.values(estados).map((e) => [e.chave, e.conteudo])), ...rascunhosLocais.current };
    iframe.current?.contentWindow?.postMessage({ tipo: "td-site-preview", conteudo }, ORIGEM_SITE);
  }, [estados]);

  // O site pede o conteúdo quando termina de carregar (e a cada troca de página no iframe).
  useEffect(() => {
    const aoReceber = (e: MessageEvent) => {
      if (e.origin === ORIGEM_SITE && e.data?.tipo === "td-site-preview-pronto") enviarPrevia();
    };
    window.addEventListener("message", aoReceber);
    return () => window.removeEventListener("message", aoReceber);
  }, [enviarPrevia]);
  useEffect(() => { enviarPrevia(); }, [enviarPrevia]);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const secoesDaPagina = ORDEM[pagina].map((c) => schema?.secoes.find((s) => s.chave === c)).filter(Boolean) as NonNullable<typeof schema>["secoes"];
  const secao = schema?.secoes.find((s) => s.chave === chave);
  const indice = ORDEM[pagina].indexOf(chave);
  const cor = COR[pagina];

  const trocarPagina = (p: PaginaDoSite) => {
    setPagina(p);
    setChave(ORDEM[p][0]);
    rascunhosLocais.current = {};
  };

  // Olho da estrutura: mostra/oculta a seção no site (vira rascunho, como qualquer edição).
  const alternarVisibilidade = async (e: EstadoSecao) => {
    setAlternando(e.chave);
    try {
      const visivel = e.conteudo._visivel !== false;
      const novo = await siteContentService.salvarRascunho(e.chave, { ...e.conteudo, _visivel: !visivel });
      atualizarEstado(novo);
      toast({ variant: "success", title: visivel ? "Seção oculta no rascunho" : "Seção visível no rascunho", description: "Publique para valer no site." });
    } catch (err) {
      toast({ variant: "destructive", title: "Não foi possível alterar", description: mensagemDeErro(err) });
    } finally {
      setAlternando(null);
    }
  };

  // Backend sem o módulo (ex.: container antigo) ou fora do ar: explica em vez de mostrar uma tela morta.
  if (erro && !schema) {
    return (
      <div className="space-y-8 p-6 text-white">
        <SitePageHeader title="Páginas" subtitle="Edite o conteúdo de cada página do site." />
        <SiteTopNav />
        <div className={`${cartao} flex flex-col items-start gap-4 border-amber-700/40 p-6`}>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400"><AlertTriangle size={22} /></span>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Não foi possível carregar as seções do site</h2>
            <p className="max-w-2xl text-sm text-neutral-400">
              O backend respondeu: <span className="font-mono text-neutral-300">{erro}</span>. Isso acontece quando o servidor ainda está numa versão
              anterior ao módulo Site Institucional — atualize o backend (<span className="font-mono">docker compose up -d --build backend</span>) e tente de novo.
            </p>
          </div>
          <button type="button" className={btnPrimario} onClick={() => void recarregar()}>
            <RefreshCw size={15} /> Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6 text-white">
      <SitePageHeader
        title="Páginas"
        subtitle="Clique numa seção, edite ao lado e veja o site acompanhar. Salvar guarda um rascunho; o site só muda ao publicar."
        actions={
          <>
            <a href={urlDaPagina(ROTAS[pagina])} target="_blank" rel="noopener noreferrer" className={btnSecundario}>
              <ExternalLink size={16} /> Abrir no site
            </a>
            <Link to="/site-institucional/publicacao" className={btnPrimario}>
              <Upload size={16} /> Revisar e publicar
              {pendentes.length > 0 && <span className="rounded-full bg-white/20 px-2 text-xs">{pendentes.length}</span>}
            </Link>
          </>
        }
      />
      <SiteTopNav />

      {loading && !schema ? (
        <div className={`${cartao} flex items-center gap-3 p-6 text-sm text-neutral-400`}>
          <Loader2 size={18} className="animate-spin text-[#3C82FF]" /> Carregando as seções do site…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_260px_minmax(0,1fr)] 2xl:grid-cols-[240px_260px_minmax(0,1fr)_minmax(0,0.9fr)]">
          {/* 1 · Páginas */}
          <nav aria-label="Páginas do site" className={`${cartao} relative h-fit overflow-hidden p-2`}>
            <CardGlow accent={cor} />
            <p className="relative px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-500">Páginas do site</p>
            <div className="relative space-y-0.5">
              {PAGINAS.map((p) => {
                const ativa = p === pagina;
                const c = COR[p];
                const rascunhos = ORDEM[p].filter((k) => estados[k]?.temRascunho).length;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => trocarPagina(p)}
                    aria-current={ativa ? "page" : undefined}
                    title={`${NOMES[p]} — ${ROTAS[p]}`}
                    className="group flex w-full items-center gap-2.5 rounded-xl border px-2 py-1.5 text-left transition-all duration-200 hover:-translate-y-px"
                    style={ativa
                      ? { borderColor: `${c}80`, background: `linear-gradient(90deg, ${c}2e, ${c}0a)`, boxShadow: `0 8px 24px -16px ${c}, inset 3px 0 0 ${c}` }
                      : { borderColor: "transparent" }}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold transition-transform duration-200 group-hover:scale-110"
                      style={ativa
                        ? { background: c, color: "#fff", boxShadow: `0 0 14px ${c}99` }
                        : { background: `${c}1a`, color: c }}
                    >
                      {NOMES[p].charAt(0)}
                    </span>
                    <span className={`min-w-0 flex-1 truncate text-[13px] ${ativa ? "font-bold text-white" : "font-medium text-neutral-300 group-hover:text-white"}`}>{NOMES[p]}</span>
                    {rascunhos > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-extrabold text-black">{rascunhos}</span>}
                    <span className="w-4 text-right text-[11px] tabular-nums text-neutral-600">{ORDEM[p].length}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* 2 · Estrutura da página */}
          <section aria-label={`Seções de ${NOMES[pagina]}`} className={`${cartao} relative h-fit overflow-hidden p-2.5`}>
            <CardGlow accent={cor} />
            <div className="relative mb-1.5 flex items-baseline justify-between px-1.5">
              <h2 className="flex items-center gap-2 text-[14px] font-bold">
                <span className="h-2 w-2 rounded-full" style={{ background: cor, boxShadow: `0 0 8px ${cor}` }} />
                {NOMES[pagina]}
              </h2>
              <span className="font-mono text-[11px] text-neutral-500">{ROTAS[pagina]}</span>
            </div>
            <div className="relative space-y-0.5">
              {secoesDaPagina.map((s, i) => {
                const e = estados[s.chave];
                const ativa = s.chave === chave;
                const oculta = e?.conteudo?._visivel === false;
                return (
                  <div
                    key={s.chave}
                    className="group flex items-center rounded-xl border transition-all duration-200 hover:bg-white/[0.03]"
                    style={ativa
                      ? { borderColor: `${cor}80`, background: `linear-gradient(90deg, ${cor}2e, ${cor}08)`, boxShadow: `0 8px 24px -18px ${cor}` }
                      : { borderColor: "transparent" }}
                  >
                    <button
                      type="button"
                      onClick={() => setChave(s.chave)}
                      aria-current={ativa ? "true" : undefined}
                      className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-2 pr-1 text-left"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold transition-colors"
                        style={ativa ? { background: cor, color: "#fff", boxShadow: `0 0 10px ${cor}88` } : { background: "rgba(255,255,255,0.04)", color: "#737373" }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] ${ativa ? "font-bold" : "font-medium"} ${oculta ? "text-neutral-500 line-through" : "text-neutral-200"}`}>{s.nome}</span>
                        {COMPARTILHADAS.has(s.chave) && <span className="block text-[10px] leading-tight" style={{ color: cor }}>também em outras páginas</span>}
                      </span>
                      {e?.temRascunho && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" title="Rascunho não publicado" />}
                    </button>
                    {s.ocultavel && e && (
                      <button
                        type="button"
                        aria-label={oculta ? `Mostrar ${s.nome} no site` : `Ocultar ${s.nome} do site`}
                        title={oculta ? "Mostrar no site" : "Ocultar do site"}
                        disabled={alternando === s.chave}
                        onClick={() => void alternarVisibilidade(e)}
                        className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition hover:bg-neutral-800"
                        style={{ color: oculta ? "#525252" : cor }}
                      >
                        {alternando === s.chave ? <Loader2 size={15} className="animate-spin" /> : oculta ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="relative mt-2 px-1.5 text-[11px] leading-relaxed text-neutral-500">O olho oculta a seção do site sem apagar o conteúdo.</p>
          </section>

          {/* 3 · Editor */}
          <section className="relative min-w-0 overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900" style={{ boxShadow: `0 18px 44px -30px ${cor}88` }}>
            <CardGlow accent={cor} secondary="#3C82FF" />
            <div className="relative flex items-center gap-2 border-b border-neutral-800 px-4 py-2.5">
              <span className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold text-white" style={{ background: cor }}>{String(indice + 1).padStart(2, "0")}</span>
              <p className="text-[11px] text-neutral-400">{NOMES[pagina]} › seção {indice + 1} de {ORDEM[pagina].length}</p>
            </div>
            <div className="relative p-4">
              {secao && schema ? (
                <SecaoEditor
                  key={secao.chave}
                  secao={secao}
                  estado={estados[secao.chave]}
                  schema={schema}
                  siteUrl={SITE_URL}
                  onSalvo={(e) => { atualizarEstado(e); delete rascunhosLocais.current[e.chave]; }}
                  onRascunhoLocal={(c, conteudo) => { rascunhosLocais.current[c] = conteudo; enviarPrevia(); }}
                />
              ) : (
                <p className="text-sm text-neutral-500">Escolha uma seção na lista.</p>
              )}
            </div>
          </section>

          {/* 4 · Pré-visualização */}
          <section aria-label="Pré-visualização" className="flex min-w-0 flex-col gap-2 lg:col-span-3 2xl:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-semibold text-neutral-400">
                Pré-visualização ao vivo
                <span className="inline-flex items-center gap-1 text-[11px] font-normal text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />sincronizada</span>
              </p>
              <div className="flex overflow-hidden rounded-lg border border-neutral-800">
                <button type="button" aria-pressed={largura === "desktop"} onClick={() => setLargura("desktop")} className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition ${largura === "desktop" ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`}>
                  <Monitor size={13} /> Computador
                </button>
                <button type="button" aria-pressed={largura === "celular"} onClick={() => setLargura("celular")} className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition ${largura === "celular" ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`}>
                  <Smartphone size={13} /> Celular
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-2xl border bg-black" style={{ borderColor: `${cor}40`, boxShadow: `0 30px 60px -30px ${cor}66` }}>
              <div className="flex h-8 items-center gap-1.5 bg-neutral-900 px-3">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
                <span className="ml-2 truncate rounded-md bg-neutral-950 px-2.5 py-0.5 text-[11px] text-neutral-500">{SITE_URL.replace(/^https?:\/\//, "")}{ROTAS[pagina] === "/" ? "" : ROTAS[pagina]}</span>
              </div>
              <div className={`mx-auto transition-all duration-300 ${largura === "celular" ? "w-[390px] max-w-full" : "w-full"}`}>
                <iframe
                  ref={iframe}
                  key={pagina}
                  title="Pré-visualização do site"
                  src={`${SITE_URL}/?preview=1#${ROTAS[pagina]}`}
                  className="h-[720px] w-full bg-black"
                  onLoad={enviarPrevia}
                />
              </div>
            </div>
            <p className="text-[11px] text-neutral-500">Mostra o que você está editando, mesmo sem salvar. Visitantes só veem depois de publicar.</p>
          </section>
        </div>
      )}
    </div>
  );
};

export default Paginas;
