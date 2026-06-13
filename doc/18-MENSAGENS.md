# 18-MENSAGENS.md

# Sistema de Mensagens Internas — TechDriver

Versão: 1.0
Status: Implementado
Módulo: `MessagingModule`

---

## Visão Geral

O sistema de mensagens internas do TechDriver é uma solução de comunicação em tempo real integrada ao painel, semelhante ao Slack/WhatsApp. Permite que todos os usuários da plataforma troquem mensagens de forma segura dentro do próprio sistema, sem depender de ferramentas externas.

---

## Casos de Uso

| Caso | Descrição |
|---|---|
| Mensagem direta | Dois usuários conversam de forma privada (1:1) |
| Grupo de conversa | Equipe ou departamento se comunica em canal coletivo |
| Suporte à franqueadora | Franqueado abre ticket de suporte direto com a equipe master |

---

## Arquitetura

### Camada de Dados (PostgreSQL)

**Tabela `conversations`**

| Coluna | Tipo | Descrição |
|---|---|---|
| id | UUID PK | Identificador da conversa |
| type | ENUM | `DIRECT`, `GROUP`, `SUPPORT` |
| name | VARCHAR | Nome do grupo (opcional para DM) |
| tenant_id | UUID | Tenant do criador (nullable para DMs cross-tenant) |
| created_by | UUID | Usuário que criou |
| last_message_at | TIMESTAMP | Última mensagem (para ordenação) |
| last_message_preview | VARCHAR | Preview da última mensagem |
| is_archived | BOOLEAN | Conversa arquivada |

**Tabela `conversation_members`**

| Coluna | Tipo | Descrição |
|---|---|---|
| id | UUID PK | - |
| conversation_id | UUID FK | → conversations |
| user_id | UUID | Membro da conversa |
| role | ENUM | `ADMIN`, `MEMBER` |
| last_read_at | TIMESTAMP | Última vez que leu (para badge de não lidas) |
| is_muted | BOOLEAN | Silenciado |

*Unique index: (conversation_id, user_id)*

**Tabela `messages`**

| Coluna | Tipo | Descrição |
|---|---|---|
| id | UUID PK | - |
| conversation_id | UUID FK | → conversations |
| sender_id | UUID | Usuário remetente |
| content | TEXT | Conteúdo da mensagem |
| type | ENUM | `TEXT`, `IMAGE`, `FILE`, `SYSTEM` |
| reply_to_id | UUID | Resposta a outra mensagem |
| file_url | VARCHAR | URL de arquivo (futuro) |
| file_name | VARCHAR | Nome do arquivo |
| is_edited | BOOLEAN | Se foi editada |
| edited_at | TIMESTAMP | Data da edição |
| deleted_at | TIMESTAMP | Soft-delete |

---

### Backend (NestJS)

**Módulo:** `backend/src/messaging/`

```
messaging/
├── entities/
│   ├── conversation.entity.ts
│   ├── conversation-member.entity.ts
│   └── message.entity.ts
├── dto/
│   └── messaging.dto.ts
├── messaging.service.ts
├── messaging.controller.ts
├── messaging.gateway.ts
└── messaging.module.ts
```

**Endpoints REST** (`/api/v1/messaging`) — todos requerem JWT:

| Método | Rota | Descrição |
|---|---|---|
| GET | `/conversations` | Minhas conversas ordenadas |
| GET | `/conversations/unread` | Total de não lidas |
| POST | `/conversations/direct` | Criar/retornar DM com usuário |
| POST | `/conversations/group` | Criar grupo |
| POST | `/conversations/support` | Abrir ticket de suporte |
| GET | `/conversations/:id` | Detalhes + membros |
| PATCH | `/conversations/:id` | Atualizar grupo (admin) |
| POST | `/conversations/:id/members` | Adicionar membro (admin) |
| DELETE | `/conversations/:id/members/:uid` | Remover membro |
| GET | `/conversations/:id/messages` | Mensagens paginadas |
| POST | `/conversations/:id/messages` | Enviar mensagem (REST) |
| PATCH | `/messages/:id` | Editar mensagem |
| DELETE | `/messages/:id` | Apagar mensagem (soft-delete) |
| POST | `/conversations/:id/read` | Marcar como lida |

**WebSocket Gateway** — namespace `/chat`:

| Evento (emit) | Payload | Descrição |
|---|---|---|
| `chat.join` | `{ conversationId }` | Entrar na sala da conversa |
| `chat.send` | `{ conversationId, content, replyToId? }` | Enviar mensagem |
| `chat.typing` | `{ conversationId, isTyping }` | Indicador de digitação |
| `chat.read` | `{ conversationId }` | Marcar como lida |

| Evento (on) | Payload | Descrição |
|---|---|---|
| `chat.connected` | `{ userId }` | Confirmação de conexão |
| `chat.message` | `Message` | Nova mensagem recebida |
| `chat.typing` | `{ userId, name, isTyping }` | Alguém digitando |
| `chat.read.ack` | `{ conversationId }` | Confirmação de leitura |

**Autenticação WebSocket:** JWT enviado via `socket.handshake.auth.token` ou `Authorization` header.

---

### Frontend (React)

**Módulo:** `frontend/src/modules/mensagens/`

Arquivos criados/atualizados:

```
frontend/src/
├── modules/mensagens/
│   └── index.tsx              # Página principal (layout WhatsApp-like)
├── services/
│   ├── messaging.service.ts   # Chamadas REST
│   └── chat.socket.ts         # Singleton socket.io /chat
├── hooks/
│   └── useMessaging.ts        # Hook central (estado + eventos WS)
├── layouts/
│   └── Sidebar.tsx            # Adicionado botão Mensagens + badge
└── routes/
    └── index.tsx              # Adicionada rota /mensagens
```

**Interface do usuário:**

- Painel esquerdo: lista de conversas com preview, horário e badge de não lidas
- Painel direito: thread de mensagens com scroll automático
- Input com envio por `Enter` e indicador de digitação
- Modal "Novo Grupo": nome + IDs de membros
- Modal "Suporte": assunto do ticket
- Badge vermelho no botão do sidebar atualizado a cada 30s
- Indicador de conexão WebSocket (verde/vermelho)
- Layout responsivo: em mobile mostra lista OU thread

---

## Regras de Negócio

| ID | Regra |
|---|---|
| MSG-001 | Um usuário só acessa mensagens de conversas das quais é membro |
| MSG-002 | Apenas o administrador do grupo pode adicionar/remover membros ou renomear |
| MSG-003 | Apenas o autor pode editar ou apagar a própria mensagem |
| MSG-004 | Mensagem apagada não é removida do banco — conteúdo vira "Mensagem apagada" (soft-delete) |
| MSG-005 | Conversas SUPPORT são criadas pelo usuário franqueado para contato com o time master |
| MSG-006 | Isolamento multi-tenant: grupos e suporte carregam `tenant_id` do criador |
| MSG-007 | Conversas DIRECT podem cruzar tenants (ex: admin master ↔ franqueado) |
| MSG-008 | Indicador de digitação auto-expira em 3s no backend e 4s no frontend |
| MSG-009 | Total de não lidas é calculado como msgs após `last_read_at` de cada membership |

---

## Segurança

- Todos os endpoints exigem `JwtAuthGuard`
- O Gateway verifica o JWT no handshake via `JwtService.verify()`; clientes sem token válido são desconectados imediatamente
- `assertMember()` garante que qualquer acesso a conversa requer membership ativa
- Mensagens deletadas são preservadas para auditoria (soft-delete com `deleted_at`)

---

## Dependências

| Dependência | Uso |
|---|---|
| `socket.io` | Servidor WebSocket (já presente no NestJS/EventsModule) |
| `socket.io-client` | Cliente React (já presente) |
| `@nestjs/websockets` | Decorators do Gateway |
| `@nestjs/jwt` | Verificação JWT no Gateway |

Nenhuma dependência nova foi necessária — o sistema reutiliza infraestrutura existente.

---

## Migration

Arquivo: `backend/src/database/migrations/1700000006000-CreateMessagingTables.ts`

Cria as 3 tabelas com foreign keys e índices. Executar via:

```bash
npm run migration:run
```

---

## Próximas Evoluções (Roadmap)

- Upload de arquivos/imagens nas mensagens
- Menções (@usuário) com notificação push via FCM
- Reações a mensagens (emoji)
- Mensagens de voz
- Busca full-text no histórico de mensagens
- App mobile: integração com o mesmo backend via socket.io
