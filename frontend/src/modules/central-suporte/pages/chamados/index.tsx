import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Send, UserCheck, UserPlus2, RotateCcw, CheckCircle2, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  supportService, SupportTicket, TicketMessage, TicketCategory, TicketPriority, RelacionadoTipo,
} from "../../../../services/support.service";
import { CATEGORIAS_TICKET, registrarAuditoriaSuporte } from "../../../../services/central-suporte-mock.service";
import { sugerirClassificacao } from "../../engine/rules";
import {
  exportarCsv, PrioridadeBadge, PRIORIDADE_LABEL, RatingStars, SectionCard, StatusChamadoBadge, STATUS_LABEL,
  SuportePageHeader, SuporteTopNav, TenantSelectField,
} from "../../components/shared";

const PRIORIDADES: TicketPriority[] = ["BAIXA", "MEDIA", "ALTA", "URGENTE", "CRITICA"];
const STATUS_OPCOES: SupportTicket["status"][] = ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE", "RESOLVIDO", "FECHADO"];
const RELACIONADOS: { value: RelacionadoTipo; label: string }[] = [
  { value: "MOTORISTA", label: "Motorista" }, { value: "PASSAGEIRO", label: "Passageiro" }, { value: "CORRIDA", label: "Corrida" },
  { value: "FRANQUIA", label: "Franquia" }, { value: "FUNCIONARIO", label: "Funcionário" }, { value: "MODULO", label: "Módulo" },
];

const FORM_VAZIO = {
  tenantId: "", subject: "", category: "OUTRO" as TicketCategory, subcategoria: "", description: "",
  priority: "MEDIA" as TicketPriority, relacionadoTipo: "" as RelacionadoTipo | "", relacionadoId: "", anexos: "",
};

const ChamadosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecionado, setSelecionado] = useState<SupportTicket | null>(null);
  const [mensagens, setMensagens] = useState<TicketMessage[]>([]);
  const [carregandoMsgs, setCarregandoMsgs] = useState(false);
  const [novaMsg, setNovaMsg] = useState("");
  const msgsFimRef = useRef<HTMLDivElement>(null);

  const [filtroCategoria, setFiltroCategoria] = useState<TicketCategory | "">("");
  const [filtroStatus, setFiltroStatus] = useState<SupportTicket["status"] | "">("");
  const [filtroPrioridade, setFiltroPrioridade] = useState<TicketPriority | "">("");
  const [busca, setBusca] = useState("");

  const [modalNovo, setModalNovo] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [modalTransferir, setModalTransferir] = useState(false);
  const [novoResponsavel, setNovoResponsavel] = useState("");
  const [comentarioAvaliacao, setComentarioAvaliacao] = useState("");
  const [notaAvaliacao, setNotaAvaliacao] = useState(0);

  const carregar = () => {
    setLoading(true);
    supportService.list({ tenantId: rede.tenantId, tipo: "CHAMADO" }).then(setTickets).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => tickets.filter((t) => {
    if (filtroCategoria && t.category !== filtroCategoria) return false;
    if (filtroStatus && t.status !== filtroStatus) return false;
    if (filtroPrioridade && t.priority !== filtroPrioridade) return false;
    if (busca && !t.subject.toLowerCase().includes(busca.toLowerCase()) && !t.protocolo?.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  }), [tickets, filtroCategoria, filtroStatus, filtroPrioridade, busca]);

  const abrirDetalhe = async (t: SupportTicket) => {
    setSelecionado(t);
    setNotaAvaliacao(t.satisfactionRating ?? 0);
    setComentarioAvaliacao(t.satisfactionComment ?? "");
    setCarregandoMsgs(true);
    const msgs = await supportService.getMessages(t.id).catch(() => []);
    setMensagens(msgs);
    setCarregandoMsgs(false);
    setTimeout(() => msgsFimRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const abrirNovo = () => {
    setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" });
    setModalNovo(true);
  };

  const aoMudarTexto = (subject: string, description: string) => {
    if (!subject && !description) return;
    const sugestao = sugerirClassificacao(subject, description);
    setForm((f) => ({ ...f, subject, description, category: sugestao.categoria, priority: sugestao.prioridade }));
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.subject.trim() || !form.description.trim()) return;
    setSalvando(true);
    const criado = await supportService.create({
      tenantId, subject: form.subject, description: form.description, category: form.category, priority: form.priority,
      tipo: "CHAMADO", subcategoria: form.subcategoria || undefined,
      relacionadoTipo: form.relacionadoTipo || undefined, relacionadoId: form.relacionadoId || undefined,
    });
    const anexos = form.anexos.split("\n").map((s) => s.trim()).filter(Boolean);
    for (const url of anexos) {
      await supportService.addMessage(criado.id, "Anexo enviado na abertura do chamado", false, url).catch(() => null);
    }
    registrarAuditoriaSuporte({ tenantId, autor: user?.name ?? "Sistema", acao: "Abertura de Chamado", modulo: "Chamados", registroAfetado: criado.protocolo ?? criado.subject });
    setSalvando(false);
    setModalNovo(false);
    carregar();
  };

  const enviarMsg = async () => {
    if (!selecionado || !novaMsg.trim()) return;
    const msg = await supportService.addMessage(selecionado.id, novaMsg.trim()).catch(() => null);
    if (msg) {
      setMensagens((prev) => [...prev, msg]);
      setNovaMsg("");
      setTimeout(() => msgsFimRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      carregar();
    }
  };

  const assumir = async (t: SupportTicket) => {
    const atualizado = await supportService.assign(t.id, user?.name ?? "Sistema").catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
      if (selecionado?.id === t.id) setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Chamado assumido", modulo: "Chamados", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const transferir = async () => {
    if (!selecionado || !novoResponsavel.trim()) return;
    const atualizado = await supportService.assign(selecionado.id, novoResponsavel.trim()).catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === selecionado.id ? atualizado : x));
      setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: selecionado.tenantId ?? "", autor: user?.name ?? "Sistema", acao: `Transferência para ${novoResponsavel.trim()}`, modulo: "Chamados", registroAfetado: selecionado.protocolo ?? selecionado.subject });
    }
    setModalTransferir(false);
    setNovoResponsavel("");
  };

  const encerrar = async (t: SupportTicket) => {
    let atualizado = t;
    if (t.status !== "RESOLVIDO") {
      const notas = window.prompt("Notas de resolução:");
      if (notas === null) return;
      atualizado = await supportService.resolve(t.id, notas || "Resolvido").catch(() => t);
    }
    atualizado = await supportService.close(atualizado.id).catch(() => atualizado);
    setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
    if (selecionado?.id === t.id) setSelecionado(atualizado);
    registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Encerramento de Chamado", modulo: "Chamados", registroAfetado: t.protocolo ?? t.subject });
  };

  const resolver = async (t: SupportTicket) => {
    const notas = window.prompt("Notas de resolução:");
    if (notas === null) return;
    const atualizado = await supportService.resolve(t.id, notas || "Resolvido").catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
      if (selecionado?.id === t.id) setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Alteração — Chamado resolvido", modulo: "Chamados", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const reabrir = async (t: SupportTicket) => {
    const atualizado = await supportService.reopen(t.id).catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
      if (selecionado?.id === t.id) setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Reabertura de Chamado", modulo: "Chamados", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const avaliar = async () => {
    if (!selecionado || notaAvaliacao === 0) return;
    const atualizado = await supportService.rate(selecionado.id, notaAvaliacao, comentarioAvaliacao || undefined).catch(() => null);
    if (atualizado) { setTickets((prev) => prev.map((x) => x.id === selecionado.id ? atualizado : x)); setSelecionado(atualizado); }
  };

  const exportar = () => {
    const header = ["Protocolo", "Assunto", "Categoria", "Prioridade", "Status", "Responsável", "Aberto em"];
    const rows = filtrados.map((t) => [t.protocolo ?? "—", t.subject, t.category, t.priority, t.status, t.assignedTo ?? "—", fmtDateTime(t.createdAt)]);
    exportarCsv("chamados-suporte", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Chamados"
        subtitle="Sistema principal de chamados do Service Desk."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Abrir Chamado</button>
          </>
        }
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Protocolo ou assunto..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value as TicketCategory | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS_TICKET.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as SupportTicket["status"] | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_OPCOES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Prioridade</label>
          <select value={filtroPrioridade} onChange={(e) => setFiltroPrioridade(e.target.value as TicketPriority | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {PRIORIDADES.map((p) => <option key={p} value={p}>{PRIORIDADE_LABEL[p]}</option>)}
          </select>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <SectionCard title="Chamados" description={`${filtrados.length} chamado(s) encontrado(s).`} className="max-h-[70vh] overflow-y-auto custom-scrollbar">
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-3 py-2.5">Protocolo</th>
                  <th className="px-3 py-2.5">Assunto</th>
                  <th className="px-3 py-2.5">Prioridade</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Ações</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-neutral-500">Carregando...</td></tr>
                ) : filtrados.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-neutral-400">Nenhum chamado encontrado.</td></tr>
                ) : filtrados.map((t) => (
                  <tr key={t.id} onClick={() => void abrirDetalhe(t)} className={`cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60 ${selecionado?.id === t.id ? "bg-blue-500/10" : ""}`}>
                    <td className="px-3 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{t.protocolo ?? "—"}</td>
                    <td className="px-3 py-2.5 align-middle text-neutral-200">{t.subject}</td>
                    <td className="px-3 py-2.5 align-middle"><PrioridadeBadge prioridade={t.priority} /></td>
                    <td className="px-3 py-2.5 align-middle"><StatusChamadoBadge status={t.status} /></td>
                    <td className="px-3 py-2.5 align-middle">
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {!t.assignedTo && <button onClick={() => void assumir(t)} title="Assumir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-sky-600"><UserCheck size={13} /></button>}
                        {t.status !== "RESOLVIDO" && t.status !== "FECHADO" && <button onClick={() => void resolver(t)} title="Resolver" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600"><CheckCircle2 size={13} /></button>}
                        {t.status === "RESOLVIDO" && <button onClick={() => void encerrar(t)} title="Encerrar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-neutral-500"><XCircle size={13} /></button>}
                        {(t.status === "RESOLVIDO" || t.status === "FECHADO") && <button onClick={() => void reabrir(t)} title="Reabrir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600"><RotateCcw size={13} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title={selecionado ? selecionado.subject : "Detalhe do Chamado"} description={selecionado ? `${selecionado.protocolo ?? ""} · Aberto em ${fmtDateTime(selecionado.createdAt)}` : "Selecione um chamado na lista."}>
          {!selecionado ? (
            <p className="py-10 text-center text-sm text-neutral-500">Nenhum chamado selecionado.</p>
          ) : (
            <div className="flex h-[60vh] flex-col">
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
                <PrioridadeBadge prioridade={selecionado.priority} />
                <StatusChamadoBadge status={selecionado.status} />
                <span className="text-xs text-neutral-500">{CATEGORIAS_TICKET.find((c) => c.value === selecionado.category)?.label}{selecionado.subcategoria ? ` · ${selecionado.subcategoria}` : ""}</span>
                {selecionado.assignedTo && <span className="text-xs text-neutral-500">Responsável: {selecionado.assignedTo}</span>}
                <button onClick={() => { setModalTransferir(true); setNovoResponsavel(selecionado.assignedTo ?? ""); }} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-sky-600"><UserPlus2 size={13} /> Transferir</button>
              </div>
              <p className="mt-2 text-sm text-neutral-300">{selecionado.description}</p>

              <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto custom-scrollbar">
                {carregandoMsgs ? (
                  <p className="text-sm text-neutral-500">Carregando mensagens...</p>
                ) : mensagens.length === 0 ? (
                  <p className="text-center text-sm text-neutral-500">Nenhuma mensagem ainda.</p>
                ) : mensagens.map((m) => (
                  <div key={m.id} className="max-w-[85%] rounded-xl border border-neutral-800 bg-neutral-950 px-3.5 py-2.5">
                    <p className="text-sm text-neutral-200">{m.content}</p>
                    {m.attachmentUrl && <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="mt-1 block text-xs text-[#3C82FF] underline">Anexo</a>}
                    <p className="mt-1 text-[11px] text-neutral-600">{m.authorName} · {fmtDateTime(m.createdAt)}</p>
                  </div>
                ))}
                <div ref={msgsFimRef} />
              </div>

              {selecionado.status !== "FECHADO" && (
                <div className="mt-3 flex items-end gap-2 border-t border-neutral-800 pt-3">
                  <textarea value={novaMsg} onChange={(e) => setNovaMsg(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviarMsg(); } }} rows={2} placeholder="Digite sua resposta..." className="flex-1 resize-none rounded-xl border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  <button onClick={() => void enviarMsg()} disabled={!novaMsg.trim()} className="rounded-xl bg-[#0055FF] p-3 text-white transition hover:bg-[#1A6BFF] disabled:opacity-40"><Send size={16} /></button>
                </div>
              )}

              {(selecionado.status === "RESOLVIDO" || selecionado.status === "FECHADO") && (
                <div className="mt-3 space-y-2 rounded-xl border border-amber-800/40 bg-amber-500/5 p-3">
                  <p className="text-sm font-semibold text-white">Como você avalia este atendimento?</p>
                  <RatingStars value={notaAvaliacao} onChange={setNotaAvaliacao} />
                  <input value={comentarioAvaliacao} onChange={(e) => setComentarioAvaliacao(e.target.value)} placeholder="Comentário (opcional)" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
                  <button onClick={() => void avaliar()} disabled={notaAvaliacao === 0} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-500 disabled:opacity-50">Enviar Avaliação</button>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>

      <Dialog open={modalNovo} onOpenChange={setModalNovo}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Abrir Chamado</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
              <div className="sm:col-span-2 space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
                <input value={form.subject} onChange={(e) => aoMudarTexto(e.target.value, form.description)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {CATEGORIAS_TICKET.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Subcategoria</label>
                <input value={form.subcategoria} onChange={(e) => setForm({ ...form, subcategoria: e.target.value })} placeholder="Ex: Pagamentos, Aplicativo, Integrações..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
                <textarea rows={3} value={form.description} onChange={(e) => aoMudarTexto(form.subject, e.target.value)} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Prioridade</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TicketPriority })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {PRIORIDADES.map((p) => <option key={p} value={p}>{PRIORIDADE_LABEL[p]}</option>)}
                </select>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Relacionamentos</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                  <select value={form.relacionadoTipo} onChange={(e) => setForm({ ...form, relacionadoTipo: e.target.value as RelacionadoTipo | "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="">Nenhum</option>
                    {RELACIONADOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">ID / Identificação</label>
                  <input value={form.relacionadoId} onChange={(e) => setForm({ ...form, relacionadoId: e.target.value })} disabled={!form.relacionadoTipo} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-40" />
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Anexos (uma URL por linha — imagens, documentos, PDF, áudio, vídeo)</p>
              <textarea rows={2} value={form.anexos} onChange={(e) => setForm({ ...form, anexos: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalNovo(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.subject.trim() || !form.description.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Abrindo..." : "Abrir Chamado"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={modalTransferir} onOpenChange={setModalTransferir}>
        <DialogContent>
          <DialogHeader><DialogTitle>Transferir Chamado</DialogTitle></DialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Novo Responsável</label>
            <input value={novoResponsavel} onChange={(e) => setNovoResponsavel(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalTransferir(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!novoResponsavel.trim()} onClick={() => void transferir()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Transferir</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ChamadosPage;
