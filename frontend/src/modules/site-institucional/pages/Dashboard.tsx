import React, { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ExternalLink, FileText, Inbox, LayoutTemplate, Pencil, Share2, Upload, History } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { companyService } from "../../../services/company.service";
import { SiteVersao, siteContentService } from "../../../services/site-content.service";
import { CardGlow } from "../../../components/ui/card-glow";
import { COR_DA_PAGINA, SiteTopNav, SitePageHeader, SITE_ROLES, SITE_URL, urlDaPagina, btnPrimario, btnSecundario } from "../components/shared";
import { useSiteDados } from "../components/editor";

// Tile compacto de indicador — mesmo vocabulário do StatTile da Central de Atendimento:
// brilho difuso no canto, fio luminoso no topo, ícone com drop-shadow, clicável.
const Tile: React.FC<{ icone: React.ReactNode; rotulo: string; valor: React.ReactNode; detalhe: React.ReactNode; cor: string; para?: string }> = ({ icone, rotulo, valor, detalhe, cor, para }) => {
  const corpo = (
    <>
      <span className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-60" style={{ background: cor }} />
      <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
      <div className="relative flex items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110"
          style={{ background: `${cor}1f`, color: cor, boxShadow: `0 0 14px ${cor}33` }}
        >
          {icone}
        </span>
        <div className="min-w-0 flex-1 pr-3">
          <p className="text-xs font-medium leading-tight text-neutral-400">{rotulo}</p>
          <p className="text-xl font-bold leading-tight text-white">{valor}</p>
        </div>
        {para && <ArrowRight size={14} className="absolute right-0 top-0 text-neutral-600 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-white" />}
      </div>
      <p className="relative mt-1.5 truncate text-[11px]" style={{ color: `${cor}` }}>{detalhe}</p>
    </>
  );
  const classe = "group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5";
  return para ? (
    <Link to={para} className={classe} style={{ boxShadow: `0 14px 32px -26px ${cor}` }} onMouseEnter={(e) => (e.currentTarget.style.borderColor = `${cor}66`)} onMouseLeave={(e) => (e.currentTarget.style.borderColor = "")}>
      {corpo}
    </Link>
  ) : (
    <div className={classe} style={{ boxShadow: `0 14px 32px -26px ${cor}` }}>{corpo}</div>
  );
};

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

  const temPendencia = pendencias.length > 0;
  const corStatus = temPendencia ? "#F59E0B" : "#00C896";

  return (
    <div className="space-y-8 p-6 text-white">
      <SitePageHeader
        title="Site Institucional"
        subtitle="Conteúdo do site público — a porta de entrada do sistema. Edite sem mexer em código."
        actions={
          <>
            <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className={btnSecundario}><ExternalLink size={16} /> Ver site</a>
            <Link to="/site-institucional/publicacao" className={btnPrimario}>
              <Upload size={16} /> Publicar alterações
              {pendentes.length > 0 && <span className="rounded-full bg-white/20 px-2 text-xs">{pendentes.length}</span>}
            </Link>
          </>
        }
      />
      <SiteTopNav />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Tile icone={<LayoutTemplate size={18} />} cor="#3C82FF" rotulo="Páginas" valor={paginas.length || "—"} detalhe="+ menu e rodapé globais" para="/site-institucional/paginas" />
        <Tile icone={<FileText size={18} />} cor="#A855F7" rotulo="Seções" valor={secoesEditaveis || "—"} detalhe="editáveis + SEO" para="/site-institucional/seo" />
        <Tile
          icone={<Pencil size={18} />}
          cor={pendentes.length > 0 ? "#F59E0B" : "#00C896"}
          rotulo="Rascunhos"
          valor={loading && !schema ? "—" : pendentes.length}
          detalhe={pendentes.length > 0 ? "Revisar e publicar" : "Tudo publicado"}
          para="/site-institucional/publicacao"
        />
        <Tile
          icone={<Share2 size={18} />}
          cor={redesAtivas === 0 ? "#F59E0B" : "#EC4899"}
          rotulo="Redes"
          valor={redesAtivas ?? "—"}
          detalhe={redesAtivas === 0 ? "Nenhuma rede social" : "sociais no site e app"}
          para="/site-institucional/redes-sociais"
        />
        <Tile
          icone={<Inbox size={18} />}
          cor="#38BDF8"
          rotulo="Leads novos"
          valor={naoLidos ?? "—"}
          detalhe={naoLidos ? "aguardando contato" : "Caixa em dia"}
          para="/site-institucional/leads"
        />
      </div>

      {/* Saúde do site publicado + última publicação, numa faixa só */}
      <section className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 px-4 py-3" style={{ borderColor: `${corStatus}55` }}>
        <CardGlow accent={corStatus} />
        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: corStatus }}>
            {temPendencia ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {temPendencia ? `${pendencias.length} ${pendencias.length === 1 ? "pendência" : "pendências"} no site publicado` : "Site publicado sem pendências"}
          </span>
          {!temPendencia && <span className="text-xs text-neutral-400">Redes, links do app e rodapé configurados.</span>}
          {ultima && (
            <span className="ml-auto flex items-center gap-1.5 text-xs text-neutral-500">
              <History size={13} /> Versão {ultima.numero} · {new Date(ultima.createdAt).toLocaleString("pt-BR")}{ultima.autorNome ? ` · ${ultima.autorNome}` : ""}
            </span>
          )}
        </div>
        {temPendencia && (
          <ul className="relative mt-2 space-y-1">
            {pendencias.map((p) => (
              <li key={p.texto} className="flex items-center gap-2 rounded-lg bg-white/[0.02] px-2.5 py-1.5 text-[13px] text-neutral-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="min-w-0 flex-1">{p.texto}</span>
                <Link to={p.para} className="shrink-0 text-xs font-semibold text-amber-300 hover:underline">Corrigir →</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Páginas: um card compacto por página, na cor da página (mesma da aba Páginas) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold">Páginas do site</h2>
          <span className="text-xs text-neutral-500">clique para editar</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {paginas.map((p) => {
            const cor = COR_DA_PAGINA[p.id] ?? "#3C82FF";
            const secoes = schema!.secoes.filter((s) => s.pagina === p.id && !s.chave.startsWith("seo."));
            const rascunhos = schema!.secoes.filter((s) => s.pagina === p.id && estados[s.chave]?.temRascunho).length;
            return (
              <div
                key={p.id}
                className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 transition-all duration-200 hover:-translate-y-0.5"
                style={{ boxShadow: `0 14px 32px -26px ${cor}` }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = `${cor}66`)}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = "")}
              >
                <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
                <span className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-50" style={{ background: cor }} />
                <Link to={`/site-institucional/paginas?pagina=${p.id}`} className="relative flex items-center gap-3 px-3.5 py-2.5" title={secoes.map((s) => s.nome).join(" · ")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold transition-transform duration-200 group-hover:scale-110" style={{ background: `${cor}1f`, color: cor }}>
                    {p.nome.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.nome}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-neutral-500">
                      {secoes.length} {secoes.length === 1 ? "seção" : "seções"}
                      <span className="text-neutral-700">·</span>
                      {rascunhos > 0
                        ? <span className="flex items-center gap-1 font-semibold text-amber-300"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" />{rascunhos} {rascunhos === 1 ? "rascunho" : "rascunhos"}</span>
                        : <span className="flex items-center gap-1 font-semibold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Publicada</span>}
                    </span>
                  </span>
                </Link>
                <div className="relative flex items-center justify-between border-t border-neutral-800/80 px-3.5 py-1.5">
                  <a href={urlDaPagina(p.rota!)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-mono text-[11px] text-neutral-500 hover:text-white">
                    {p.rota} <ExternalLink size={11} />
                  </a>
                  <Link to={`/site-institucional/paginas?pagina=${p.id}`} className="flex items-center gap-1 text-xs font-semibold" style={{ color: cor }}>
                    Editar <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default SiteInstitucionalDashboard;
