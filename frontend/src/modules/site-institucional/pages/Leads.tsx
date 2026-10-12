import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Download, Mail, MessageCircle, Phone, Trash2 } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { exportarCsv } from "../../../utils/csv-export.util";
import {
  STATUS_LEAD, SiteLead, SiteLeadStatus, SiteLeadTipo, mensagemDeErro, siteContentService,
} from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SectionCard, SITE_ROLES, btnPrimario, btnSecundario } from "../components/shared";

const TIPOS: { valor: SiteLeadTipo | "TODOS"; rotulo: string }[] = [
  { valor: "TODOS", rotulo: "Todos" },
  { valor: "FRANQUIA", rotulo: "Quero ser franqueado" },
  { valor: "CONTATO", rotulo: "Contato comercial" },
];
const ROTULO_DADOS: Record<string, string> = {
  cep: "CEP", endereco: "Endereço", numero: "Número", bairro: "Bairro", capital: "Capital disponível", experiencia: "Experiência com gestão",
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const whatsapp = (tel: string) => {
  const d = tel.replace(/\D/g, "");
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
};

const Leads: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<SiteLeadTipo | "TODOS">("TODOS");
  const [status, setStatus] = useState<SiteLeadStatus | "TODOS">("TODOS");
  const [leads, setLeads] = useState<SiteLead[]>([]);
  const [selecionado, setSelecionado] = useState<SiteLead | null>(null);
  const [excluir, setExcluir] = useState<SiteLead | null>(null);

  const { loading, recarregar } = useCarregamento(async (ativo) => {
    const l = await siteContentService.listarLeads({
      tipo: tipo === "TODOS" ? undefined : tipo,
      status: status === "TODOS" ? undefined : status,
    }).catch(() => []);
    if (ativo()) setLeads(l);
  }, [tipo, status]);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const abrir = async (l: SiteLead) => {
    setSelecionado(l);
    if (!l.lido) {
      const atualizado = await siteContentService.atualizarLead(l.id, { lido: true }).catch(() => null);
      if (atualizado) {
        setLeads((ls) => ls.map((x) => (x.id === l.id ? atualizado : x)));
        setSelecionado(atualizado);
      }
    }
  };

  const mudarStatus = async (l: SiteLead, s: SiteLeadStatus) => {
    try {
      const atualizado = await siteContentService.atualizarLead(l.id, { status: s });
      setLeads((ls) => ls.map((x) => (x.id === l.id ? atualizado : x)));
      setSelecionado(atualizado);
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível atualizar", description: mensagemDeErro(e) });
    }
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    try {
      await siteContentService.removerLead(excluir.id);
      setExcluir(null);
      setSelecionado(null);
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
      leads.map((l) => [
        dataHora(l.createdAt), l.tipo === "FRANQUIA" ? "Franquia" : "Contato", l.nome, l.email ?? "", l.telefone ?? "", l.cidade ?? "", l.estado ?? "",
        l.interesse ?? "", l.cidadeInteresse ?? "", l.estadoInteresse ?? "", STATUS_LEAD.find((s) => s.valor === l.status)?.rotulo ?? l.status, l.mensagem ?? "",
      ]),
    );
  };

  const statusDe = (s: SiteLeadStatus) => STATUS_LEAD.find((x) => x.valor === s)!;

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader
        title="Leads"
        subtitle="Contatos recebidos pelos formulários do site (Contato comercial e Quero ser franqueado)."
        actions={
          <button type="button" className={btnSecundario} disabled={!leads.length} onClick={exportar}>
            <Download size={16} /> Exportar CSV
          </button>
        }
      />
      <SiteTopNav />

      <div className="flex flex-wrap items-center gap-2">
        {TIPOS.map((t) => (
          <button
            key={t.valor}
            type="button"
            onClick={() => setTipo(t.valor)}
            className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${tipo === t.valor ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#0055FF]"}`}
          >
            {t.rotulo}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-xs text-neutral-400">
          Situação
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SiteLeadStatus | "TODOS")}
            className="h-9 rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
          >
            <option value="TODOS">Todas</option>
            {STATUS_LEAD.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <SectionCard title={`Recebidos (${leads.length})`}>
          {loading && leads.length === 0 ? (
            <p className="text-sm text-neutral-500">Carregando…</p>
          ) : leads.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">Nenhum lead com esses filtros.</p>
          ) : (
            <div className="-mx-4 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-neutral-500">
                    <th className="px-4 py-2 font-medium">Nome</th>
                    <th className="px-3 py-2 font-medium">Origem</th>
                    <th className="px-3 py-2 font-medium">Cidade de interesse</th>
                    <th className="px-3 py-2 font-medium">Recebido</th>
                    <th className="px-4 py-2 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((l) => {
                    const s = statusDe(l.status);
                    return (
                      <tr
                        key={l.id}
                        onClick={() => void abrir(l)}
                        className={`cursor-pointer border-t border-neutral-800 transition hover:bg-neutral-800/50 ${selecionado?.id === l.id ? "bg-[#0055FF]/10" : ""}`}
                      >
                        <td className={`px-4 py-2.5 ${l.lido ? "text-neutral-300" : "font-bold text-white"}`}>
                          {!l.lido && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#3C82FF]" aria-label="Não lido" />}
                          {l.nome}
                        </td>
                        <td className="px-3 py-2.5 text-neutral-400">{l.tipo === "FRANQUIA" ? "Franquia" : "Contato"}</td>
                        <td className="px-3 py-2.5 text-neutral-400">{l.cidadeInteresse ? `${l.cidadeInteresse}${l.estadoInteresse ? ` - ${l.estadoInteresse}` : ""}` : "—"}</td>
                        <td className="px-3 py-2.5 text-neutral-400">{dataHora(l.createdAt)}</td>
                        <td className="px-4 py-2.5"><span className="text-xs font-semibold" style={{ color: s.cor }}>{s.rotulo}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title={selecionado ? selecionado.nome : "Detalhes"} description={selecionado ? `${selecionado.tipo === "FRANQUIA" ? "Quero ser franqueado" : "Contato comercial"} · ${dataHora(selecionado.createdAt)}${selecionado.pagina ? ` · página ${selecionado.pagina}` : ""}` : "Clique num lead para ver os dados."}>
          {selecionado && (
            <div className="space-y-4">
              <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-sm">
                {[
                  ["E-mail", selecionado.email], ["Telefone", selecionado.telefone],
                  ["Cidade", selecionado.cidade ? `${selecionado.cidade}${selecionado.estado ? ` - ${selecionado.estado}` : ""}` : null],
                  ["Interesse", selecionado.interesse],
                  ["Cidade de interesse", selecionado.cidadeInteresse ? `${selecionado.cidadeInteresse}${selecionado.estadoInteresse ? ` - ${selecionado.estadoInteresse}` : ""}` : null],
                  ...Object.entries(selecionado.dados ?? {}).map(([k, v]) => [ROTULO_DADOS[k] ?? k, v]),
                ].filter(([, v]) => v).map(([k, v]) => (
                  <React.Fragment key={String(k)}>
                    <dt className="text-neutral-500">{k}</dt>
                    <dd className="break-words text-neutral-200">{v}</dd>
                  </React.Fragment>
                ))}
              </dl>
              {selecionado.mensagem && <p className="whitespace-pre-line rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-300">{selecionado.mensagem}</p>}

              <label className="block text-xs text-neutral-400">
                Situação
                <select
                  value={selecionado.status}
                  onChange={(e) => void mudarStatus(selecionado, e.target.value as SiteLeadStatus)}
                  className="mt-1 h-9 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                >
                  {STATUS_LEAD.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
                </select>
              </label>

              <div className="flex flex-wrap gap-2">
                {selecionado.telefone && (
                  <a href={whatsapp(selecionado.telefone)} target="_blank" rel="noopener noreferrer" className={btnPrimario}>
                    <MessageCircle size={15} /> WhatsApp
                  </a>
                )}
                {selecionado.telefone && <a href={`tel:${selecionado.telefone.replace(/\D/g, "")}`} className={btnSecundario}><Phone size={15} /> Ligar</a>}
                {selecionado.email && <a href={`mailto:${selecionado.email}`} className={btnSecundario}><Mail size={15} /> E-mail</a>}
                {selecionado.tipo === "FRANQUIA" && (
                  <button type="button" className={btnSecundario} onClick={() => navigate("/franquias/novo")}>
                    Cadastrar franquia
                  </button>
                )}
              </div>

              <button type="button" onClick={() => setExcluir(selecionado)} className="flex items-center gap-2 text-xs text-neutral-500 transition hover:text-red-300">
                <Trash2 size={13} /> Excluir definitivamente (pedido do titular — LGPD)
              </button>
            </div>
          )}
        </SectionCard>
      </div>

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
