import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Plus, Wifi, WifiOff } from "lucide-react";
import {
  getContacts, getConversationDetails, createDirectConversation, editMessageREST, deleteMessage,
  Contact, ConversationMember, Message,
} from "../../../../services/messaging.service";
import { listarTenants, Tenant } from "../../../../services/tenants.service";
import { configuracoesComunicacaoService, ConfiguracoesComunicacao } from "../../../../services/central-comunicacao.service";
import { useAuth } from "../../../../contexts/AuthContext";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useMessaging } from "../../../../hooks/useMessaging";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, PresenceDot } from "../../components/shared";
import MessageBubble from "./MessageBubble";
import Composer from "./Composer";
import NovaConversaDialog from "./NovaConversaDialog";
import { nomeConversa, iniciais, agrupaPorDia } from "./utils";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const Conversas: React.FC = () => {
  const { user } = useAuth();
  const rede = useRedeVisao();
  const [searchParams] = useSearchParams();
  const {
    conversations, activeConvId, messages, typingUsers, loadingConvs, loadingMsgs,
    connected, onlineUserIds, openConversation, sendMessage, sendTyping, reload,
  } = useMessaging();

  const [contatos, setContatos] = useState<Contact[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [config, setConfig] = useState<ConfiguracoesComunicacao | null>(null);
  const [busca, setBusca] = useState("");
  const [novaConversaAberta, setNovaConversaAberta] = useState(false);
  const [respondendo, setRespondendo] = useState<Message | null>(null);
  const [membrosAtivos, setMembrosAtivos] = useState<ConversationMember[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([getContacts(), listarTenants(), configuracoesComunicacaoService.get(rede.tenantId)])
      .then(([c, t, cfg]) => { setContatos(c); setTenants(t); setConfig(cfg); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rede.tenantId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, activeConvId]);

  useCarregamento(() => {
    if (!activeConvId) { setMembrosAtivos([]); return; }
    return getConversationDetails(activeConvId).then((d) => setMembrosAtivos(d.members)).catch(() => setMembrosAtivos([]));
  }, [activeConvId]);

  // Suporta abrir uma conversa diretamente por link (ex.: vindo da tela Grupos)
  useEffect(() => {
    const abrir = searchParams.get("abrir");
    if (abrir && conversations.some((c) => c.id === abrir) && activeConvId !== abrir) void openConversation(abrir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, conversations]);

  const contatoPorId = useMemo(() => new Map(contatos.map((c) => [c.id, c])), [contatos]);
  const tenantPorId = useMemo(() => new Map(tenants.map((t) => [t.id, t.name])), [tenants]);
  const mensagemPorId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  const conversasFiltradas = useMemo(() => {
    return conversations.filter((c) => !busca || nomeConversa(c, user?.id).toLowerCase().includes(busca.toLowerCase()));
  }, [conversations, busca, user?.id]);

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;

  const outroMembroLastRead = useMemo(() => {
    if (!activeConv || activeConv.type !== "DIRECT") return null;
    const outro = membrosAtivos.find((m) => m.userId !== user?.id);
    return outro?.lastReadAt ? new Date(outro.lastReadAt).getTime() : null;
  }, [activeConv, membrosAtivos, user?.id]);

  const iniciarDirect = async (contato: Contact) => {
    const conv = await createDirectConversation(contato.id);
    setNovaConversaAberta(false);
    await reload();
    await openConversation(conv.id);
  };

  const handleEnviarTexto = (texto: string) => {
    sendMessage(texto, respondendo?.id);
    setRespondendo(null);
  };

  const handleEnviarArquivo = (dataUrl: string, fileName: string, tipo: "IMAGE" | "FILE") => {
    sendMessage(fileName, undefined, dataUrl, fileName, tipo);
  };

  const handleEditar = async (id: string, novoConteudo: string) => {
    await editMessageREST(id, novoConteudo);
    if (activeConvId) void openConversation(activeConvId);
  };

  const handleExcluir = async (id: string) => {
    if (!window.confirm("Apagar esta mensagem?")) return;
    await deleteMessage(id);
    if (activeConvId) void openConversation(activeConvId);
  };

  const grupos = agrupaPorDia(messages);

  return (
    <div className="flex h-[calc(100vh-220px)] min-h-[560px] flex-col gap-3 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Conversas"
        subtitle="Comunicação corporativa em tempo real entre Matriz, franquias e departamentos."
        actions={
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${connected ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-red-800/40 bg-red-500/10 text-red-300"}`}>
            {connected ? <Wifi size={13} /> : <WifiOff size={13} />} {connected ? "Conectado" : "Desconectado"}
          </span>
        }
      />
      <CentralComunicacaoTopNav />

      <div className="flex flex-1 overflow-hidden rounded-xl border border-neutral-800">
        {/* COLUNA ESQUERDA */}
        <div className="flex w-72 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
          <div className="space-y-2 border-b border-neutral-800 p-3">
            <button onClick={() => setNovaConversaAberta(true)} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]">
              <Plus size={14} /> Nova Conversa
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar conversas..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2 pl-8 pr-2 text-xs text-white outline-none focus:border-blue-500" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingConvs ? (
              <p className="p-4 text-center text-xs text-neutral-500">Carregando...</p>
            ) : conversasFiltradas.length === 0 ? (
              <p className="p-4 text-center text-xs text-neutral-500">Nenhuma conversa encontrada.</p>
            ) : conversasFiltradas.map((c) => {
              const nome = nomeConversa(c, user?.id);
              const online = c.type === "DIRECT" && c.otherMember ? onlineUserIds.has(c.otherMember.id) : false;
              return (
                <button
                  key={c.id}
                  onClick={() => void openConversation(c.id)}
                  className={`flex w-full items-center gap-2.5 border-b border-neutral-800/60 px-3 py-2.5 text-left transition hover:bg-neutral-800/60 ${activeConvId === c.id ? "bg-neutral-800" : ""}`}
                >
                  <div className="relative shrink-0">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-800 text-xs font-semibold text-neutral-300">
                      {c.avatarUrl ? <img src={c.avatarUrl} className="h-9 w-9 rounded-full object-cover" alt="" /> : iniciais(nome)}
                    </div>
                    {c.type === "DIRECT" && <PresenceDot status={online ? "ONLINE" : "OFFLINE"} className="absolute -bottom-0.5 -right-0.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-sm font-semibold text-white">{nome}</p>
                      {c.lastMessageAt && <span className="shrink-0 text-[10px] text-neutral-500">{new Date(c.lastMessageAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>}
                    </div>
                    <p className="truncate text-xs text-neutral-500">{c.lastMessagePreview ?? "Sem mensagens ainda"}</p>
                  </div>
                  {c.unreadCount > 0 && (
                    <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#0055FF] px-1.5 text-[10px] font-bold text-white">{c.unreadCount}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ÁREA CENTRAL */}
        <div className="flex flex-1 flex-col bg-neutral-950">
          {!activeConv ? (
            <div className="flex flex-1 items-center justify-center text-sm text-neutral-500">Selecione uma conversa para começar.</div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 border-b border-neutral-800 bg-neutral-900 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-800 text-xs font-semibold text-neutral-300">
                  {iniciais(nomeConversa(activeConv, user?.id))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{nomeConversa(activeConv, user?.id)}</p>
                  <p className="truncate text-[11px] text-neutral-500">
                    {activeConv.type === "DIRECT" ? (onlineUserIds.has(activeConv.otherMember?.id ?? "") ? "Online" : "Offline") : `${activeConv.memberCount} participantes`}
                  </p>
                </div>
              </div>

              <div ref={scrollRef} className="flex-1 space-y-1 overflow-y-auto px-4 py-3">
                {loadingMsgs ? (
                  <p className="py-8 text-center text-sm text-neutral-500">Carregando mensagens...</p>
                ) : messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500">Nenhuma mensagem ainda — envie a primeira!</p>
                ) : grupos.map(({ dia, mensagens }) => (
                  <div key={dia}>
                    <div className="my-3 text-center text-[10px] uppercase tracking-[0.15em] text-neutral-600">{dia}</div>
                    {mensagens.map((m) => (
                      <MessageBubble
                        key={m.id}
                        mensagem={m}
                        souEu={m.senderId === user?.id}
                        contato={contatoPorId.get(m.senderId)}
                        tenantNome={contatoPorId.get(m.senderId)?.tenantId ? tenantPorId.get(contatoPorId.get(m.senderId)!.tenantId!) : null}
                        lida={outroMembroLastRead != null && new Date(m.createdAt).getTime() <= outroMembroLastRead}
                        mensagemRespondida={m.replyToId ? mensagemPorId.get(m.replyToId) : null}
                        onEditar={handleEditar}
                        onExcluir={handleExcluir}
                      />
                    ))}
                  </div>
                ))}
                {typingUsers.length > 0 && (
                  <p className="px-1 text-xs italic text-neutral-500">{typingUsers.map((t) => t.name).join(", ")} está digitando...</p>
                )}
              </div>

              <Composer
                onEnviarTexto={handleEnviarTexto}
                onEnviarArquivo={handleEnviarArquivo}
                onDigitando={sendTyping}
                permitirImagens={config?.permitirImagens ?? true}
                permitirArquivos={config?.permitirArquivos ?? true}
                permitirAudios={config?.permitirAudios ?? true}
                respondendo={respondendo}
                onCancelarResposta={() => setRespondendo(null)}
              />
            </>
          )}
        </div>
      </div>

      <NovaConversaDialog
        open={novaConversaAberta}
        onOpenChange={setNovaConversaAberta}
        contatos={contatos}
        tenantPorId={tenantPorId}
        permitirEntreFranquias={config?.permitirEntreFranquias ?? true}
        isMaster={rede.isMaster}
        meuId={user?.id}
        meuTenantId={user?.tenantId}
        onIniciar={(c) => void iniciarDirect(c)}
      />
    </div>
  );
};

export default Conversas;
