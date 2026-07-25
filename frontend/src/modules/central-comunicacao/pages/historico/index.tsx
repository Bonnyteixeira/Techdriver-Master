import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { getConversations, getMessages, getContacts, Conversation, Message, Contact, MessageType } from "../../../../services/messaging.service";
import { fmtDateTime } from "../../../../lib/utils";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, exportarCsv } from "../../components/shared";
import { isAudioDataUrl } from "../conversas/utils";
import GlobalHelp from "../../../../components/help/GlobalHelp";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 15;

const TIPO_LABEL: Record<MessageType, string> = { TEXT: "Texto", IMAGE: "Imagem", FILE: "Arquivo", SYSTEM: "Sistema" };

function acaoDe(m: Message): string {
  if (m.type === "SYSTEM") return m.content;
  if (m.type === "IMAGE") return "Imagem compartilhada";
  if (m.type === "FILE") return isAudioDataUrl(m.fileUrl) ? "Áudio enviado" : "Arquivo compartilhado";
  return "Mensagem enviada";
}

const Historico: React.FC = () => {
  const [mensagens, setMensagens] = useState<{ msg: Message; conv: Conversation }[]>([]);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [conversas, setConversas] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const [usuarioFiltro, setUsuarioFiltro] = useState("TODOS");
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [tipoFiltro, setTipoFiltro] = useState<MessageType | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([getConversations(), getContacts()]).then(async ([convs, cont]) => {
      setConversas(convs);
      setContatos(cont);
      const resultados = await Promise.all(convs.map((c) => getMessages(c.id, 1, 200).then((r) => r.data.map((msg) => ({ msg, conv: c }))).catch(() => [])));
      const todas = resultados.flat().sort((a, b) => new Date(b.msg.createdAt).getTime() - new Date(a.msg.createdAt).getTime());
      setMensagens(todas);
    }).finally(() => setLoading(false));
  }, []);

  const contatoPorId = useMemo(() => new Map(contatos.map((c) => [c.id, c])), [contatos]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return mensagens.filter(({ msg, conv }) => {
      if (usuarioFiltro !== "TODOS" && msg.senderId !== usuarioFiltro) return false;
      if (grupoFiltro !== "TODOS" && conv.id !== grupoFiltro) return false;
      if (tipoFiltro !== "TODOS" && msg.type !== tipoFiltro) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(msg.createdAt) < limite) return false;
      }
      return true;
    });
  }, [mensagens, usuarioFiltro, grupoFiltro, tipoFiltro, periodo]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhasExport = () => filtrados.map(({ msg, conv }) => [fmtDateTime(msg.createdAt), contatoPorId.get(msg.senderId)?.name ?? "—", acaoDe(msg), conv.name ?? conv.otherMember?.name ?? "Conversa", TIPO_LABEL[msg.type]]);
  const header = ["Data", "Usuário", "Ação", "Destino", "Tipo"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Histórico"
        subtitle="Auditoria completa da comunicação corporativa."
        actions={<button onClick={() => exportarCsv("historico-comunicacao", header, linhasExport())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralComunicacaoTopNav />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Usuário</label>
            <select value={usuarioFiltro} onChange={(e) => { setUsuarioFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {contatos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Grupo / Conversa</label>
            <select value={grupoFiltro} onChange={(e) => { setGrupoFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {conversas.map((c) => <option key={c.id} value={c.id}>{c.name ?? c.otherMember?.name ?? "Conversa"}</option>)}
            </select>
          </div>
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="flex items-center gap-1 text-[10px] uppercase tracking-[0.15em] text-neutral-500">
              Tipo
              <GlobalHelp helpKey="central_comunicacao.tipo" />
            </label>
            <select value={tipoFiltro} onChange={(e) => { setTipoFiltro(e.target.value as typeof tipoFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {(Object.keys(TIPO_LABEL) as MessageType[]).map((t) => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Ação</th>
              <th className="px-4 py-3">Destino</th>
              <th className="px-4 py-3">Tipo</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando histórico...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum registro encontrado.</td></tr>
            ) : pageItems.map(({ msg, conv }) => (
              <tr key={msg.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(msg.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle text-white">{contatoPorId.get(msg.senderId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{acaoDe(msg)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{conv.name ?? conv.otherMember?.name ?? "Conversa"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{TIPO_LABEL[msg.type]}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} registros</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Historico;
