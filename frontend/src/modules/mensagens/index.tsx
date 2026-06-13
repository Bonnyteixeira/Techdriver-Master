import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MessageSquare, Plus, Search, Send, Users, Headset,
  MoreVertical, CheckCheck, X, ChevronLeft, UserPlus,
  Hash, Shield, Wifi, WifiOff,
} from 'lucide-react';
import { useMessaging } from '../../hooks/useMessaging';
import {
  createDirectConversation, createGroup, createSupportConversation,
  getContacts, Contact, Conversation,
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

function convLabel(conv: Conversation): string {
  if (conv.name) return conv.name;
  if (conv.type === 'DIRECT') return 'Conversa Direta';
  return `Conversa ${conv.id.slice(0, 6)}`;
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map(n => n[0])
    .join('')
    .toUpperCase();
}

const ROLE_LABEL: Record<string, string> = {
  MASTER_ADMIN: 'Master',
  SUPER_ADMIN: 'Super',
  FINANCIAL_ADMIN: 'Financeiro',
  SUPPORT_ADMIN: 'Suporte',
  AUDITOR_ADMIN: 'Auditor',
  TENANT_ADMIN: 'Tenant',
  MANAGER: 'Gerente',
  FRANCHISEE: 'Franqueado',
  DRIVER: 'Motorista',
  PASSENGER: 'Passageiro',
};

const ROLE_COLOR: Record<string, string> = {
  MASTER_ADMIN: 'text-red-400 bg-red-900/30',
  SUPER_ADMIN: 'text-orange-400 bg-orange-900/30',
  FINANCIAL_ADMIN: 'text-amber-400 bg-amber-900/30',
  SUPPORT_ADMIN: 'text-blue-400 bg-blue-900/30',
  AUDITOR_ADMIN: 'text-purple-400 bg-purple-900/30',
  TENANT_ADMIN: 'text-cyan-400 bg-cyan-900/30',
  MANAGER: 'text-green-400 bg-green-900/30',
  FRANCHISEE: 'text-indigo-400 bg-indigo-900/30',
  DRIVER: 'text-sky-400 bg-sky-900/30',
  PASSENGER: 'text-neutral-400 bg-neutral-800',
};

// ─── Contact Picker ───────────────────────────────────────────────────────────

interface ContactPickerProps {
  selected: Contact[];
  onToggle: (c: Contact) => void;
  single?: boolean;
}

function ContactPicker({ selected, onToggle, single }: ContactPickerProps) {
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getContacts()
      .then(setContacts)
      .catch(() => setContacts([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = contacts.filter(c =>
    !search ||
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input
          className="w-full bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-600 transition-colors"
          placeholder="Buscar por nome ou e-mail…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          autoFocus
        />
      </div>

      {/* Selected tags */}
      {!single && selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map(c => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600/20 border border-blue-600/40 text-blue-300 text-xs rounded-full"
            >
              {c.name.split(' ')[0]}
              <button onClick={() => onToggle(c)} className="hover:text-white ml-0.5">
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="overflow-y-auto max-h-56 flex flex-col gap-0.5">
        {loading ? (
          <p className="text-center text-neutral-500 text-sm py-6">Carregando contatos…</p>
        ) : filtered.length === 0 ? (
          <p className="text-center text-neutral-500 text-sm py-6">Nenhum contato encontrado</p>
        ) : (
          filtered.map(c => {
            const isSelected = selected.some(s => s.id === c.id);
            return (
              <button
                key={c.id}
                onClick={() => onToggle(c)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-left ${
                  isSelected
                    ? 'bg-blue-600/20 border border-blue-600/30'
                    : 'hover:bg-neutral-800 border border-transparent'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-neutral-700 flex items-center justify-center flex-shrink-0 text-sm font-semibold text-white">
                  {initials(c.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{c.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{c.email}</p>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${ROLE_COLOR[c.role] ?? 'text-neutral-400 bg-neutral-800'}`}>
                  {ROLE_LABEL[c.role] ?? c.role}
                </span>
                {isSelected && (
                  <div className="w-4 h-4 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                    <CheckCheck size={9} className="text-white" />
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── Modal Base ───────────────────────────────────────────────────────────────

function Modal({ title, icon, onClose, children, footer }: {
  title: string;
  icon: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-2.5 text-white">
            {icon}
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>
        {/* Body */}
        <div className="px-5 py-4">{children}</div>
        {/* Footer */}
        <div className="flex gap-3 justify-end px-5 py-4 border-t border-neutral-800">
          {footer}
        </div>
      </div>
    </div>
  );
}

// ─── Nova Mensagem Direta ─────────────────────────────────────────────────────

function NewDirectModal({ onClose, onCreate }: { onClose: () => void; onCreate: (userId: string) => void }) {
  const [selected, setSelected] = useState<Contact[]>([]);

  const toggle = (c: Contact) => setSelected(prev =>
    prev.some(s => s.id === c.id) ? [] : [c]
  );

  return (
    <Modal
      title="Nova Mensagem"
      icon={<UserPlus size={18} className="text-blue-400" />}
      onClose={onClose}
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            disabled={selected.length === 0}
            onClick={() => onCreate(selected[0].id)}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
          >
            Iniciar Conversa
          </button>
        </>
      }
    >
      <p className="text-xs text-neutral-500 mb-3">
        Selecione um funcionário cadastrado no sistema para iniciar uma conversa.
      </p>
      <ContactPicker selected={selected} onToggle={toggle} single />
    </Modal>
  );
}

// ─── Novo Grupo ───────────────────────────────────────────────────────────────

function NewGroupModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, memberIds: string[]) => void }) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Contact[]>([]);

  const toggle = (c: Contact) => setSelected(prev =>
    prev.some(s => s.id === c.id) ? prev.filter(s => s.id !== c.id) : [...prev, c]
  );

  return (
    <Modal
      title="Novo Grupo"
      icon={<Users size={18} className="text-indigo-400" />}
      onClose={onClose}
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            disabled={!name.trim()}
            onClick={() => onCreate(name, selected.map(s => s.id))}
            className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
          >
            Criar Grupo
          </button>
        </>
      }
    >
      <div className="mb-4">
        <label className="block text-xs font-medium text-neutral-400 mb-1.5 uppercase tracking-wide">
          Nome do grupo
        </label>
        <div className="relative">
          <Hash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            className="w-full bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-indigo-600 transition-colors"
            placeholder="Ex: Equipe Operacional SP"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
        </div>
      </div>

      <label className="block text-xs font-medium text-neutral-400 mb-2 uppercase tracking-wide">
        Membros {selected.length > 0 && <span className="text-indigo-400 normal-case">({selected.length} selecionado{selected.length !== 1 ? 's' : ''})</span>}
      </label>
      <ContactPicker selected={selected} onToggle={toggle} />
    </Modal>
  );
}

// ─── Suporte ──────────────────────────────────────────────────────────────────

function NewSupportModal({ onClose, onCreate }: { onClose: () => void; onCreate: (subject: string) => void }) {
  const [subject, setSubject] = useState('');

  return (
    <Modal
      title="Abrir Ticket de Suporte"
      icon={<Headset size={18} className="text-amber-400" />}
      onClose={onClose}
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            disabled={!subject.trim()}
            onClick={() => onCreate(subject)}
            className="px-4 py-2 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
          >
            Abrir Ticket
          </button>
        </>
      }
    >
      <label className="block text-xs font-medium text-neutral-400 mb-1.5 uppercase tracking-wide">
        Assunto
      </label>
      <textarea
        rows={3}
        className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-600 transition-colors resize-none"
        placeholder="Descreva brevemente o motivo do contato…"
        value={subject}
        onChange={e => setSubject(e.target.value)}
        autoFocus
      />
      <p className="text-xs text-neutral-600 mt-2">
        Um agente de suporte irá responder em breve.
      </p>
    </Modal>
  );
}

// ─── Avatar de conversa ───────────────────────────────────────────────────────

function ConvAvatar({ conv }: { conv: Conversation }) {
  if (conv.type === 'GROUP') return (
    <div className="w-10 h-10 rounded-full bg-indigo-900/50 border border-indigo-700/40 flex items-center justify-center flex-shrink-0">
      <Users size={17} className="text-indigo-400" />
    </div>
  );
  if (conv.type === 'SUPPORT') return (
    <div className="w-10 h-10 rounded-full bg-amber-900/50 border border-amber-700/40 flex items-center justify-center flex-shrink-0">
      <Shield size={17} className="text-amber-400" />
    </div>
  );
  const label = convLabel(conv);
  return (
    <div className="w-10 h-10 rounded-full bg-blue-900/50 border border-blue-700/40 flex items-center justify-center flex-shrink-0">
      <span className="text-xs font-bold text-blue-300">{label.slice(0, 2).toUpperCase()}</span>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

type ModalType = 'direct' | 'group' | 'support' | null;

const MensagensPage: React.FC = () => {
  const {
    conversations, activeConvId, messages, typingUsers,
    loadingConvs, loadingMsgs, connected,
    openConversation, sendMessage, sendTyping, reload,
  } = useMessaging();

  const [search, setSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [modal, setModal] = useState<ModalType>(null);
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

  const handleCreateDirect = async (userId: string) => {
    setModal(null);
    const conv = await createDirectConversation(userId);
    await reload();
    await handleOpen(conv.id);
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
    <div className="flex h-[calc(100vh-64px)] bg-neutral-950 overflow-hidden">

      {/* ─── Painel esquerdo: lista de conversas ─── */}
      <aside className={`
        ${mobileShowThread ? 'hidden md:flex' : 'flex'}
        w-full md:w-80 lg:w-96 flex-col bg-neutral-900 border-r border-neutral-800
      `}>
        {/* Header */}
        <div className="px-4 py-4 border-b border-neutral-800">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare size={18} className="text-blue-500" />
              Mensagens
            </h1>
            <div className="flex items-center gap-2">
              {connected
                ? <span className="flex items-center gap-1 text-[10px] text-emerald-400"><Wifi size={11} /> Online</span>
                : <span className="flex items-center gap-1 text-[10px] text-red-400"><WifiOff size={11} /> Offline</span>
              }
            </div>
          </div>

          {/* Buscador */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              className="w-full pl-8 pr-3 py-2 text-sm bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-blue-600 transition-colors"
              placeholder="Buscar conversa…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Ações rápidas */}
        <div className="px-3 py-2.5 flex gap-2 border-b border-neutral-800">
          <button
            onClick={() => setModal('direct')}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs py-2 px-2 bg-blue-600/10 border border-blue-600/20 text-blue-400 rounded-lg hover:bg-blue-600/20 hover:text-blue-300 font-medium transition-colors"
          >
            <UserPlus size={13} /> Nova Mensagem
          </button>
          <button
            onClick={() => setModal('group')}
            className="flex items-center justify-center gap-1.5 text-xs py-2 px-3 bg-neutral-800 border border-neutral-700 text-neutral-400 rounded-lg hover:bg-neutral-700 hover:text-white font-medium transition-colors"
          >
            <Users size={13} />
          </button>
          <button
            onClick={() => setModal('support')}
            className="flex items-center justify-center gap-1.5 text-xs py-2 px-3 bg-amber-600/10 border border-amber-600/20 text-amber-500 rounded-lg hover:bg-amber-600/20 hover:text-amber-400 font-medium transition-colors"
          >
            <Headset size={13} />
          </button>
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto">
          {loadingConvs ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-neutral-600 gap-3 px-6 text-center">
              <MessageSquare size={40} className="opacity-30" />
              <p className="text-sm font-medium text-neutral-500">Nenhuma conversa</p>
              <p className="text-xs text-neutral-600">Clique em "Nova Mensagem" para iniciar uma conversa com um funcionário.</p>
            </div>
          ) : (
            filtered.map(conv => (
              <button
                key={conv.id}
                onClick={() => handleOpen(conv.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors border-l-2 ${
                  activeConvId === conv.id
                    ? 'bg-blue-600/10 border-blue-500'
                    : 'border-transparent hover:bg-neutral-800/60'
                }`}
              >
                <ConvAvatar conv={conv} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className="font-semibold text-sm text-white truncate">{convLabel(conv)}</span>
                    <span className="text-[10px] text-neutral-500 flex-shrink-0">{formatTime(conv.lastMessageAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs text-neutral-500 truncate">
                      {conv.lastMessagePreview || 'Nenhuma mensagem'}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="bg-blue-600 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 flex-shrink-0">
                        {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* ─── Painel direito: thread ─── */}
      <main className={`
        ${mobileShowThread ? 'flex' : 'hidden md:flex'}
        flex-1 flex flex-col bg-neutral-950
      `}>
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-neutral-700 gap-4">
            <div className="w-20 h-20 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
              <MessageSquare size={40} className="text-neutral-700" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-neutral-500">Selecione uma conversa</p>
              <p className="text-xs text-neutral-600 mt-1">ou clique em "Nova Mensagem" para começar</p>
            </div>
            <button
              onClick={() => setModal('direct')}
              className="mt-2 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors"
            >
              <Plus size={15} /> Nova Mensagem
            </button>
          </div>
        ) : (
          <>
            {/* Header da thread */}
            <header className="flex items-center gap-3 px-4 py-3 bg-neutral-900 border-b border-neutral-800">
              <button
                className="md:hidden p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400"
                onClick={() => setMobileShowThread(false)}
              >
                <ChevronLeft size={18} />
              </button>
              {activeConv && <ConvAvatar conv={activeConv} />}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-white truncate">
                  {activeConv && convLabel(activeConv)}
                </p>
                {typingUsers.length > 0 ? (
                  <p className="text-xs text-blue-400 animate-pulse">
                    {typingUsers.map(t => t.name).join(', ')} digitando…
                  </p>
                ) : (
                  <p className="text-xs text-neutral-500">
                    {activeConv?.memberCount ?? 0} {(activeConv?.memberCount ?? 0) === 1 ? 'membro' : 'membros'}
                  </p>
                )}
              </div>
              <button className="p-2 rounded-lg hover:bg-neutral-800 text-neutral-500 hover:text-neutral-300 transition-colors">
                <MoreVertical size={17} />
              </button>
            </header>

            {/* Mensagens */}
            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-2">
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-neutral-600 gap-2">
                  <MessageSquare size={32} className="opacity-30" />
                  <p className="text-sm text-neutral-600">Nenhuma mensagem ainda. Diga olá!</p>
                </div>
              ) : (
                messages.map(msg => {
                  const isMe = msg.senderId === currentUserId;
                  const isSystem = msg.type === 'SYSTEM';
                  const isDeleted = !!msg.deletedAt;

                  if (isSystem) {
                    return (
                      <div key={msg.id} className="flex justify-center py-1">
                        <span className="text-[11px] text-neutral-500 bg-neutral-900 border border-neutral-800 px-3 py-1 rounded-full">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {!isMe && (
                        <div className="w-7 h-7 rounded-full bg-neutral-800 flex items-center justify-center text-[10px] font-bold text-neutral-300 mr-2 flex-shrink-0 self-end mb-1">
                          {initials(msg.senderName || msg.senderId.slice(0, 2))}
                        </div>
                      )}
                      <div className={`max-w-[68%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        {!isMe && (
                          <span className="text-[10px] text-neutral-500 mb-0.5 ml-1">
                            {msg.senderName || msg.senderId.slice(0, 8)}
                          </span>
                        )}
                        <div className={`rounded-2xl px-3.5 py-2.5 ${
                          isMe
                            ? 'bg-blue-600 text-white rounded-br-sm'
                            : 'bg-neutral-800 text-neutral-100 rounded-bl-sm border border-neutral-700/50'
                        }`}>
                          <p className={`text-sm leading-relaxed ${isDeleted ? 'italic opacity-50' : ''}`}>
                            {msg.content}
                          </p>
                          <div className={`flex items-center justify-end gap-1 mt-1 ${
                            isMe ? 'text-blue-300/70' : 'text-neutral-500'
                          }`}>
                            <span className="text-[10px]">{formatTime(msg.createdAt)}</span>
                            {msg.isEdited && <span className="text-[10px]">· editado</span>}
                            {isMe && <CheckCheck size={10} />}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input de mensagem */}
            <div className="px-4 py-3 bg-neutral-900 border-t border-neutral-800">
              <div className="flex items-center gap-2.5 bg-neutral-800 border border-neutral-700 rounded-xl px-4 py-2.5 focus-within:border-blue-600 transition-colors">
                <input
                  className="flex-1 bg-transparent text-sm text-white focus:outline-none placeholder:text-neutral-500"
                  placeholder="Digite uma mensagem…"
                  value={inputText}
                  onChange={e => handleInputChange(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button
                  onClick={handleSend}
                  disabled={!inputText.trim()}
                  className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center disabled:opacity-30 hover:bg-blue-500 active:bg-blue-700 transition-colors flex-shrink-0"
                >
                  <Send size={14} />
                </button>
              </div>
              <p className="text-[10px] text-neutral-600 mt-1.5 text-center">
                Enter para enviar · Shift+Enter para nova linha
              </p>
            </div>
          </>
        )}
      </main>

      {/* ─── Modais ─── */}
      {modal === 'direct' && (
        <NewDirectModal onClose={() => setModal(null)} onCreate={handleCreateDirect} />
      )}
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
