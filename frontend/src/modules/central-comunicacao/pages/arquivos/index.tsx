import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye, Share2, Trash2, File as FileIcon, Image as ImageIcon, Music } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { getConversations, getContacts, buscarMensagens, sendMessageREST, deleteMessage, Conversation, Contact, MensagemComContexto } from "../../../../services/messaging.service";
import { fmtDateTime } from "../../../../lib/utils";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, exportarCsv } from "../../components/shared";
import { isImagemDataUrl, isAudioDataUrl, tamanhoDataUrl, tamanhoLegivel } from "../conversas/utils";

const CATEGORIAS_CONHECIDAS = ["Contratos", "Treinamentos", "Marketing", "Operações", "Financeiro", "Manuais", "Documentação"];

function categoriaDe(nomeConversa: string | null): string {
  const encontrada = CATEGORIAS_CONHECIDAS.find((c) => (nomeConversa ?? "").toLowerCase().includes(c.toLowerCase()));
  return encontrada ?? "Documentação";
}

const PAGE_SIZE = 12;

// Auditoria Central de Comunicação (2026-09) — achado ALTO: esta tela buscava
// até 200 mensagens de CADA conversa (todas de uma vez) só pra filtrar
// imagem/arquivo no navegador e paginar 12 por vez. Agora
// GET /messaging/messages/search?apenasAnexos=true faz o filtro no Postgres.
const ArquivosCompartilhados: React.FC = () => {
  const [linhas, setLinhas] = useState<MensagemComContexto[]>([]);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [totalRegistros, setTotalRegistros] = useState(0);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [conversas, setConversas] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");
  const [pagina, setPagina] = useState(1);
  const [visualizando, setVisualizando] = useState<MensagemComContexto | null>(null);
  const [compartilhando, setCompartilhando] = useState<MensagemComContexto | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getConversations(), getContacts()]).then(([convs, cont]) => { setConversas(convs); setContatos(cont); });
  }, []);

  const carregar = () => {
    setLoading(true);
    buscarMensagens({ apenasAnexos: true, periodo: "Todos", page: pagina, limit: PAGE_SIZE })
      .then(({ data, meta }) => {
        // O filtro de categoria é derivado do nome da conversa (heurística de
        // palavra-chave) — não existe coluna equivalente no servidor, então
        // continua sendo aplicado aqui, sobre a página já trazida do servidor.
        setLinhas(data);
        setTotalPaginas(meta.totalPages);
        setTotalRegistros(meta.total);
      })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [pagina]);

  const contatoPorId = useMemo(() => new Map(contatos.map((c) => [c.id, c])), [contatos]);

  const filtrados = useMemo(
    () => (categoriaFiltro === "TODAS" ? linhas : linhas.filter((l) => categoriaDe(l.conversaNome).toLowerCase() === categoriaFiltro.toLowerCase())),
    [linhas, categoriaFiltro],
  );

  const excluir = async (linha: MensagemComContexto) => {
    if (!window.confirm("Excluir este arquivo compartilhado?")) return;
    await deleteMessage(linha.id);
    carregar();
  };

  const compartilhar = async (destino: Conversation) => {
    if (!compartilhando) return;
    await sendMessageREST(destino.id, compartilhando.fileName ?? "Arquivo", undefined, compartilhando.fileUrl, compartilhando.fileName, compartilhando.type);
    setCompartilhando(null);
    setMensagem("Arquivo compartilhado com sucesso.");
    setTimeout(() => setMensagem(null), 3000);
  };

  const linhasExport = () => filtrados.map((l) => [l.fileName ?? "—", categoriaDe(l.conversaNome), contatoPorId.get(l.senderId)?.name ?? l.senderName ?? "—", fmtDateTime(l.createdAt), tamanhoLegivel(tamanhoDataUrl(l.fileUrl ?? ""))]);
  const header = ["Nome", "Categoria", "Autor", "Data", "Tamanho"];

  const icone = (l: MensagemComContexto) => isImagemDataUrl(l.fileUrl) ? <ImageIcon size={15} className="text-sky-400" /> : isAudioDataUrl(l.fileUrl) ? <Music size={15} className="text-purple-400" /> : <FileIcon size={15} className="text-neutral-400" />;

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Arquivos Compartilhados"
        subtitle="Biblioteca corporativa de arquivos, imagens e áudios trocados nas conversas."
        actions={<button onClick={() => exportarCsv("arquivos-compartilhados", header, linhasExport())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralComunicacaoTopNav />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setCategoriaFiltro("TODAS")} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === "TODAS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Todas</button>
        {CATEGORIAS_CONHECIDAS.map((c) => (
          <button key={c} onClick={() => setCategoriaFiltro(c)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === c ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{c}</button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Autor</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Tamanho</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando arquivos...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum arquivo compartilhado ainda.</td></tr>
            ) : filtrados.map((l) => (
              <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 text-white">{icone(l)} {l.fileName ?? "Arquivo"}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{categoriaDe(l.conversaNome)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{contatoPorId.get(l.senderId)?.name ?? l.senderName ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(l.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{tamanhoLegivel(tamanhoDataUrl(l.fileUrl ?? ""))}</td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => setVisualizando(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Eye size={14} /></button>
                    <a href={l.fileUrl} download={l.fileName} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Download size={14} /></a>
                    <button onClick={() => setCompartilhando(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Share2 size={14} /></button>
                    <button onClick={() => void excluir(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && totalRegistros > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {pagina} de {totalPaginas} · {totalRegistros} arquivos</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={pagina === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={pagina === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={!!visualizando} onOpenChange={(o) => !o && setVisualizando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{visualizando?.fileName}</DialogTitle></DialogHeader>
          {visualizando && (
            isImagemDataUrl(visualizando.fileUrl) ? <img src={visualizando.fileUrl} alt="" className="w-full rounded-lg" /> :
            isAudioDataUrl(visualizando.fileUrl) ? <audio controls src={visualizando.fileUrl} className="w-full" /> :
            <a href={visualizando.fileUrl} download={visualizando.fileName} className="flex items-center gap-2 text-sm text-[#3C82FF] hover:underline"><Download size={15} /> Baixar {visualizando.fileName}</a>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!compartilhando} onOpenChange={(o) => !o && setCompartilhando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Compartilhar em...</DialogTitle></DialogHeader>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {conversas.map((c) => (
              <button key={c.id} onClick={() => void compartilhar(c)} className="w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-200 transition hover:bg-neutral-800">
                {c.name ?? c.otherMember?.name ?? "Conversa"}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ArquivosCompartilhados;
