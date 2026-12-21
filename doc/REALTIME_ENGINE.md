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

Exemplo: Pet, Wi-Fi, Bagagem Extra — somente motoristas que aceitaram **todos** os serviços pedidos (cadastro ou "Meus serviços" no app).

**Geofence**

Motorista deve estar dentro da área permitida.

---

## 5. DISPATCH ENGINE

**Objetivo**

Enviar a corrida para os motoristas elegíveis.

**Modelos implementados** (`backend/src/dispatch`, ADR-0008)

**Leilão — `OFERTA_ABERTA` (padrão)**

Modelo: Aceitou Primeiro. Até `maxMotoristas` (padrão 10) elegíveis mais próximos recebem ao mesmo tempo; o primeiro aceite vence (UPDATE condicional no Postgres, sem trava em Redis).

**Mais Próximo — `PROXIMIDADE`**

Um motorista por vez, do mais próximo ao mais distante.

**Rodízio — `FILA_ROTATIVA`**

Um por vez, pelo critério configurado: mais tempo sem corrida (padrão), menos corridas no dia, ordem de entrada ou aleatório.

**Híbrido — `INTELIGENTE`**

Um por vez, pela pontuação 0,6 × proximidade + 0,4 × nota.

**Não existem** (decisão F4-03): Motorista Específico, Favorito, VIP e Prioridade por nível. `FAVORITO`/`ESPECIFICO` ainda são aceitos na configuração, mas o motor convoca pelo método de fallback (`aposTempoEsgotado`) ou por Proximidade e registra o `algoritmoAplicado` real (`doc/BUSINESS_RULES.md` §9 e §32).

**Ciclo da busca (RN-053).** Começa quando a corrida entra em `BUSCANDO_MOTORISTA` (depois do pagamento garantido e da aprovação operacional). Cada corrida tem um job próprio de follow-up (BullMQ) que expande o raio — padrão 3 km, +1 km a cada 10 s, até 10 km — e convoca a próxima onda. Quem recusou ou deixou a oferta vencer não é reconvocado; com "Reencaminhar corridas recusadas" a recusa passa a corrida na hora ao próximo. Fim da janela sem aceite: `CANCELADA` com `MOTORISTA_NAO_ENCONTRADO` e estorno.

**Proximidade no banco (D9).** O filtro de raio roda no Postgres com índice GIST — hoje pelo fallback `cube` + `earthdistance`, porque a imagem não tem PostGIS (B-06); a troca para `ST_DWithin` fica atrás da interface `BuscaProximidade` (`doc/ARCHITECTURE.md` §4.1).

---

## 6. CONFIGURAÇÃO POR CATEGORIA

Cada categoria pode possuir método de despacho e raio próprios (Central de Despacho › Regras por Categoria); sem regra da categoria vale o método geral da franquia.

Exemplo:

- Comum → `OFERTA_ABERTA`
- Executivo → `PROXIMIDADE`
- Black → `INTELIGENTE`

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

**Implementação.** O app do motorista online envia a posição por `POST /tracking/location` — também em segundo plano (TaskManager com foreground service, RN-072). O servidor grava em `tracking_locations` (`ride_id` só quando a corrida é do motorista do JWT; ping sem corrida é associado à corrida ao vivo dele), repassa ao passageiro por WS `driver.location` na sala da corrida (P0-18) e marca a zona de chegada (100 m) do embarque e das paradas (`driver.near_pickup`/`driver.near_stop`, RN-059). Essa trilha é a fonte da distância do fechamento (RN-042). "Online" para o despacho = ping nos últimos 5 min.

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

Implementação: `backend/src/events/events.gateway.ts` (Socket.IO, JWT no handshake, salas `user:<id>`, `tenant:<id>`, `tenant:<id>:ops` e `ride:<id>`). O WS só avisa — toda mudança de estado é REST.

**Eventos reais** (catálogo completo e salas em `doc/EVENTS.md` §1.1):

- Motorista: `ride.offer` (convocação), `driver.near_pickup`, `driver.near_stop`, `RIDE_FINISHING`, `ride.cancelled`, `driver.diaria.confirmada`
- Passageiro: `ride.accepted`, `driver.location`, `ride.pin_regenerated`, `ride.redispatched`, `ride.cancelled`, `ride.payment.updated`
- Os dois: `ride.chat`, `notification.new`, `urban.updated`
- Painel (sala `:ops`): linha do tempo da corrida em `ride_events` (`RIDE_ACCEPTED`, `DRIVER_EN_ROUTE`, `DRIVER_ARRIVED`, `RIDE_STARTED`, `RIDE_COMPLETED`, `RIDE_CANCELLED`, `DISPATCH_WAVE_EXPANDED`, `PAYMENT_CONFIRMED`…), `sos.*`, `cadastro.novo`

Não existem: `driver.connected`/`disconnected`, `passenger.connected`/`disconnected`, `ride.created`, `ride.started`, `ride.finished`. Os handlers cliente→servidor `ride.request`, `ride.accept`, `ride.arrived`, `ride.complete`, `ride.cancel` e `driver.location.update` são legados, sem consumidor nos apps (só espelham na sala).

**Reconexão (RN-073).** Ao reconectar, o app volta às salas `ride:<id>` das corridas acompanhadas e a corrida ativa é reaberta pela consulta ao servidor.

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

Cada **oferta** possui tempo máximo de aceite (`tempoAceiteSeg`, padrão 15 s), contado por motorista convocado (RN-053).

Exemplo:

- 15 segundos
- 20 segundos
- 30 segundos

Ao expirar:

- Próximo Motorista (a oferta vencida sai da lista do motorista; aceite fora do prazo → 409 `OFFER_EXPIRED`)
- Nova Rodada (expansão do raio pelo job de follow-up)
- Cancelamento (`MOTORISTA_NAO_ENCONTRADO` quando a janela inteira acaba sem aceite)

Com o app em segundo plano a oferta toca como notificação de prioridade máxima repetida até abrir o app ou expirar (RN-072).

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
