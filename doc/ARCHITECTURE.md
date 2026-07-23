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

Responsável pelo envio das corridas.

Modelos suportados:

- Mais Próximo
- Rodízio
- Motorista Específico
- Leilão
- Prioridade
- Híbrido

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
