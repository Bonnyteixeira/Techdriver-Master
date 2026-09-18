import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { getConversations, getContacts, buscarMensagens, Conversation, Contact, MessageType, MensagemComContexto } from "../../../../services/messaging.service";
import { fmtDateTime } from "../../../../lib/utils";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, exportarCsv } from "../../components/shared";
import { isAudioDataUrl } from "../conversas/utils";
import GlobalHelp from "../../../../components/help/GlobalHelp";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 15;

const TIPO_LABEL: Record<MessageType, string> = { TEXT: "Texto", IMAGE: "Imagem", FILE: "Arquivo", SYSTEM: "Sistema" };

function acaoDe(m: MensagemComContexto): string {
  if (m.type === "SYSTEM") return m.content;
  if (m.type === "IMAGE") return "Imagem compartilhada";
  if (m.type === "FILE") return isAudioDataUrl(m.fileUrl) ? "Áudio enviado" : "Arquivo compartilhado";
  return "Mensagem enviada";
}

// Auditoria Central de Comunicação (2026-09) — achado ALTO: esta tela buscava
// até 200 mensagens de CADA conversa do usuário (todas de uma vez) e filtrava
// + paginava no navegador — uma franquia com centenas de conversas carregava
// dezenas de milhares de mensagens só pra mostrar 15 por página. Agora
// GET /messaging/messages/search faz o filtro/paginação de verdade no
// Postgres (WHERE + LIMIT/OFFSET), a própria auditoria "completa" que a tela
// promete no subtítulo.
const Historico: React.FC = () => {
  const [mensagens, setMensagens] = useState<MensagemComContexto[]>([]);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [totalRegistros, setTotalRegistros] = useState(0);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [conversas, setConversas] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const [usuarioFiltro, setUsuarioFiltro] = useState("TODOS");
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [tipoFiltro, setTipoFiltro] = useState<MessageType | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    Promise.all([getConversations(), getContacts()]).then(([convs, cont]) => {
      setConversas(convs);
      setContatos(cont);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    buscarMensagens({
      usuarioId: usuarioFiltro !== "TODOS" ? usuarioFiltro : undefined,
      conversaId: grupoFiltro !== "TODOS" ? grupoFiltro : undefined,
      tipo: tipoFiltro !== "TODOS" ? tipoFiltro : undefined,
      periodo,
      page: pagina,
      limit: PAGE_SIZE,
    })
      .then(({ data, meta }) => {
        setMensagens(data);
        setTotalPaginas(meta.totalPages);
        setTotalRegistros(meta.total);
      })
      .finally(() => setLoading(false));
  }, [usuarioFiltro, grupoFiltro, periodo, tipoFiltro, pagina]);

  const contatoPorId = new Map(contatos.map((c) => [c.id, c]));

  const exportar = async () => {
    // Exporta o filtro atual inteiro (não só a página visível) — mesma regra
    // de paginação do servidor, limit alto o bastante pra um export completo.
    const { data } = await buscarMensagens({
      usuarioId: usuarioFiltro !== "TODOS" ? usuarioFiltro : undefined,
      conversaId: grupoFiltro !== "TODOS" ? grupoFiltro : undefined,
      tipo: tipoFiltro !== "TODOS" ? tipoFiltro : undefined,
      periodo, page: 1, limit: 100,
    });
    const header = ["Data", "Usuário", "Ação", "Destino", "Tipo"];
    const linhas = data.map((m) => [fmtDateTime(m.createdAt), contatoPorId.get(m.senderId)?.name ?? m.senderName ?? "—", acaoDe(m), m.conversaNome ?? "Conversa", TIPO_LABEL[m.type]]);
    exportarCsv("historico-comunicacao", header, linhas);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Histórico"
        subtitle="Auditoria completa da comunicação corporativa."
        actions={<button onClick={() => void exportar()} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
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
            ) : mensagens.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum registro encontrado.</td></tr>
            ) : mensagens.map((m) => (
              <tr key={m.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(m.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle text-white">{contatoPorId.get(m.senderId)?.name ?? m.senderName ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{acaoDe(m)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{m.conversaNome ?? "Conversa"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{TIPO_LABEL[m.type]}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && totalRegistros > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {pagina} de {totalPaginas} · {totalRegistros} registros</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={pagina === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={pagina === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Historico;
