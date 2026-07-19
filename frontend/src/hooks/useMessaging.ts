import { useState, useEffect, useCallback, useRef } from 'react';
import { connectChatSocket, disconnectChatSocket, getChatSocket } from '../services/chat.socket';
import {
  getConversations, getMessages, markRead, getTotalUnread,
  Conversation, Message, MessageType,
} from '../services/messaging.service';

export interface TypingUser {
  userId: string;
  name: string;
  conversationId: string;
}

export function useMessaging() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const typingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // ─── Load conversations ──────────────────────────────────────────────────
  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const [convs, unread] = await Promise.all([getConversations(), getTotalUnread()]);
      setConversations(convs);
      setTotalUnread(unread);
    } catch { /* silent */ }
    finally { setLoadingConvs(false); }
  }, []);

  // ─── Open a conversation ─────────────────────────────────────────────────
  const openConversation = useCallback(async (convId: string) => {
    setActiveConvId(convId);
    setLoadingMsgs(true);
    try {
      const { data } = await getMessages(convId);
      setMessages(data);
      await markRead(convId);
      setConversations(prev => prev.map(c => c.id === convId ? { ...c, unreadCount: 0 } : c));
    } catch { /* silent */ }
    finally { setLoadingMsgs(false); }
    const s = getChatSocket();
    s.emit('chat.join', { conversationId: convId });
  }, []);

  // ─── Send message via socket (texto, ou arquivo/imagem/áudio em base64) ──
  const sendMessage = useCallback((content: string, replyToId?: string, fileUrl?: string, fileName?: string, type?: MessageType) => {
    if (!activeConvId || (!content.trim() && !fileUrl)) return;
    const s = getChatSocket();
    s.emit('chat.send', { conversationId: activeConvId, content: content.trim(), replyToId, fileUrl, fileName, type });
  }, [activeConvId]);

  // ─── Send typing indicator ────────────────────────────────────────────────
  const sendTyping = useCallback((isTyping: boolean) => {
    if (!activeConvId) return;
    const s = getChatSocket();
    s.emit('chat.typing', { conversationId: activeConvId, isTyping });
  }, [activeConvId]);

  // ─── Socket setup ─────────────────────────────────────────────────────────
  useEffect(() => {
    const s = connectChatSocket();

    s.on('connect', () => {
      setConnected(true);
      s.emit('presence.snapshot', {}, (ack: { data?: { onlineUserIds: string[] } }) => {
        if (ack?.data) setOnlineUserIds(new Set(ack.data.onlineUserIds));
      });
    });
    s.on('disconnect', () => setConnected(false));

    s.on('presence.update', ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId); else next.delete(userId);
        return next;
      });
    });

    s.on('chat.message', (msg: Message) => {
      setMessages(prev => {
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      setConversations(prev => prev.map(c => {
        if (c.id !== msg.conversationId) return c;
        const isActive = c.id === activeConvId;
        return {
          ...c,
          lastMessagePreview: msg.content,
          lastMessageAt: msg.createdAt,
          unreadCount: isActive ? 0 : c.unreadCount + 1,
        };
      }));
      if (msg.conversationId === activeConvId) {
        const s2 = getChatSocket();
        s2.emit('chat.read', { conversationId: msg.conversationId });
      }
    });

    s.on('chat.typing', (payload: TypingUser & { isTyping: boolean }) => {
      const key = `${payload.userId}:${payload.conversationId}`;
      const existing = typingTimers.current.get(key);
      if (existing) clearTimeout(existing);

      if (payload.isTyping) {
        setTypingUsers(prev => {
          const filtered = prev.filter(t => t.userId !== payload.userId || t.conversationId !== payload.conversationId);
          return [...filtered, { userId: payload.userId, name: payload.name, conversationId: payload.conversationId }];
        });
        const timer = setTimeout(() => {
          setTypingUsers(prev => prev.filter(t => !(t.userId === payload.userId && t.conversationId === payload.conversationId)));
          typingTimers.current.delete(key);
        }, 4000);
        typingTimers.current.set(key, timer);
      } else {
        setTypingUsers(prev => prev.filter(t => !(t.userId === payload.userId && t.conversationId === payload.conversationId)));
      }
    });

    void loadConversations();

    return () => {
      s.off('connect');
      s.off('disconnect');
      s.off('chat.message');
      s.off('chat.typing');
      s.off('presence.update');
      disconnectChatSocket();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const typingInActive = typingUsers.filter(t => t.conversationId === activeConvId);

  return {
    conversations,
    activeConvId,
    messages,
    typingUsers: typingInActive,
    totalUnread,
    loadingConvs,
    loadingMsgs,
    connected,
    onlineUserIds,
    openConversation,
    sendMessage,
    sendTyping,
    reload: loadConversations,
  };
}
