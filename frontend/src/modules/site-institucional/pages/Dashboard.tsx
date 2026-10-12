import React, { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { companyService } from "../../../services/company.service";
import { SiteVersao, siteContentService } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SectionCard, SITE_ROLES, SITE_URL, urlDaPagina, btnPrimario, btnSecundario } from "../components/shared";
import { useSiteDados } from "../components/editor";

const Tile: React.FC<{ rotulo: string; valor: React.ReactNode; detalhe?: React.ReactNode; alerta?: boolean }> = ({ rotulo, valor, detalhe, alerta }) => (
  <div className={`rounded-xl border bg-neutral-900 p-4 ${alerta ? "border-amber-700/50" : "border-neutral-800"}`}>
    <p className="text-xs text-neutral-400">{rotulo}</p>
    <p className={`mt-1 text-2xl font-bold ${alerta ? "text-amber-300" : ""}`}>{valor}</p>
    {detalhe && <div className="mt-1 text-xs text-neutral-500">{detalhe}</div>}
  </div>
);

const SiteInstitucionalDashboard: React.FC = () => {
  const { user } = useAuth();
  const { schema, estados, pendentes, loading } = useSiteDados();
  const [redesAtivas, setRedesAtivas] = useState<number | null>(null);
  const [naoLidos, setNaoLidos] = useState<number | null>(null);
  const [ultima, setUltima] = useState<SiteVersao | null>(null);
  useCarregamento(async (ativo) => {
    const [redes, leads, versoes] = await Promise.all([
      companyService.listSocialLinks().catch(() => []),
      siteContentService.resumoLeads().catch(() => null),
      siteContentService.versoes().catch(() => []),
    ]);
    if (!ativo()) return;
    setRedesAtivas(redes.filter((r) => r.ativo).length);
    setNaoLidos(leads?.naoLidos ?? null);
    setUltima(versoes[0] ?? null);
  }, []);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const paginas = schema?.paginas.filter((p) => p.rota) ?? [];
  const secoesEditaveis = schema?.secoes.filter((s) => !s.chave.startsWith("seo.")).length ?? 0;

  // Pendências calculadas sobre o que está NO AR (publicado), não sobre rascunho.
  const noAr = (chave: string) => (estados[chave]?.publicado ?? {}) as Record<string, any>;
  const pendencias: { texto: string; para: string }[] = [];
  if (redesAtivas === 0) pendencias.push({ texto: "Nenhuma rede social configurada — o rodapé fica sem ícones de redes.", para: "/site-institucional/redes-sociais" });
  const lojas = noAr("global.lojas");
  const lojasVazias = [!lojas.googlePlay && "Google Play", !lojas.appStore && "App Store"].filter(Boolean);
  if (schema && lojasVazias.length) pendencias.push({ texto: `Link do app vazio (${lojasVazias.join(" e ")}) — o botão some da página Motorista.`, para: "/site-institucional/contato-menu-rodape" });
  const semLink = ((noAr("global.rodape").colunas ?? []) as { links: { rotulo: string; link: string }[] }[]).flatMap((c) => c.links).filter((l) => !l.link).map((l) => l.rotulo);
  if (semLink.length) pendencias.push({ texto: `${semLink.length} ${semLink.length === 1 ? "link" : "links"} do rodapé sem destino, fora do ar: ${semLink.join(", ")}.`, para: "/site-institucional/contato-menu-rodape" });

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader
        title="Site Institucional"
        subtitle="Conteúdo do site público — a porta de entrada do sistema. Edite sem mexer em código."
        actions={
          <>
            <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className={btnSecundario}><ExternalLink size={16} /> Ver site</a>
            <Link to="/site-institucional/publicacao" className={btnPrimario}>
              Publicar alterações
              {pendentes.length > 0 && <span className="rounded-full bg-white/20 px-2 text-xs">{pendentes.length}</span>}
            </Link>
          </>
        }
      />
      <SiteTopNav />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile rotulo="Páginas" valor={paginas.length || "—"} detalhe="+ menu e rodapé globais" />
        <Tile rotulo="Seções editáveis" valor={secoesEditaveis || "—"} detalhe="+ SEO de cada página" />
        <Tile
          rotulo="Rascunhos não publicados"
          valor={loading && !schema ? "—" : pendentes.length}
          alerta={pendentes.length > 0}
          detalhe={pendentes.length > 0 ? <Link to="/site-institucional/publicacao" className="text-amber-300 hover:underline">Revisar e publicar →</Link> : "Tudo publicado"}
        />
        <Tile
          rotulo="Redes sociais no site"
          valor={redesAtivas ?? "—"}
          alerta={redesAtivas === 0}
          detalhe={<Link to="/site-institucional/redes-sociais" className="hover:underline">Configurar →</Link>}
        />
        <Tile
          rotulo="Leads não lidos"
          valor={naoLidos ?? "—"}
          detalhe={<Link to="/site-institucional/leads" className="hover:underline">Abrir leads →</Link>}
        />
      </div>

      <SectionCard
        title={pendencias.length ? "Pendências no site publicado" : "Nenhuma pendência no site publicado"}
        className={pendencias.length ? "border-amber-700/40" : ""}
      >
        {pendencias.length ? (
          <ul className="space-y-2">
            {pendencias.map((p) => (
              <li key={p.texto} className="flex flex-wrap items-start gap-2 text-sm text-neutral-300">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                <span className="min-w-0 flex-1">{p.texto}</span>
                <Link to={p.para} className="text-xs font-semibold text-[#3C82FF] hover:underline">Corrigir</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} /> Redes, links do app e rodapé configurados.</p>
        )}
        {ultima && (
          <p className="mt-3 text-xs text-neutral-500">
            Última publicação: versão {ultima.numero}, em {new Date(ultima.createdAt).toLocaleString("pt-BR")}{ultima.autorNome ? ` por ${ultima.autorNome}` : ""}.
          </p>
        )}
      </SectionCard>

      <SectionCard title="Páginas do site">
        <div className="-mx-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500">
                <th className="px-4 py-2 font-medium">Página</th>
                <th className="px-3 py-2 font-medium">Endereço</th>
                <th className="px-3 py-2 font-medium">Seções</th>
                <th className="px-3 py-2 font-medium">Situação</th>
                <th className="px-4 py-2 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {paginas.map((p) => {
                const secoes = schema!.secoes.filter((s) => s.pagina === p.id && !s.chave.startsWith("seo."));
                const rascunhos = schema!.secoes.filter((s) => s.pagina === p.id && estados[s.chave]?.temRascunho).length;
                return (
                  <tr key={p.id} className="border-t border-neutral-800">
                    <td className="px-4 py-2.5 font-semibold">{p.nome}</td>
                    <td className="px-3 py-2.5">
                      <a href={urlDaPagina(p.rota!)} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-neutral-400 hover:text-[#3C82FF]">{p.rota}</a>
                    </td>
                    <td className="px-3 py-2.5 text-neutral-400">{secoes.map((s) => s.nome).join(", ")}</td>
                    <td className="px-3 py-2.5">
                      {rascunhos > 0
                        ? <span className="text-xs font-semibold text-amber-300">● {rascunhos} {rascunhos === 1 ? "rascunho" : "rascunhos"}</span>
                        : <span className="text-xs font-semibold text-emerald-400">● Publicada</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Link to="/site-institucional/paginas" className="text-sm font-semibold text-[#3C82FF] hover:underline">Editar</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default SiteInstitucionalDashboard;
