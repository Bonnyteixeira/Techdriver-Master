# API.md — TechDriver Mobile

Referência dos contratos de API consumidos pelo app. Todos os endpoints partem de `EXPO_PUBLIC_API_URL` (ex.: `https://api.techdriver.com.br/v1`).

> **Estado real (julho/2026):** estas são as constantes definidas em `src/core/api/endpoints.ts` e o contrato-alvo do app. **Não há backend implementado** e, hoje, a grande maioria das telas usa dados mockados localmente em vez de chamar estes endpoints — mesmo quando o `service` correspondente (`*.service.ts`) já existe e está correto. Os únicos pontos com chamada de rede real e ativa são: `AuthContext` (`GET /auth/me` na inicialização, login/logout) e `register.service.ts` (`POST /passengers/register` / `POST /drivers/register`). O restante (corridas, pagamentos, documentos, ganhos, notificações) está pronto para ser plugado, mas ainda não é chamado pelas telas.

---

## Autenticação

Todos os endpoints protegidos exigem header:
```
Authorization: Bearer <access_token>
```

---

## Auth

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/auth/login` | Login com e-mail e senha |
| POST | `/auth/logout` | Revogar sessão |
| POST | `/auth/refresh` | Renovar access token |
| GET | `/auth/me` | Usuário autenticado |
| POST | `/auth/forgot-password` | Enviar link de recuperação |
| POST | `/auth/reset-password` | Redefinir senha com token |

### POST /auth/login
```json
// Request
{ "email": "string", "password": "string" }

// Response
{
  "success": true,
  "data": {
    "user": { "id": "...", "name": "...", "email": "...", "role": "passenger|driver" },
    "tokens": { "accessToken": "...", "refreshToken": "...", "expiresIn": 3600 }
  }
}
```

---

## Geo & Franquias

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/geo/countries` | Lista de países |
| GET | `/geo/countries/:id/states` | Estados por país |
| GET | `/geo/states/:id/cities` | Cidades por estado |
| GET | `/franchises/detect?lat=&lng=` | Detecta franquia ativa por GPS |
| GET | `/franchises/by-city` | Detecta franquia por cidade selecionada manualmente |

> Nenhum destes é chamado hoje — `CountryScreen` usa listas estáticas de país/estado/cidade em vez de `/geo/*`.

---

## Passageiro

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/passengers/register` | Cadastro de passageiro (multipart) |
| GET | `/passengers/me` | Perfil do passageiro |

---

## Motorista

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/drivers/register` | Cadastro de motorista (multipart) |
| GET | `/drivers/me` | Perfil do motorista |
| GET | `/drivers/me/status` | Status de aprovação |
| GET | `/drivers/me/documents` | Status dos documentos |
| POST | `/drivers/me/documents` | Enviar/reenviar documento |
| GET | `/drivers/me/charging-model` | Modelo de cobrança vigente (somente leitura) |
| PATCH | `/drivers/me/online` | Alternar online/offline |

---

## Corridas

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/rides/categories` | Categorias de veículo com estimativa |
| POST | `/rides/request` | Solicitar corrida |
| GET | `/rides/:id` | Detalhes de uma corrida |
| POST | `/rides/:id/accept` | Motorista aceita corrida |
| POST | `/rides/:id/start` | Motorista inicia corrida |
| POST | `/rides/:id/complete` | Motorista finaliza corrida |
| POST | `/rides/:id/cancel` | Cancelar corrida |
| GET | `/rides/:id/cancellation-fee` | Taxa de cancelamento atual |
| POST | `/rides/:id/rate` | Avaliar corrida |
| GET | `/rides` | Histórico (paginado) |

### GET /rides/:id/cancellation-fee
```json
// Response — a taxa é exibida, nunca calculada pelo client
{ "success": true, "data": { "cancellationFeeBrl": 5.00 } }
// null indica sem taxa no estado atual
```

---

## Pagamentos

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/payments/methods` | Listar métodos salvos |
| POST | `/payments/methods` | Adicionar cartão (token) |
| DELETE | `/payments/methods/:id` | Remover método |
| GET | `/payments/wallet` | Saldo da carteira |
| GET | `/payments/history` | Histórico financeiro |
| GET | `/payments/earnings` | Ganhos do motorista |

---

## Notificações

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/notifications` | Listar notificações |
| PATCH | `/notifications/:id` | Marcar como lida |
| POST | `/notifications/push-token` | Registrar token push |

---

## Perfil

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/users/me` | Perfil completo |
| PATCH | `/users/me` | Atualizar dados |
| POST | `/users/me/avatar` | Upload de avatar (multipart) |
| DELETE | `/users/me` | Excluir conta |

---

## SOS

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/sos/alert` | Acionar alerta de emergência |
| GET | `/sos/contacts` | Listar contatos de emergência |
| POST | `/sos/contacts` | Adicionar contato |
| DELETE | `/sos/contacts/:id` | Remover contato |

---

## Padrão de Resposta

```json
// Sucesso
{ "success": true, "message": "...", "data": { ... } }

// Erro
{ "success": false, "message": "...", "code": "ERROR_CODE", "errors": { "field": ["msg"] } }
```

## Códigos de Erro Relevantes

| Código HTTP | Significado |
|---|---|
| 401 | Token expirado (app tenta refresh automático) |
| 403 | Sem permissão |
| 404 | Recurso não encontrado |
| 422 | Validação de campos |
| 429 | Rate limit atingido |
