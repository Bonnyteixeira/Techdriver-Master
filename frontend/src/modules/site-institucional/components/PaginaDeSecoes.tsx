import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../../contexts/AuthContext";
import { SecaoSchema } from "../../../services/site-content.service";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { CardGlow } from "../../../components/ui/card-glow";
import { ACCENT, SiteTopNav, SitePageHeader, SITE_ROLES, SITE_URL, btnPrimario } from "./shared";
import { SecaoEditor, useSiteDados } from "./editor";

// Abas que editam um conjunto fixo de seções (Contato/Menu/Rodapé, SEO):
// lista à esquerda, formulário à direita. `extra` desenha algo ao lado do
// formulário da seção escolhida (ex.: prévia do Google no SEO).
export const PaginaDeSecoes: React.FC<{
  titulo: string;
  subtitulo: string;
  filtro: (s: SecaoSchema) => boolean;
  rotuloDaSecao?: (s: SecaoSchema, nomeDaPagina: string) => string;
  extra?: (s: SecaoSchema, conteudo: Record<string, unknown>) => React.ReactNode;
}> = ({ titulo, subtitulo, filtro, rotuloDaSecao, extra }) => {
  const { user } = useAuth();
  const { schema, estados, erro, loading, recarregar, atualizarEstado } = useSiteDados();
  const [chave, setChave] = useState<string | null>(null);
  const [aoVivo, setAoVivo] = useState<Record<string, Record<string, unknown>>>({});

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const secoes = schema?.secoes.filter(filtro) ?? [];
  const secao = secoes.find((s) => s.chave === chave) ?? secoes[0];
  const nomePagina = (s: SecaoSchema) => schema?.paginas.find((p) => p.id === s.pagina)?.nome ?? s.pagina;

  return (
    <div className="space-y-8 p-6 text-white">
      <SitePageHeader title={titulo} subtitle={subtitulo} />
      <SiteTopNav />
      {erro && !schema ? (
        // Backend sem o módulo (ex.: container antigo) ou fora do ar: explica em vez de mostrar uma tela vazia.
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-amber-700/40 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400"><AlertTriangle size={22} /></span>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Não foi possível carregar o conteúdo do site</h2>
            <p className="max-w-2xl text-sm text-neutral-400">
              O backend respondeu: <span className="font-mono text-neutral-300">{erro}</span>. Isso acontece quando o servidor ainda está numa versão
              anterior ao módulo Site Institucional — atualize o backend (<span className="font-mono">docker compose up -d --build backend</span>) e tente de novo.
            </p>
          </div>
          <button type="button" className={btnPrimario} onClick={() => void recarregar()}>
            <RefreshCw size={15} /> Tentar novamente
          </button>
        </div>
      ) : loading && !schema ? (
        <div className="flex items-center gap-3 rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6 text-sm text-neutral-400">
          <Loader2 size={18} className="animate-spin text-[#3C82FF]" /> Carregando…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <nav aria-label="Seções" className="relative h-fit space-y-0.5 overflow-hidden rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-2">
            <CardGlow accent={ACCENT} />
            {secoes.map((s, i) => {
              const ativa = secao?.chave === s.chave;
              return (
                <button
                  key={s.chave}
                  type="button"
                  onClick={() => setChave(s.chave)}
                  aria-current={ativa ? "true" : undefined}
                  className={`group relative flex w-full items-center gap-2.5 rounded-xl border px-2 py-1.5 text-left text-[13px] transition-all duration-200 hover:-translate-y-px ${
                    ativa
                      ? "border-[#3C82FF]/60 bg-gradient-to-r from-[#0055FF]/25 to-[#0055FF]/5 font-bold text-white shadow-[0_8px_24px_-16px_#3C82FF]"
                      : "border-transparent font-medium text-neutral-300 hover:bg-white/[0.03] hover:text-white"
                  }`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                    ativa ? "bg-[#0055FF] text-white shadow-[0_0_10px_#3C82FF88]" : "bg-white/[0.04] text-neutral-500"
                  }`}>{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1 truncate">{rotuloDaSecao ? rotuloDaSecao(s, nomePagina(s)) : s.nome}</span>
                  {estados[s.chave]?.temRascunho && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" title="Rascunho não publicado" />}
                </button>
              );
            })}
          </nav>
          {secao && schema && (
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_380px]">
              <section className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-[0_18px_44px_-30px_#3C82FF88]">
                <CardGlow accent={ACCENT} />
                <div className="relative">
                <SecaoEditor
                  key={secao.chave}
                  secao={secao}
                  estado={estados[secao.chave]}
                  schema={schema}
                  siteUrl={SITE_URL}
                  onSalvo={(e) => { atualizarEstado(e); setAoVivo((a) => { const { [e.chave]: _, ...resto } = a; return resto; }); }}
                  onRascunhoLocal={(c, conteudo) => setAoVivo((a) => ({ ...a, [c]: conteudo }))}
                />
                </div>
              </section>
              {extra && <div>{extra(secao, aoVivo[secao.chave] ?? estados[secao.chave]?.conteudo ?? secao.padrao)}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
