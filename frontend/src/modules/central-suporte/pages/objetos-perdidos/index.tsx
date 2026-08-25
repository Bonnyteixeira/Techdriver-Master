import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Send, UserCheck, UserPlus2, RotateCcw, CheckCircle2, XCircle, PackageSearch } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  supportService, SupportTicket, TicketMessage, LostItemStage, LostItemDriverResponse,
} from "../../../../services/support.service";
import { registrarAuditoriaSuporte } from "../../../../services/central-suporte-mock.service";
import {
  EtapaObjetoPerdidoBadge, ETAPA_OBJETO_PERDIDO_LABEL, exportarCsv, METODO_ENTREGA_LABEL, RESPOSTA_MOTORISTA_LABEL,
  SectionCard, StatusChamadoBadge, SuportePageHeader, SuporteTopNav,
} from "../../components/shared";

const ETAPAS: LostItemStage[] = ["ABERTO", "EM_ANALISE", "MOTORISTA_NOTIFICADO", "OBJETO_ENCONTRADO", "EM_DEVOLUCAO", "CONCLUIDO", "ENCERRADO"];

const ObjetosPerdidosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecionado, setSelecionado] = useState<SupportTicket | null>(null);
  const [mensagens, setMensagens] = useState<TicketMessage[]>([]);
  const [carregandoMsgs, setCarregandoMsgs] = useState(false);
  const [novaMsg, setNovaMsg] = useState("");
  const msgsFimRef = useRef<HTMLDivElement>(null);

  const [filtroEtapa, setFiltroEtapa] = useState<LostItemStage | "">("");
  const [filtroResposta, setFiltroResposta] = useState<LostItemDriverResponse | "">("");
  const [busca, setBusca] = useState("");

  const [modalTransferir, setModalTransferir] = useState(false);
  const [novoResponsavel, setNovoResponsavel] = useState("");

  const carregar = () => {
    setLoading(true);
    supportService.list({ tenantId: rede.tenantId, tipo: "OBJETO_PERDIDO" }).then(setTickets).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => tickets.filter((t) => {
    if (filtroEtapa && t.lostItemStage !== filtroEtapa) return false;
    if (filtroResposta && t.lostItemDriverResponse !== filtroResposta) return false;
    if (busca && !t.subject.toLowerCase().includes(busca.toLowerCase()) && !t.protocolo?.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  }), [tickets, filtroEtapa, filtroResposta, busca]);

  const abrirDetalhe = async (t: SupportTicket) => {
    setSelecionado(t);
    setCarregandoMsgs(true);
    const msgs = await supportService.getMessages(t.id).catch(() => []);
    setMensagens(msgs);
    setCarregandoMsgs(false);
    setTimeout(() => msgsFimRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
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
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Protocolo de objeto perdido assumido", modulo: "Objetos Perdidos", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const transferir = async () => {
    if (!selecionado || !novoResponsavel.trim()) return;
    const atualizado = await supportService.assign(selecionado.id, novoResponsavel.trim()).catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === selecionado.id ? atualizado : x));
      setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: selecionado.tenantId ?? "", autor: user?.name ?? "Sistema", acao: `Transferência para ${novoResponsavel.trim()}`, modulo: "Objetos Perdidos", registroAfetado: selecionado.protocolo ?? selecionado.subject });
    }
    setModalTransferir(false);
    setNovoResponsavel("");
  };

  const encerrar = async (t: SupportTicket) => {
    let atualizado = t;
    if (t.status !== "RESOLVIDO") {
      const notas = window.prompt("Notas de conclusão:");
      if (notas === null) return;
      atualizado = await supportService.resolve(t.id, notas || "Concluído").catch(() => t);
    }
    atualizado = await supportService.close(atualizado.id).catch(() => atualizado);
    setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
    if (selecionado?.id === t.id) setSelecionado(atualizado);
    registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Encerramento de protocolo de objeto perdido", modulo: "Objetos Perdidos", registroAfetado: t.protocolo ?? t.subject });
  };

  const concluir = async (t: SupportTicket) => {
    const notas = window.prompt("Notas de conclusão:");
    if (notas === null) return;
    const atualizado = await supportService.resolve(t.id, notas || "Concluído").catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
      if (selecionado?.id === t.id) setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Protocolo de objeto perdido marcado como concluído", modulo: "Objetos Perdidos", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const reabrir = async (t: SupportTicket) => {
    const atualizado = await supportService.reopen(t.id).catch(() => null);
    if (atualizado) {
      setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
      if (selecionado?.id === t.id) setSelecionado(atualizado);
      registrarAuditoriaSuporte({ tenantId: t.tenantId ?? "", autor: user?.name ?? "Sistema", acao: "Reabertura de protocolo de objeto perdido", modulo: "Objetos Perdidos", registroAfetado: t.protocolo ?? t.subject });
    }
  };

  const exportar = () => {
    const header = ["Protocolo", "Categoria", "Etapa", "Resposta do Motorista", "Status", "Responsável", "Aberto em"];
    const rows = filtrados.map((t) => [t.protocolo ?? "—", t.subcategoria ?? t.subject, t.lostItemStage ? ETAPA_OBJETO_PERDIDO_LABEL[t.lostItemStage] : "—", t.lostItemDriverResponse ? RESPOSTA_MOTORISTA_LABEL[t.lostItemDriverResponse] : "—", t.status, t.assignedTo ?? "—", fmtDateTime(t.createdAt)]);
    exportarCsv("objetos-perdidos", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Objetos Perdidos"
        subtitle="Protocolos de objetos esquecidos em corridas, abertos pelo passageiro no app — notificação automática ao motorista e acompanhamento até a devolução."
        actions={
          <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
        }
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Protocolo ou categoria..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Etapa</label>
          <select value={filtroEtapa} onChange={(e) => setFiltroEtapa(e.target.value as LostItemStage | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {ETAPAS.map((e) => <option key={e} value={e}>{ETAPA_OBJETO_PERDIDO_LABEL[e]}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Resposta do Motorista</label>
          <select value={filtroResposta} onChange={(e) => setFiltroResposta(e.target.value as LostItemDriverResponse | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            <option value="PENDENTE">{RESPOSTA_MOTORISTA_LABEL.PENDENTE}</option>
            <option value="OBJETO_ENCONTRADO">{RESPOSTA_MOTORISTA_LABEL.OBJETO_ENCONTRADO}</option>
            <option value="NAO_LOCALIZADO">{RESPOSTA_MOTORISTA_LABEL.NAO_LOCALIZADO}</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <SectionCard title="Protocolos" description={`${filtrados.length} protocolo(s) encontrado(s).`} className="max-h-[70vh] overflow-y-auto custom-scrollbar">
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-3 py-2.5">Protocolo</th>
                  <th className="px-3 py-2.5">Categoria</th>
                  <th className="px-3 py-2.5">Etapa</th>
                  <th className="px-3 py-2.5">Motorista</th>
                  <th className="px-3 py-2.5">Ações</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-neutral-500">Carregando...</td></tr>
                ) : filtrados.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-neutral-400">Nenhum protocolo encontrado.</td></tr>
                ) : filtrados.map((t) => (
                  <tr key={t.id} onClick={() => void abrirDetalhe(t)} className={`cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60 ${selecionado?.id === t.id ? "bg-blue-500/10" : ""}`}>
                    <td className="px-3 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{t.protocolo ?? "—"}</td>
                    <td className="px-3 py-2.5 align-middle text-neutral-200">{t.subcategoria ?? t.subject}</td>
                    <td className="px-3 py-2.5 align-middle">{t.lostItemStage ? <EtapaObjetoPerdidoBadge etapa={t.lostItemStage} /> : "—"}</td>
                    <td className="px-3 py-2.5 align-middle text-xs text-neutral-400">{t.lostItemDriverResponse ? RESPOSTA_MOTORISTA_LABEL[t.lostItemDriverResponse] : "—"}</td>
                    <td className="px-3 py-2.5 align-middle">
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {!t.assignedTo && <button onClick={() => void assumir(t)} title="Assumir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-sky-600"><UserCheck size={13} /></button>}
                        {t.status !== "RESOLVIDO" && t.status !== "FECHADO" && <button onClick={() => void concluir(t)} title="Concluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600"><CheckCircle2 size={13} /></button>}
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

        <SectionCard title={selecionado ? (selecionado.subcategoria ?? selecionado.subject) : "Detalhe do Protocolo"} description={selecionado ? `${selecionado.protocolo ?? ""} · Aberto em ${fmtDateTime(selecionado.createdAt)}` : "Selecione um protocolo na lista."}>
          {!selecionado ? (
            <div className="flex flex-col items-center gap-2 py-10 text-neutral-500">
              <PackageSearch size={28} />
              <p className="text-sm">Nenhum protocolo selecionado.</p>
            </div>
          ) : (
            <div className="flex h-[60vh] flex-col">
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
                {selecionado.lostItemStage && <EtapaObjetoPerdidoBadge etapa={selecionado.lostItemStage} />}
                <StatusChamadoBadge status={selecionado.status} />
                {selecionado.lostItemDriverResponse && <span className="text-xs text-neutral-500">Motorista: {RESPOSTA_MOTORISTA_LABEL[selecionado.lostItemDriverResponse]}</span>}
                {selecionado.lostItemDeliveryMethod && <span className="text-xs text-neutral-500">Devolução: {METODO_ENTREGA_LABEL[selecionado.lostItemDeliveryMethod]}</span>}
                {selecionado.assignedTo && <span className="text-xs text-neutral-500">Responsável: {selecionado.assignedTo}</span>}
                <button onClick={() => { setModalTransferir(true); setNovoResponsavel(selecionado.assignedTo ?? ""); }} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-sky-600"><UserPlus2 size={13} /> Transferir</button>
              </div>
              {selecionado.relacionadoId && <p className="mt-2 text-xs text-neutral-500">Corrida relacionada: <span className="font-mono text-neutral-300">#{selecionado.relacionadoId.slice(0, 8).toUpperCase()}</span></p>}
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
            </div>
          )}
        </SectionCard>
      </div>

      <Dialog open={modalTransferir} onOpenChange={setModalTransferir}>
        <DialogContent>
          <DialogHeader><DialogTitle>Transferir Protocolo</DialogTitle></DialogHeader>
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

export default ObjetosPerdidosPage;
