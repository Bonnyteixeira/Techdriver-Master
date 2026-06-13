import api from './api';

export interface Conversation {
  id: string;
  type: 'DIRECT' | 'GROUP' | 'SUPPORT';
  name?: string;
  tenantId?: string;
  createdBy: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  isArchived: boolean;
  memberCount: number;
  unreadCount: number;
  myRole: 'ADMIN' | 'MEMBER';
}

export interface ConversationMember {
  id: string;
  conversationId: string;
  userId: string;
  role: 'ADMIN' | 'MEMBER';
  lastReadAt?: string;
  isMuted: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  content: string;
  type: 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM';
  replyToId?: string;
  fileUrl?: string;
  fileName?: string;
  isEdited: boolean;
  editedAt?: string;
  deletedAt?: string;
  createdAt: string;
}

export interface ConversationDetails extends Conversation {
  members: ConversationMember[];
}

export async function getConversations(): Promise<Conversation[]> {
  const { data } = await api.get('/messaging/conversations');
  return data.data;
}

export async function getTotalUnread(): Promise<number> {
  const { data } = await api.get('/messaging/conversations/unread');
  return data.data.count;
}

export async function createDirectConversation(targetUserId: string): Promise<Conversation> {
  const { data } = await api.post('/messaging/conversations/direct', { targetUserId });
  return data.data;
}

export async function createGroup(payload: { name: string; description?: string; memberIds: string[] }): Promise<Conversation> {
  const { data } = await api.post('/messaging/conversations/group', payload);
  return data.data;
}

export async function createSupportConversation(subject: string): Promise<Conversation> {
  const { data } = await api.post('/messaging/conversations/support', { subject });
  return data.data;
}

export async function getConversationDetails(id: string): Promise<ConversationDetails> {
  const { data } = await api.get(`/messaging/conversations/${id}`);
  return data.data;
}

export async function getMessages(id: string, page = 1, limit = 50): Promise<{ data: Message[]; meta: any }> {
  const { data } = await api.get(`/messaging/conversations/${id}/messages`, { params: { page, limit } });
  return { data: data.data, meta: data.meta };
}

export async function sendMessageREST(conversationId: string, content: string, replyToId?: string): Promise<Message> {
  const { data } = await api.post(`/messaging/conversations/${conversationId}/messages`, { content, replyToId });
  return data.data;
}

export async function markRead(conversationId: string): Promise<void> {
  await api.post(`/messaging/conversations/${conversationId}/read`);
}

export async function deleteMessage(msgId: string): Promise<void> {
  await api.delete(`/messaging/messages/${msgId}`);
}

export async function editMessageREST(msgId: string, content: string): Promise<Message> {
  const { data } = await api.patch(`/messaging/messages/${msgId}`, { content });
  return data.data;
}

export interface Contact {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
}

export async function getContacts(search?: string): Promise<Contact[]> {
  const { data } = await api.get('/users', { params: { limit: 100, ...(search ? { search } : {}) } });
  const rows: any[] = data.data ?? data.items ?? [];
  return rows.map((u: any) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatar: u.avatar,
  }));
}
