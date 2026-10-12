import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { ExternalLink, Monitor, Smartphone } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { PaginaId } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SITE_ROLES, SITE_URL, urlDaPagina, btnSecundario } from "../components/shared";
import { SecaoEditor, useSiteDados } from "../components/editor";

// Ordem em que as seções aparecem em cada página do site (site/pages/*).
// Seções compartilhadas aparecem em várias páginas e são editadas uma vez só.
const ORDEM: Record<Exclude<PaginaId, "global">, string[]> = {
  inicio: ["inicio.carrossel", "inicio.sobre", "inicio.modelos", "compartilhado.recursos", "inicio.presenca", "inicio.depoimentos", "contato.investidor"],
  franquias: ["franquias.hero", "franquias.vantagens", "franquias.incluso", "franquias.jornada", "franquias.formulario", "franquias.chamada"],
  "white-label": ["white-label.hero", "white-label.como-funciona", "white-label.pacote", "compartilhado.recursos", "contato.investidor"],
  solucoes: ["solucoes.hero", "compartilhado.recursos", "solucoes.dashboards", "contato.investidor"],
  sistema: ["sistema.hero", "sistema.pilares", "sistema.detalhes", "sistema.infraestrutura", "contato.investidor"],
  funcionalidades: ["funcionalidades.hero", "funcionalidades.abas", "funcionalidades.comparativo", "funcionalidades.chamada", "contato.investidor"],
  motorista: ["motorista.hero", "motorista.ganhos", "motorista.passos", "motorista.planos", "motorista.recursos-app", "motorista.seguranca", "motorista.faq", "motorista.download"],
  contato: ["contato.hero", "contato.assuntos", "contato.formulario"],
};
const COMPARTILHADAS = new Set(["compartilhado.recursos", "contato.investidor"]);

// Origem do site, para o postMessage da pré-visualização ir só para ele.
const ORIGEM_SITE = (() => { try { return new URL(SITE_URL).origin; } catch { return "*"; } })();

const Paginas: React.FC = () => {
  const { user } = useAuth();
  const { schema, estados, erro, loading, atualizarEstado } = useSiteDados();
  const [pagina, setPagina] = useState<Exclude<PaginaId, "global">>("inicio");
  const [chave, setChave] = useState<string>(ORDEM.inicio[0]);
  const [largura, setLargura] = useState<"desktop" | "celular">("desktop");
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
  const rota = schema?.paginas.find((p) => p.id === pagina)?.rota ?? "/";

  const trocarPagina = (p: Exclude<PaginaId, "global">) => {
    setPagina(p);
    setChave(ORDEM[p][0]);
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader
        title="Páginas"
        subtitle="Escolha a página e a seção. Salvar guarda um rascunho; o site só muda ao publicar."
        actions={
          <a href={urlDaPagina(rota)} target="_blank" rel="noopener noreferrer" className={btnSecundario}>
            <ExternalLink size={16} /> Abrir página no site
          </a>
        }
      />
      <SiteTopNav />

      {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{erro}</p>}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(ORDEM) as Exclude<PaginaId, "global">[]).map((p) => {
          const nome = schema?.paginas.find((x) => x.id === p)?.nome ?? p;
          const pendentes = ORDEM[p].filter((c) => estados[c]?.temRascunho).length;
          return (
            <button
              key={p}
              type="button"
              onClick={() => trocarPagina(p)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                pagina === p ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FFAA]" : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#0055FF]"
              }`}
            >
              {nome}
              {pendentes > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-black">{pendentes}</span>}
            </button>
          );
        })}
      </div>

      {loading && !schema ? (
        <p className="text-sm text-neutral-500">Carregando…</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[230px_minmax(0,1fr)_minmax(0,1fr)]">
          {/* Seções */}
          <nav aria-label="Seções da página" className="space-y-1.5">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Seções, na ordem do site</p>
            {secoesDaPagina.map((s) => {
              const e = estados[s.chave];
              const oculta = e?.conteudo?._visivel === false;
              return (
                <button
                  key={s.chave}
                  type="button"
                  onClick={() => setChave(s.chave)}
                  className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${
                    chave === s.chave ? "border-[#0055FF]/70 bg-[#0055FF]/10 text-white" : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-700"
                  }`}
                >
                  <span className={`min-w-0 flex-1 truncate ${oculta ? "line-through opacity-60" : ""}`}>{s.nome}</span>
                  {COMPARTILHADAS.has(s.chave) && <span className="shrink-0 text-[10px] text-neutral-500">várias páginas</span>}
                  {e?.temRascunho && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" title="Rascunho não publicado" />}
                </button>
              );
            })}
          </nav>

          {/* Formulário */}
          <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            {secao && schema ? (
              <SecaoEditor
                key={secao.chave}
                secao={secao}
                estado={estados[secao.chave]}
                schema={schema}
                siteUrl={SITE_URL}
                onSalvo={atualizarEstado}
                onRascunhoLocal={(c, conteudo) => { rascunhosLocais.current[c] = conteudo; enviarPrevia(); }}
              />
            ) : (
              <p className="text-sm text-neutral-500">Escolha uma seção.</p>
            )}
          </section>

          {/* Pré-visualização */}
          <section aria-label="Pré-visualização" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-neutral-400">Pré-visualização do rascunho</p>
              <div className="flex overflow-hidden rounded-lg border border-neutral-800">
                <button type="button" aria-pressed={largura === "desktop"} onClick={() => setLargura("desktop")} className={`flex items-center gap-1.5 px-2.5 py-1 text-xs ${largura === "desktop" ? "bg-neutral-800 text-white" : "text-neutral-400"}`}>
                  <Monitor size={13} /> Computador
                </button>
                <button type="button" aria-pressed={largura === "celular"} onClick={() => setLargura("celular")} className={`flex items-center gap-1.5 px-2.5 py-1 text-xs ${largura === "celular" ? "bg-neutral-800 text-white" : "text-neutral-400"}`}>
                  <Smartphone size={13} /> Celular
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-neutral-800 bg-black">
              <div className={`mx-auto ${largura === "celular" ? "w-[390px] max-w-full" : "w-full"}`}>
                <iframe
                  ref={iframe}
                  key={pagina}
                  title="Pré-visualização do site"
                  src={`${SITE_URL}/?preview=1#${rota}`}
                  className="h-[720px] w-full bg-black"
                  onLoad={enviarPrevia}
                />
              </div>
            </div>
            <p className="text-[11px] text-neutral-500">Mostra o que você está editando, mesmo sem salvar. Visitantes continuam vendo a versão publicada.</p>
          </section>
        </div>
      )}
    </div>
  );
};

export default Paginas;
