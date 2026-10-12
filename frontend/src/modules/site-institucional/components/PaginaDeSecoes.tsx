import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../../contexts/AuthContext";
import { SecaoSchema } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SITE_ROLES, SITE_URL } from "./shared";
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
  const { schema, estados, erro, loading, atualizarEstado } = useSiteDados();
  const [chave, setChave] = useState<string | null>(null);
  const [aoVivo, setAoVivo] = useState<Record<string, Record<string, unknown>>>({});

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const secoes = schema?.secoes.filter(filtro) ?? [];
  const secao = secoes.find((s) => s.chave === chave) ?? secoes[0];
  const nomePagina = (s: SecaoSchema) => schema?.paginas.find((p) => p.id === s.pagina)?.nome ?? s.pagina;

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader title={titulo} subtitle={subtitulo} />
      <SiteTopNav />
      {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{erro}</p>}

      {loading && !schema ? (
        <p className="text-sm text-neutral-500">Carregando…</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
          <nav aria-label="Seções" className="space-y-1.5">
            {secoes.map((s) => (
              <button
                key={s.chave}
                type="button"
                onClick={() => setChave(s.chave)}
                className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${
                  secao?.chave === s.chave ? "border-[#0055FF]/70 bg-[#0055FF]/10 text-white" : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-700"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{rotuloDaSecao ? rotuloDaSecao(s, nomePagina(s)) : s.nome}</span>
                {estados[s.chave]?.temRascunho && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" title="Rascunho não publicado" />}
              </button>
            ))}
          </nav>
          {secao && schema && (
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_380px]">
              <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                <SecaoEditor
                  key={secao.chave}
                  secao={secao}
                  estado={estados[secao.chave]}
                  schema={schema}
                  siteUrl={SITE_URL}
                  onSalvo={(e) => { atualizarEstado(e); setAoVivo((a) => { const { [e.chave]: _, ...resto } = a; return resto; }); }}
                  onRascunhoLocal={(c, conteudo) => setAoVivo((a) => ({ ...a, [c]: conteudo }))}
                />
              </section>
              {extra && <div>{extra(secao, aoVivo[secao.chave] ?? estados[secao.chave]?.conteudo ?? secao.padrao)}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
