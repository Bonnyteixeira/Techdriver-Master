import api from './api';

export type GroupPermissionMode = 'TODOS' | 'ADMINS' | 'LEITURA';

export interface Conversation {
  id: string;
  type: 'DIRECT' | 'GROUP' | 'SUPPORT';
  name?: string;
  avatarUrl?: string;
  description?: string;
  tenantId?: string;
  createdBy: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  isArchived: boolean;
  memberCount: number;
  unreadCount: number;
  myRole: 'ADMIN' | 'MEMBER';
  otherMember?: { id: string; name: string } | null;
  // Auditoria (2026-09) — achado CRÍTICO: antes era só um overlay em
  // localStorage (comunicacao-mock.service.ts), nunca aplicado no backend.
  // Persistido de verdade agora; ver MessagingService.sendMessage().
  permissionMode?: GroupPermissionMode;
}

export interface ConversationMember {
  id: string;
  conversationId: string;
  userId: string;
  role: 'ADMIN' | 'MEMBER';
  lastReadAt?: string;
  isMuted: boolean;
}

export type MessageType = 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM';

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  senderRole?: string;
  senderTenantId?: string | null;
  content: string;
  type: MessageType;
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

export async function createGroup(payload: { name: string; description?: string; memberIds: string[]; permissionMode?: GroupPermissionMode }): Promise<Conversation> {
  const { data } = await api.post('/messaging/conversations/group', payload);
  return data.data;
}

export async function createSupportConversation(subject: string): Promise<Conversation> {
  const { data } = await api.post('/messaging/conversations/support', { subject });
  return data.data;
}

export async function updateGroup(id: string, payload: { name?: string; description?: string; avatarUrl?: string; permissionMode?: GroupPermissionMode }): Promise<Conversation> {
  const { data } = await api.patch(`/messaging/conversations/${id}`, payload);
  return data.data;
}

export async function addMember(conversationId: string, userId: string): Promise<void> {
  await api.post(`/messaging/conversations/${conversationId}/members`, { userId });
}

export async function removeMember(conversationId: string, memberId: string): Promise<void> {
  await api.delete(`/messaging/conversations/${conversationId}/members/${memberId}`);
}

export async function getConversationDetails(id: string): Promise<ConversationDetails> {
  const { data } = await api.get(`/messaging/conversations/${id}`);
  return data.data;
}

export async function getMessages(id: string, page = 1, limit = 50): Promise<{ data: Message[]; meta: any }> {
  const { data } = await api.get(`/messaging/conversations/${id}/messages`, { params: { page, limit } });
  return { data: data.data, meta: data.meta };
}

export async function sendMessageREST(
  conversationId: string,
  content: string,
  replyToId?: string,
  fileUrl?: string,
  fileName?: string,
  type?: MessageType
): Promise<Message> {
  const { data } = await api.post(`/messaging/conversations/${conversationId}/messages`, { content, replyToId, fileUrl, fileName, type });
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
  tenantId?: string | null;
}

// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO: isto batia em
// GET /users, que é @Roles(MASTER_ADMIN,SUPER_ADMIN,SUPPORT_ADMIN) — qualquer
// TENANT_ADMIN/MANAGER/FRANCHISEE abrindo o módulo tomava 403 e a Central de
// Comunicação INTEIRA quebrava (Nova Conversa, Grupos, Dashboard, Histórico e
// Arquivos todos sem contatos). Endpoint próprio do módulo, com o RBAC certo.
export async function getContacts(): Promise<Contact[]> {
  const { data } = await api.get('/messaging/contacts');
  return data.data as Contact[];
}

// ── Dashboard (agregação real no servidor — achado ALTO, era amostra de 25
// conversas × 100 mensagens no navegador) ──────────────────────────────────
export type PeriodoDashboardComunicacao = 'Hoje' | '7 Dias' | '30 Dias' | '90 Dias' | '12 Meses';

export interface DashboardComunicacao {
  periodo: string;
  indicadores: { mensagensHoje: number; arquivosCompartilhados: number };
  serie: { label: string; value: number }[];
  porDepartamento: { nome: string; total: number }[];
  porFranquia: { tenantId: string | null; total: number }[];
  porColaborador: { nome: string; total: number }[];
}

export async function getDashboardComunicacao(periodo?: PeriodoDashboardComunicacao): Promise<DashboardComunicacao> {
  const { data } = await api.get('/messaging/dashboard', { params: { periodo } });
  return data.data;
}

// ── Histórico / Arquivos Compartilhados (busca paginada real no servidor —
// achado ALTO, era "buscar tudo (200 msgs × todas as conversas) e paginar no
// navegador") ────────────────────────────────────────────────────────────
export interface BuscarMensagensParams {
  usuarioId?: string;
  conversaId?: string;
  tipo?: MessageType;
  periodo?: 'Hoje' | '7 Dias' | '30 Dias' | '90 Dias' | 'Todos';
  page?: number;
  limit?: number;
  apenasAnexos?: boolean;
}

export interface MensagemComContexto extends Message {
  conversaNome: string | null;
  conversaTipo: 'DIRECT' | 'GROUP' | 'SUPPORT' | null;
}

export async function buscarMensagens(params: BuscarMensagensParams): Promise<{ data: MensagemComContexto[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
  const { data } = await api.get('/messaging/messages/search', { params });
  return { data: data.data, meta: data.meta };
}
