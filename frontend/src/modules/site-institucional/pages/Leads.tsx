import React, { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  Building2, CalendarClock, ChevronDown, Download, Inbox, Mail, MapPin, MessageCircle, Phone, Search, Store, Trash2, UserPlus,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { CardGlow } from "../../../components/ui/card-glow";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { exportarCsv } from "../../../utils/csv-export.util";
import {
  STATUS_LEAD, SiteLead, SiteLeadStatus, SiteLeadTipo, mensagemDeErro, siteContentService,
} from "../../../services/site-content.service";
import { ACCENT, SiteTopNav, SitePageHeader, SITE_ROLES, btnPrimario, btnSecundario } from "../components/shared";

// Origem do lead: cor e ícone próprios, para bater o olho e separar franquia de contato.
const TIPO: Record<SiteLeadTipo, { rotulo: string; curto: string; cor: string; icone: React.ReactNode }> = {
  FRANQUIA: { rotulo: "Quero ser franqueado", curto: "Franquia", cor: "#F59E0B", icone: <Store size={13} /> },
  CONTATO: { rotulo: "Contato comercial", curto: "Contato", cor: "#3C82FF", icone: <Building2 size={13} /> },
};
const ROTULO_DADOS: Record<string, string> = {
  cep: "CEP", endereco: "Endereço", numero: "Número", bairro: "Bairro", capital: "Capital disponível", experiencia: "Experiência com gestão",
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const haQuanto = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
};
const local = (cidade: string | null, uf: string | null) => (cidade ? `${cidade}${uf ? ` - ${uf}` : ""}` : null);
const whatsapp = (tel: string) => {
  const d = tel.replace(/\D/g, "");
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
};
const statusDe = (s: SiteLeadStatus) => STATUS_LEAD.find((x) => x.valor === s)!;

const pilula = (ativa: boolean, cor: string): React.CSSProperties =>
  ativa
    ? { borderColor: `${cor}99`, background: `${cor}26`, color: "#fff", boxShadow: `0 0 14px -4px ${cor}` }
    : { borderColor: "#262626", background: "rgba(23,23,23,0.6)", color: "#a3a3a3" };

const Leads: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<SiteLeadTipo | "TODOS">("TODOS");
  const [status, setStatus] = useState<SiteLeadStatus | "TODOS">("TODOS");
  const [busca, setBusca] = useState("");
  const [leads, setLeads] = useState<SiteLead[]>([]);
  const [aberto, setAberto] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<SiteLead | null>(null);

  // Situação e busca filtram no próprio painel, para as pílulas mostrarem a contagem de cada uma.
  const { loading, recarregar } = useCarregamento(async (ativo) => {
    const l = await siteContentService.listarLeads({ tipo: tipo === "TODOS" ? undefined : tipo }).catch(() => []);
    if (ativo()) setLeads(l);
  }, [tipo]);

  const contagem = useMemo(() => {
    const c: Record<string, number> = { TODOS: leads.length };
    for (const l of leads) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [leads]);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return leads.filter((l) =>
      (status === "TODOS" || l.status === status) &&
      (!q || [l.nome, l.email, l.telefone, l.cidade, l.cidadeInteresse].some((v) => v?.toLowerCase().includes(q))));
  }, [leads, status, busca]);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const trocar = (l: SiteLead) => setLeads((ls) => ls.map((x) => (x.id === l.id ? l : x)));

  const alternar = async (l: SiteLead) => {
    setAberto((a) => (a === l.id ? null : l.id));
    if (!l.lido) {
      const atualizado = await siteContentService.atualizarLead(l.id, { lido: true }).catch(() => null);
      if (atualizado) trocar(atualizado);
    }
  };

  const mudarStatus = async (l: SiteLead, s: SiteLeadStatus) => {
    try {
      trocar(await siteContentService.atualizarLead(l.id, { status: s }));
      toast({ variant: "success", title: `${l.nome}: ${statusDe(s).rotulo}` });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível atualizar", description: mensagemDeErro(e) });
    }
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    try {
      await siteContentService.removerLead(excluir.id);
      setExcluir(null);
      setAberto(null);
      await recarregar();
      toast({ variant: "success", title: "Lead excluído definitivamente" });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível excluir", description: mensagemDeErro(e) });
    }
  };

  const exportar = () => {
    exportarCsv(
      "leads-site",
      ["Recebido em", "Tipo", "Nome", "E-mail", "Telefone", "Cidade", "UF", "Interesse", "Cidade de interesse", "UF de interesse", "Situação", "Mensagem"],
      visiveis.map((l) => [
        dataHora(l.createdAt), TIPO[l.tipo].curto, l.nome, l.email ?? "", l.telefone ?? "", l.cidade ?? "", l.estado ?? "",
        l.interesse ?? "", l.cidadeInteresse ?? "", l.estadoInteresse ?? "", statusDe(l.status).rotulo, l.mensagem ?? "",
      ]),
    );
  };

  return (
    <div className="space-y-8 p-6 text-white">
      <SitePageHeader
        title="Leads"
        subtitle="Contatos recebidos pelos formulários do site (Contato comercial e Quero ser franqueado)."
        actions={
          <button type="button" className={btnSecundario} disabled={!visiveis.length} onClick={exportar}>
            <Download size={16} /> Exportar CSV
          </button>
        }
      />
      <SiteTopNav />

      {/* Filtros */}
      <section className="relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3">
        <CardGlow accent={ACCENT} />
        <div className="relative flex flex-wrap items-center gap-2">
          {(["TODOS", "FRANQUIA", "CONTATO"] as const).map((t) => {
            const cor = t === "TODOS" ? ACCENT : TIPO[t].cor;
            return (
              <button key={t} type="button" onClick={() => setTipo(t)} aria-pressed={tipo === t}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-200 hover:text-white"
                style={pilula(tipo === t, cor)}>
                {t !== "TODOS" && <span style={{ color: tipo === t ? "#fff" : cor }}>{TIPO[t].icone}</span>}
                {t === "TODOS" ? "Todas as origens" : TIPO[t].rotulo}
              </button>
            );
          })}
          <label className="relative ml-auto min-w-[220px] flex-1 sm:max-w-xs">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar nome, e-mail, telefone ou cidade"
              aria-label="Buscar leads"
              className="h-9 w-full rounded-lg border border-neutral-700 bg-neutral-900 pl-9 pr-3 text-sm text-white placeholder:text-neutral-500 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>
        <div className="relative mt-2.5 flex flex-wrap gap-2 border-t border-neutral-800/80 pt-2.5">
          {[{ valor: "TODOS" as const, rotulo: "Todas as situações", cor: ACCENT }, ...STATUS_LEAD].map((s) => (
            <button key={s.valor} type="button" onClick={() => setStatus(s.valor)} aria-pressed={status === s.valor}
              className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 hover:text-white"
              style={pilula(status === s.valor, s.cor)}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.cor }} />
              {s.rotulo}
              <span className="rounded-full bg-white/10 px-1.5 text-[10px] tabular-nums">{contagem[s.valor] ?? 0}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Lista: um card por linha */}
      <section className="space-y-3" aria-label="Leads recebidos">
        <p className="text-xs text-neutral-500">{visiveis.length} {visiveis.length === 1 ? "lead" : "leads"} · clique para ver detalhes e agir</p>

        {loading && leads.length === 0 ? (
          <p className="text-sm text-neutral-500">Carregando…</p>
        ) : visiveis.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-neutral-800 py-12 text-center">
            <Inbox size={28} className="text-neutral-600" />
            <p className="text-sm text-neutral-400">{leads.length ? "Nenhum lead com esses filtros." : "Nenhum lead recebido ainda."}</p>
            <p className="text-xs text-neutral-600">Os formulários do site chegam aqui automaticamente.</p>
          </div>
        ) : (
          visiveis.map((l) => {
            const t = TIPO[l.tipo];
            const s = statusDe(l.status);
            const expandido = aberto === l.id;
            const extras = [
              ["Cidade", local(l.cidade, l.estado)],
              ["Interesse", l.interesse],
              ["Cidade de interesse", local(l.cidadeInteresse, l.estadoInteresse)],
              ["Página de origem", l.pagina],
              ...Object.entries(l.dados ?? {}).map(([k, v]) => [ROTULO_DADOS[k] ?? k, v]),
            ].filter(([, v]) => v) as [string, string][];
            return (
              <article
                key={l.id}
                className="group relative overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 transition-all duration-200 hover:-translate-y-px"
                style={{ borderColor: expandido ? `${t.cor}80` : !l.lido ? `${t.cor}4d` : "#262626", boxShadow: `0 14px 32px -26px ${t.cor}` }}
              >
                {/* barra lateral e brilho na cor da origem */}
                <span className="pointer-events-none absolute inset-y-0 left-0 w-[3px]" style={{ background: t.cor, boxShadow: `0 0 12px ${t.cor}` }} />
                <span className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-35" style={{ background: t.cor }} />

                <button type="button" onClick={() => void alternar(l)} aria-expanded={expandido}
                  className="relative flex w-full flex-wrap items-center gap-x-4 gap-y-2 py-3 pl-5 pr-4 text-left">
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold" style={{ background: `${t.cor}1f`, color: t.cor }}>
                    {l.nome.trim().charAt(0).toUpperCase()}
                    {!l.lido && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-neutral-900 bg-[#3C82FF]" aria-label="Não lido" />}
                  </span>

                  <span className="min-w-[180px] flex-1">
                    <span className="flex items-center gap-2">
                      <span className={`truncate text-sm ${l.lido ? "font-semibold text-neutral-200" : "font-bold text-white"}`}>{l.nome}</span>
                      <span className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: `${t.cor}1a`, color: t.cor }}>
                        {t.icone}{t.curto}
                      </span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-neutral-500">
                      {l.email && <span className="flex items-center gap-1"><Mail size={12} />{l.email}</span>}
                      {l.telefone && <span className="flex items-center gap-1"><Phone size={12} />{l.telefone}</span>}
                      {local(l.cidadeInteresse ?? l.cidade, l.cidadeInteresse ? l.estadoInteresse : l.estado) && (
                        <span className="flex items-center gap-1"><MapPin size={12} />{local(l.cidadeInteresse ?? l.cidade, l.cidadeInteresse ? l.estadoInteresse : l.estado)}</span>
                      )}
                    </span>
                  </span>

                  <span className="flex items-center gap-1 text-xs text-neutral-500" title={dataHora(l.createdAt)}>
                    <CalendarClock size={13} />{haQuanto(l.createdAt)}
                  </span>
                  <span className="flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: `${s.cor}55`, background: `${s.cor}1a`, color: s.cor }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.cor }} />{s.rotulo}
                  </span>
                  <ChevronDown size={16} className={`text-neutral-500 transition-transform duration-200 ${expandido ? "rotate-180" : ""}`} />
                </button>

                {expandido && (
                  <div className="relative space-y-4 border-t border-neutral-800/80 py-4 pl-5 pr-4">
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      <div className="space-y-3">
                        {extras.length > 0 && (
                          <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-1.5 text-sm">
                            {extras.map(([k, v]) => (
                              <React.Fragment key={k}>
                                <dt className="text-neutral-500">{k}</dt>
                                <dd className="break-words text-neutral-200">{v}</dd>
                              </React.Fragment>
                            ))}
                          </dl>
                        )}
                        <p className="text-xs text-neutral-500">Recebido em {dataHora(l.createdAt)} · {t.rotulo}</p>
                      </div>
                      {l.mensagem ? (
                        <blockquote className="whitespace-pre-line rounded-lg border-l-2 bg-white/[0.03] p-3 text-sm text-neutral-300" style={{ borderColor: t.cor }}>{l.mensagem}</blockquote>
                      ) : (
                        <p className="text-sm italic text-neutral-600">Sem mensagem.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-xs text-neutral-500">Situação:</span>
                      {STATUS_LEAD.map((st) => (
                        <button key={st.valor} type="button" onClick={() => st.valor !== l.status && void mudarStatus(l, st.valor)} aria-pressed={l.status === st.valor}
                          className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 hover:text-white"
                          style={pilula(l.status === st.valor, st.cor)}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.cor }} />{st.rotulo}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800/80 pt-3">
                      {l.telefone && (
                        <a href={whatsapp(l.telefone)} target="_blank" rel="noopener noreferrer" className={btnPrimario}><MessageCircle size={15} /> WhatsApp</a>
                      )}
                      {l.telefone && <a href={`tel:${l.telefone.replace(/\D/g, "")}`} className={btnSecundario}><Phone size={15} /> Ligar</a>}
                      {l.email && <a href={`mailto:${l.email}`} className={btnSecundario}><Mail size={15} /> E-mail</a>}
                      {l.tipo === "FRANQUIA" && (
                        <button type="button" className={btnSecundario} onClick={() => navigate("/franquias/novo")}><UserPlus size={15} /> Cadastrar franquia</button>
                      )}
                      <button type="button" onClick={() => setExcluir(l)} className="ml-auto flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-red-300">
                        <Trash2 size={13} /> Excluir definitivamente (LGPD)
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <Dialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <DialogContent className="border-neutral-800 bg-neutral-950 text-white">
          <DialogHeader>
            <DialogTitle>Excluir lead definitivamente?</DialogTitle>
            <DialogDescription>
              Os dados de {excluir?.nome} serão apagados e não poderão ser recuperados. Use quando o titular pedir a exclusão (LGPD).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className={btnSecundario} onClick={() => setExcluir(null)}>Cancelar</button>
            <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500" onClick={() => void confirmarExclusao()}>
              <Trash2 size={15} /> Excluir
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Leads;
