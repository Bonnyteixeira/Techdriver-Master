import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MessageSquare, Plus, Search, Send, Users, Headset,
  MoreVertical, Check, CheckCheck, X, ChevronLeft,
} from 'lucide-react';
import { useMessaging } from '../../hooks/useMessaging';
import {
  createDirectConversation, createGroup, createSupportConversation,
  Conversation,
} from '../../services/messaging.service';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function convIcon(type: Conversation['type']): React.ReactNode {
  if (type === 'GROUP') return <Users size={18} className="text-blue-400" />;
  if (type === 'SUPPORT') return <Headset size={18} className="text-amber-400" />;
  return <MessageSquare size={18} className="text-green-400" />;
}

function convLabel(conv: Conversation): string {
  if (conv.name) return conv.name;
  if (conv.type === 'DIRECT') return 'Conversa Direta';
  return `Conversa ${conv.id.slice(0, 6)}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface NewGroupModalProps {
  onClose: () => void;
  onCreate: (name: string, memberIds: string[]) => void;
}

function NewGroupModal({ onClose, onCreate }: NewGroupModalProps) {
  const [name, setName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const addMember = () => {
    const v = memberInput.trim();
    if (v && !memberIds.includes(v)) {
      setMemberIds(prev => [...prev, v]);
      setMemberInput('');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-800">Novo Grupo</h2>
          <button onClick={onClose} className="p-1 hover:bg-neutral-100 rounded-lg"><X size={18} /></button>
        </div>

        <label className="block text-sm font-medium text-neutral-600 mb-1">Nome do grupo</label>
        <input
          className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Ex: Equipe Operacional SP"
          value={name}
          onChange={e => setName(e.target.value)}
        />

        <label className="block text-sm font-medium text-neutral-600 mb-1">Adicionar membros (ID do usuário)</label>
        <div className="flex gap-2 mb-2">
          <input
            className="flex-1 border border-neutral-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="UUID do usuário"
            value={memberInput}
            onChange={e => setMemberInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addMember()}
          />
          <button
            onClick={addMember}
            className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm hover:bg-blue-700"
          >
            <Plus size={16} />
          </button>
        </div>
        {memberIds.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-4">
            {memberIds.map(id => (
              <span key={id} className="bg-blue-100 text-blue-700 text-xs px-2 py-1 rounded-full flex items-center gap-1">
                {id.slice(0, 8)}…
                <button onClick={() => setMemberIds(prev => prev.filter(m => m !== id))}><X size={10} /></button>
              </span>
            ))}
          </div>
        )}

        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-100 rounded-lg">Cancelar</button>
          <button
            disabled={!name.trim()}
            onClick={() => onCreate(name, memberIds)}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40"
          >
            Criar Grupo
          </button>
        </div>
      </div>
    </div>
  );
}

interface NewSupportModalProps {
  onClose: () => void;
  onCreate: (subject: string) => void;
}

function NewSupportModal({ onClose, onCreate }: NewSupportModalProps) {
  const [subject, setSubject] = useState('');
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-800">Contatar Suporte</h2>
          <button onClick={onClose} className="p-1 hover:bg-neutral-100 rounded-lg"><X size={18} /></button>
        </div>
        <label className="block text-sm font-medium text-neutral-600 mb-1">Assunto</label>
        <input
          className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-amber-500"
          placeholder="Descreva o motivo do contato"
          value={subject}
          onChange={e => setSubject(e.target.value)}
        />
        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-100 rounded-lg">Cancelar</button>
          <button
            disabled={!subject.trim()}
            onClick={() => onCreate(subject)}
            className="px-4 py-2 text-sm bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-40"
          >
            Abrir Ticket
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const MensagensPage: React.FC = () => {
  const {
    conversations, activeConvId, messages, typingUsers,
    loadingConvs, loadingMsgs, connected,
    openConversation, sendMessage, sendTyping, reload,
  } = useMessaging();

  const [search, setSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [modal, setModal] = useState<'group' | 'support' | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeConv = conversations.find(c => c.id === activeConvId);

  const filtered = conversations.filter(c =>
    convLabel(c).toLowerCase().includes(search.toLowerCase())
  );

  const handleOpen = useCallback(async (id: string) => {
    await openConversation(id);
    setMobileShowThread(true);
  }, [openConversation]);

  const handleSend = () => {
    if (!inputText.trim()) return;
    sendMessage(inputText);
    setInputText('');
    sendTyping(false);
  };

  const handleInputChange = (v: string) => {
    setInputText(v);
    sendTyping(true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => sendTyping(false), 2000);
  };

  const handleCreateGroup = async (name: string, memberIds: string[]) => {
    setModal(null);
    const conv = await createGroup({ name, memberIds });
    await reload();
    await handleOpen(conv.id);
  };

  const handleCreateSupport = async (subject: string) => {
    setModal(null);
    const conv = await createSupportConversation(subject);
    await reload();
    await handleOpen(conv.id);
  };

  const currentUserId = (() => {
    try {
      const token = localStorage.getItem('@techdriver:token');
      if (!token) return '';
      return JSON.parse(atob(token.split('.')[1])).sub ?? '';
    } catch { return ''; }
  })();

  return (
    <div className="flex h-[calc(100vh-64px)] bg-neutral-100 overflow-hidden">
      {/* ─── Left panel: conversation list ─── */}
      <aside className={`
        ${mobileShowThread ? 'hidden md:flex' : 'flex'}
        w-full md:w-80 lg:w-96 flex-col bg-white border-r border-neutral-200 shadow-sm
      `}>
        {/* Header */}
        <div className="px-4 py-4 border-b border-neutral-100">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-xl font-bold text-neutral-800 flex items-center gap-2">
              <MessageSquare size={22} className="text-[#0055FF]" />
              Mensagens
            </h1>
            <div className="flex gap-1">
              <div className={`w-2 h-2 rounded-full mt-0.5 ${connected ? 'bg-green-500' : 'bg-red-400'}`} title={connected ? 'Conectado' : 'Desconectado'} />
            </div>
          </div>
          {/* Search */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              className="w-full pl-8 pr-3 py-2 text-sm bg-neutral-100 rounded-lg border-0 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Buscar conversa…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Quick actions */}
        <div className="px-3 py-2 flex gap-2 border-b border-neutral-100">
          <button
            onClick={() => setModal('group')}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 px-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 font-medium"
          >
            <Users size={13} /> Novo Grupo
          </button>
          <button
            onClick={() => setModal('support')}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 px-2 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 font-medium"
          >
            <Headset size={13} /> Suporte
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loadingConvs ? (
            <div className="flex items-center justify-center py-12 text-neutral-400 text-sm">Carregando…</div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-neutral-400 text-sm gap-2">
              <MessageSquare size={36} className="opacity-30" />
              <span>Nenhuma conversa ainda</span>
            </div>
          ) : (
            filtered.map(conv => (
              <button
                key={conv.id}
                onClick={() => handleOpen(conv.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                  activeConvId === conv.id ? 'bg-blue-50 border-r-2 border-blue-600' : 'hover:bg-neutral-50'
                }`}
              >
                {/* Avatar */}
                <div className="w-10 h-10 rounded-full bg-neutral-200 flex items-center justify-center flex-shrink-0">
                  {convIcon(conv.type)}
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-sm text-neutral-800 truncate">{convLabel(conv)}</span>
                    <span className="text-[10px] text-neutral-400 flex-shrink-0">{formatTime(conv.lastMessageAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="text-xs text-neutral-500 truncate">{conv.lastMessagePreview || 'Nenhuma mensagem'}</span>
                    {conv.unreadCount > 0 && (
                      <span className="bg-blue-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center flex-shrink-0">
                        {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* ─── Right panel: thread ─── */}
      <main className={`
        ${mobileShowThread ? 'flex' : 'hidden md:flex'}
        flex-1 flex flex-col bg-[#f0f2f5]
      `}>
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-neutral-400 gap-3">
            <MessageSquare size={56} className="opacity-20" />
            <p className="text-sm">Selecione uma conversa para começar</p>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <header className="flex items-center gap-3 px-4 py-3 bg-white border-b border-neutral-200 shadow-sm">
              <button
                className="md:hidden p-1 rounded-lg hover:bg-neutral-100"
                onClick={() => setMobileShowThread(false)}
              >
                <ChevronLeft size={20} />
              </button>
              <div className="w-9 h-9 rounded-full bg-neutral-200 flex items-center justify-center">
                {activeConv && convIcon(activeConv.type)}
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-neutral-800">{activeConv && convLabel(activeConv)}</p>
                {typingUsers.length > 0 ? (
                  <p className="text-xs text-blue-500 animate-pulse">
                    {typingUsers.map(t => t.name).join(', ')} digitando…
                  </p>
                ) : (
                  <p className="text-xs text-neutral-400">
                    {activeConv?.memberCount} {activeConv?.memberCount === 1 ? 'membro' : 'membros'}
                  </p>
                )}
              </div>
              <button className="p-2 rounded-lg hover:bg-neutral-100 text-neutral-500">
                <MoreVertical size={18} />
              </button>
            </header>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-12 text-neutral-400 text-sm">Carregando mensagens…</div>
              ) : messages.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-neutral-400 text-sm">Nenhuma mensagem ainda</div>
              ) : (
                messages.map(msg => {
                  const isMe = msg.senderId === currentUserId;
                  const isSystem = msg.type === 'SYSTEM';
                  const isDeleted = !!msg.deletedAt;

                  if (isSystem) {
                    return (
                      <div key={msg.id} className="flex justify-center">
                        <span className="text-xs text-neutral-500 bg-white px-3 py-1 rounded-full shadow-sm">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[72%] rounded-2xl px-3 py-2 shadow-sm ${
                        isMe ? 'bg-[#0055FF] text-white rounded-br-sm' : 'bg-white text-neutral-800 rounded-bl-sm'
                      }`}>
                        {!isMe && (
                          <p className="text-[10px] font-semibold mb-0.5 text-blue-500">{msg.senderName || msg.senderId.slice(0, 8)}</p>
                        )}
                        <p className={`text-sm leading-snug ${isDeleted ? 'italic opacity-60' : ''}`}>
                          {msg.content}
                        </p>
                        <div className={`flex items-center justify-end gap-1 mt-0.5 ${isMe ? 'text-blue-200' : 'text-neutral-400'}`}>
                          <span className="text-[10px]">{formatTime(msg.createdAt)}</span>
                          {msg.isEdited && <span className="text-[10px]">• editado</span>}
                          {isMe && <CheckCheck size={11} />}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="px-4 py-3 bg-white border-t border-neutral-200">
              <div className="flex items-center gap-2 bg-neutral-100 rounded-full px-4 py-2">
                <input
                  className="flex-1 bg-transparent text-sm focus:outline-none placeholder:text-neutral-400"
                  placeholder="Digite uma mensagem…"
                  value={inputText}
                  onChange={e => handleInputChange(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleSend())}
                />
                <button
                  onClick={handleSend}
                  disabled={!inputText.trim()}
                  className="w-8 h-8 bg-[#0055FF] text-white rounded-full flex items-center justify-center disabled:opacity-40 hover:bg-[#1A6BFF] transition-colors"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* ─── Modals ─── */}
      {modal === 'group' && (
        <NewGroupModal onClose={() => setModal(null)} onCreate={handleCreateGroup} />
      )}
      {modal === 'support' && (
        <NewSupportModal onClose={() => setModal(null)} onCreate={handleCreateSupport} />
      )}
    </div>
  );
};

export default MensagensPage;
