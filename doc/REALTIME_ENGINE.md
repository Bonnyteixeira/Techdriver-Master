# REALTIME_ENGINE.md

## Arquitetura Oficial do Motor de Tempo Real da TechDriver

---

## 1. OBJETIVO

O Real-Time Engine é o núcleo operacional da TechDriver.

Responsável por:

- Matching
- Despacho
- Rastreamento
- GPS
- Eventos em Tempo Real
- Atualização de Dashboards
- Notificações
- Alarmes Sonoros
- Monitoramento Operacional

---

## 2. COMPONENTES DO REAL-TIME ENGINE

A arquitetura é composta por:

- Matching Engine
- Dispatch Engine
- Tracking Engine
- Notification Engine
- Sound Alert Engine
- Live Operations Engine
- WebSocket Gateway
- Event Processing Engine

---

## 3. MATCHING ENGINE

**Objetivo**

Encontrar os motoristas elegíveis para uma corrida.

**Entrada**

Recebe:

- Origem
- Destino
- Categoria
- Serviços Personalizados
- Geofence
- Tarifa
- Configuração de Despacho

**Processamento**

Avalia:

- Distância
- Disponibilidade
- Categoria
- Veículo
- Serviços Compatíveis
- Histórico
- Regras da Franquia
- Prioridade

**Saída**

Retorna:

- Lista de Motoristas Elegíveis

---

## 4. FILTROS DO MATCHING

**Disponibilidade**

Motorista: Online — obrigatório.

**Categoria**

Exemplo: Corrida Black → somente Motoristas Black

**Veículo**

Exemplo: SUV → somente veículos SUV

**Serviços Personalizados**

Exemplo: Pet, Wi-Fi, Bagagem Extra — somente motoristas compatíveis.

**Geofence**

Motorista deve estar dentro da área permitida.

---

## 5. DISPATCH ENGINE

**Objetivo**

Enviar a corrida para os motoristas elegíveis.

**Modelos Suportados**

**Mais Próximo**

Envia para: motorista mais próximo

**Rodízio**

Envia seguindo ordem configurada.

**Motorista Específico**

Corrida enviada diretamente.

**Leilão**

Modelo: Aceitou Primeiro

Todos recebem simultaneamente. Primeiro que aceitar recebe a corrida.

**Prioridade**

Prioriza:

- Motoristas VIP
- Motoristas Preferenciais

**Híbrido**

Combinação de regras.

---

## 6. CONFIGURAÇÃO POR CATEGORIA

Cada categoria pode possuir modelo de despacho próprio.

Exemplo:

- Comum → Leilão
- Executivo → Mais Próximo
- Black → Prioridade

---

## 7. TRACKING ENGINE

**Objetivo**

Monitorar localização em tempo real.

Responsável por:

- Motoristas
- Passageiros
- Corridas

**Frequência**

Configurável. Exemplo:

- 5 segundos
- 10 segundos
- 15 segundos

**Dados Coletados**

- Latitude
- Longitude
- Velocidade
- Direção
- Precisão GPS
- Timestamp

---

## 8. LIVE OPERATIONS ENGINE

Responsável por:

- Central Operação Live
- Mapas
- Monitoramento

Atualiza:

- Motoristas Online
- Corridas Ativas
- Regiões
- Eventos

---

## 9. WEBSOCKET GATEWAY

**Objetivo**

Comunicação instantânea.

Tecnologias:

- WebSocket
- Socket.IO

**Eventos — Motorista**

- driver.connected
- driver.disconnected
- driver.location.updated

**Eventos — Passageiro**

- passenger.connected
- passenger.disconnected

**Eventos — Corridas**

- ride.created
- ride.accepted
- ride.started
- ride.finished
- ride.cancelled

---

## 10. NOTIFICATION ENGINE

**Objetivo**

Entregar mensagens em tempo real.

**Canais**

- Push
- SMS
- WhatsApp
- E-mail
- Painel Web

**Eventos**

- Nova Corrida
- Pagamento
- Promoções
- Marketplace
- Suporte

---

## 11. SOUND ALERT ENGINE

**Objetivo**

Garantir que o motorista perceba novas corridas.

**Alarmes Sonoros**

- Nova Corrida — som configurável
- Corrida Premium — som exclusivo
- Corrida Corporativa — som exclusivo
- Corrida Agendada — som exclusivo

**Configurações do Motorista**

- Ativar
- Desativar
- Ajustar Volume
- Escolher Som

**Configuração da Franquia**

- Som Padrão
- Tempo de Repetição
- Volume Mínimo

---

## 12. TIMER DE ACEITAÇÃO

Cada corrida possui tempo máximo de aceite.

Exemplo:

- 15 segundos
- 20 segundos
- 30 segundos

Ao expirar:

- Próximo Motorista
- Nova Rodada
- Cancelamento

---

## 13. GEOLOCALIZAÇÃO

**Precisão Mínima**

Configurável. Exemplo:

- 50 metros
- 100 metros
- 200 metros

---

## 14. MAPA DE CALOR

Consome dados do Tracking Engine.

Atualiza:

- Demanda
- Oferta
- Regiões Quentes
- Regiões Frias

---

## 15. CENTRAL OPERAÇÃO LIVE

Atualizações: Tempo Real

Mostra:

- Motoristas
- Passageiros
- Corridas
- Incidentes
- Alertas

---

## 16. CERCAS GEOGRÁFICAS

Integração direta.

Eventos:

- Entrou na Cerca
- Saiu da Cerca
- Bloqueio
- Permissão

---

## 17. ANALYTICS

Consome:

- Eventos
- GPS
- Despacho
- Tracking

---

## 18. IA & INSIGHTS

Consome:

- Tempo Médio
- Aceitação
- Cancelamento
- Regiões
- Demanda

Gera:

- Previsões
- Alertas
- Recomendações

---

## 19. LOGS

Todos os eventos devem ser registrados.

Campos:

- Evento
- Usuário
- Tenant
- IP
- Timestamp
- Payload

---

## 20. SEGURANÇA

Todo tráfego deve utilizar:

- HTTPS
- WSS
- JWT
- Tenant Validation

---

## 21. ESCALABILIDADE

O Real-Time Engine deve suportar:

- Milhares de Motoristas Online
- Milhares de Corridas Simultâneas
- Centenas de Franquias
- Múltiplos White Labels

---

## 22. REGRA OFICIAL

Nenhum módulo poderá atualizar informações operacionais críticas utilizando atualização manual.

Toda informação operacional deve ser distribuída através do:

- Real-Time Engine
