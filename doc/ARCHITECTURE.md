# ARCHITECTURE.md

## Arquitetura Oficial da Plataforma TechDriver

---

## 1. VISÃO GERAL DA ARQUITETURA

A TechDriver foi projetada como uma plataforma SaaS Multi-Tenant de alta escalabilidade para mobilidade urbana, franquias e operações White Label.

A arquitetura foi construída para suportar:

- Matriz
- Franquias
- White Labels
- Motoristas
- Passageiros
- Empresas Corporativas
- Marketplace
- Serviços Personalizados
- IA Operacional
- Analytics

---

## 2. PRINCÍPIOS ARQUITETURAIS

### Multi-Tenant Real

Toda a plataforma opera utilizando isolamento lógico.

Cada registro pertence a um:

- tenant_id

### Escalabilidade Horizontal

Todos os serviços devem ser preparados para:

- Escala Nacional
- Milhares de Motoristas
- Milhões de Corridas
- Centenas de Franquias

### Segurança por Camadas

Aplicada em:

- Frontend
- Backend
- Banco
- Integrações
- APIs

### Event Driven Architecture

Eventos atualizam módulos automaticamente.

---

## 3. COMPONENTES DA PLATAFORMA

### Frontend Administrativo

Responsável por:

- Dashboard
- Gestão
- Configurações
- Analytics
- Operação

Usuários:

- Matriz
- Franquias
- Funcionários

### Aplicativo do Passageiro

Responsável por:

- Solicitação de Corridas
- Pagamentos
- Serviços Personalizados
- Marketplace
- Promoções

### Aplicativo do Motorista

Responsável por:

- Recebimento de Corridas
- Navegação
- Financeiro
- Serviços Personalizados
- Alertas Sonoros

### Backend Central

Responsável por:

- APIs
- Autenticação
- Permissões
- Eventos
- Integrações
- Regras de Negócio

### Banco de Dados

Responsável por:

- Persistência
- Histórico
- Auditoria
- Multi-Tenant

---

## 4. ARQUITETURA MULTI-TENANT

### Hierarquia

```text
Matriz
 └── Franquia
      └── Usuários
```

### Regras

Franquias não acessam:

- Dados de outras franquias

A Matriz acessa:

- Toda a rede

White Labels:

- Isolamento total

### 4.1 Arquitetura oficial de dados e concorrência (decisão D9)

Esta é a arquitetura **implantada** (código autoritativo). Premissas antigas que circularam em pedidos e documentos e **não** valem:

| Premissa errada | O que vale |
|---|---|
| Prisma | **TypeORM** (`backend/src/database/typeorm.config.ts`), `synchronize: false`, schema só por migrations versionadas (`backend/src/database/migrations/`, ADR-0010) |
| PostgreSQL schema-per-tenant | **Schema único**: coluna `tenant_id` em toda tabela operacional + **Row-Level Security** no Postgres (ADR-0001) |
| Trava por Redis `SETNX` | **Atomicidade no Postgres**: UPDATE condicional (compare-and-set) no aceite, no cancelamento e no fechamento; `pg_advisory_xact_lock` por motorista no aceite (RN-054); `FOR UPDATE SKIP LOCKED` nos workers (outbox de liquidação, pendências de pagamento). Redis só para filas BullMQ (follow-up do despacho, jobs — ADR-0007), cache/bus entre réplicas e rate limit |
| Raio 5 → 10 → 15 km | Padrão da Central de Despacho: **3 km, +1 km a cada 10 s, até 10 km**, 15 s de aceite por oferta (o método Proximidade tem raio próprio, 2 km → 8 km). Tudo configurável por franquia e por categoria |
| Dispatch com haversine em JS | Filtro de proximidade **dentro do Postgres**, com índice GIST (abaixo) |

**Multi-tenant (D9).**

1. *Aplicação* — papéis de franquia (`TENANT_ADMIN`/`MANAGER`/`FRANCHISEE`/`ATTENDANT`) sempre travados no `tenantId` do JWT; papéis da Matriz escolhem o tenant (`resolveScope`/`assertTenantAccess`); DRIVER/PASSENGER sempre pelo `sub`/`tenantId` do JWT, nunca por id vindo do cliente. Toda rota tem `@Roles()` (garantido por `rbac-coverage.spec.ts`).
2. *Banco* — RLS em todas as tabelas com `tenant_id`, filtrando pelas GUCs da transação (`app.current_tenant`, `app.current_user`, `app.current_role`, `app.bypass_rls`). O contexto é declarado por execução (`backend/src/common/rls/rls-context.ts`, AsyncLocalStorage) e aplicado com `SET LOCAL` na camada de banco: `tenant` (papel de franquia), `posse` (DRIVER/PASSENGER — o próprio tenant e o próprio perfil), `rede` (Matriz, jobs de rede, webhooks — bypass declarado), `contador`, `autenticacao`. HTTP usa o `RlsInterceptor`; WebSocket, filas e webhooks declaram o contexto explicitamente (`executarComContexto`/`executarComoTenant`/`executarComoRede`). Caminho sem contexto conta em `techdriver_rls_queries_sem_contexto_total`.
3. *Papéis do banco* — a aplicação conecta com `techdriver_app` (menor privilégio, ADR-0011); migrations rodam com o papel migrator. Scripts falam com o Postgres direto, nunca pelo PgBouncer.

**Proximidade do despacho (D9 / B-06).** O alvo oficial é PostGIS `ST_DWithin(geography)` com índice GIST. **A imagem atual (`postgres:16-alpine`) não tem PostGIS** (bloqueio B-06), então o que está implantado é o **fallback `cube` + `earthdistance`**, com a mesma semântica: `earth_box(...) @> ll_to_earth(lat, lng)` usa o índice GIST `idx_tracking_earth_gist` em `ll_to_earth(latitude, longitude)` de `tracking_locations` (migration `1700000241000-DespachoProximidadeGist`) e `earth_distance(...) <= raio` refina o resultado. Vale a última posição de cada motorista nos últimos 5 min. A escolha fica atrás da interface `BuscaProximidade` (`backend/src/dispatch/busca-proximidade.ts`): `DESPACHO_BUSCA_PROXIMIDADE=earthdistance` (padrão) ou `postgis`; pedir PostGIS sem a extensão instalada cai no fallback com aviso no log, nunca derruba o despacho. Para ativar PostGIS: trocar a imagem para `postgis/postgis:16-3.5-alpine` (mesmo major e mesma libc — o volume continua compatível; validar com backup), conferir o provedor gerenciado de produção, migration `CREATE EXTENSION IF NOT EXISTS postgis` com o papel migrator e `DESPACHO_BUSCA_PROXIMIDADE=postgis`.

**Rota e preço.** Distância e tempo da estimativa vêm do Google Routes (`computeRoutes`); sem rota real, linha reta × 1,3 a 30 km/h, com a fonte declarada (RN-042). O fechamento mede a trilha de GPS gravada em `tracking_locations` (seção 8).

---

## 5. MATCHING ENGINE

Componente responsável pela seleção dos motoristas.

### Entrada

Recebe:

- Origem
- Destino
- Categoria
- Serviços
- Geofence
- Tarifa

### Processamento

Avalia:

- Distância
- Disponibilidade
- Categoria
- Serviços Compatíveis
- Prioridade
- Modelo de Despacho

### Saída

Retorna:

- Lista de motoristas elegíveis

---

## 6. DISPATCH ENGINE

Responsável pelo envio das corridas (`backend/src/dispatch` + follow-up por corrida em BullMQ — ADR-0008).

Métodos implementados: `OFERTA_ABERTA` (leilão, padrão), `PROXIMIDADE` (mais próximo), `FILA_ROTATIVA` (rodízio) e `INTELIGENTE` (híbrido distância + nota). `FAVORITO`/`ESPECIFICO` são aceitos na configuração mas não existem como fluxo; VIP/Prioridade não existem (decisão F4-03 — ver `doc/BUSINESS_RULES.md` §9 e §32). A busca começa em `BUSCANDO_MOTORISTA`, cada oferta tem timer próprio e o aceite é um UPDATE condicional no Postgres (seção 4.1).

---

## 7. REALTIME ENGINE

Responsável por:

- Localização
- Status Online
- Corridas
- Atualizações em Tempo Real

Tecnologia:

- WebSocket
- Socket.IO

---

## 8. TRACKING ENGINE

Responsável por:

- Posição GPS
- Movimentação
- Rastreamento

Atualizações:

- Tempo Real

---

## 9. NOTIFICATION ENGINE

Responsável por:

- Push Notifications
- Mensagens
- Alertas Operacionais

Origens:

- Corridas
- Financeiro
- Marketplace
- Corporativo
- Suporte

---

## 10. SOUND ALERT ENGINE

Motor de alertas sonoros.

Eventos:

- Nova Corrida
- Corrida Premium
- Corrida Corporativa
- Agendamento

Configuração:

- Franquia
- Motorista

---

## 11. ANALYTICS ENGINE

Responsável por:

- KPIs
- Dashboards
- Indicadores
- Relatórios

Consome dados de:

- Todos os módulos

---

## 12. IA ENGINE

A IA da TechDriver NÃO é um chatbot.

Funções:

- Insights
- Alertas
- Previsões
- Recomendações
- Análises

Nunca executa ações automaticamente.

---

## 13. MARKETPLACE ENGINE

Responsável por:

- Produtos
- Serviços
- Parceiros
- Pedidos

Integrado com:

- Financeiro
- Pagamentos
- Analytics

---

## 14. CORPORATE ENGINE

Responsável por:

- Empresas
- Funcionários
- Centros de Custos
- Faturamento

---

## 15. SECURITY LAYER

Camada global de segurança.

Componentes:

- MFA
- ACL
- Auditoria
- Rate Limit
- Logs
- Criptografia

---

## 16. INTEGRATION LAYER

Integrações suportadas.

**Google Maps**

- Geocoding
- Rotas
- Mapa

**WhatsApp**

- API
- QR Code

**Gateways**

- PIX
- Cartão
- Boleto

**IA**

- Provedores configuráveis

---

## 17. ARQUITETURA DE EVENTOS

Todos os módulos comunicam-se por eventos.

Exemplos:

- Corrida Criada
- Corrida Aceita
- Corrida Finalizada
- Pagamento Recebido
- Motorista Aprovado

---

## 18. OBSERVABILIDADE

Monitoramento obrigatório:

- Logs
- Métricas
- Alertas
- Performance
- Erros

---

## 19. BACKUPS

Obrigatórios:

- Diário
- Semanal
- Mensal

---

## 20. PREPARAÇÃO PARA PRODUÇÃO

A arquitetura foi projetada para suportar:

- Expansão Nacional
- Franquias
- White Labels
- Marketplace
- IA
- Milhões de Corridas
