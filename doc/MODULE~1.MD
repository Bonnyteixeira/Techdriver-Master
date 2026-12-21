# MODULE_INTERACTIONS.md

## Mapa Oficial de Integração Entre Módulos da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define como todos os módulos da plataforma TechDriver se comunicam entre si.

Seu objetivo é garantir:

- Consistência
- Escalabilidade
- Integração
- Automação
- Rastreabilidade

---

## 2. PRINCÍPIO FUNDAMENTAL

Nenhum módulo opera isoladamente.

Toda ação realizada dentro do sistema deve produzir:

- Evento
- Registro
- Auditoria
- Atualização de Analytics
- Atualização de Dashboards

---

## 3. DASHBOARD CORPORATIVO

Consome informações de:

- Franquias
- Motoristas
- Passageiros
- Veículos
- Corridas
- Financeiro
- Marketplace
- Corporativo
- Analytics

Atualização: Tempo Real

---

## 4. FRANQUIAS

Ao criar uma franquia, dispara eventos para:

- Usuários
- Permissões
- Categorias
- Tarifas
- Serviços Personalizados
- Pagamentos
- Marketplace
- Corporativo
- Analytics

Também define:

- Modelo Operacional
- Módulos Liberados
- Integrações
- Gateways

---

## 5. CATEGORIAS

Afetam:

- Corridas
- Despacho
- Tarifas
- Analytics
- Financeiro

Toda alteração em categoria deve atualizar:

- Simulador de Preço
- Motoristas Elegíveis
- Matching

---

## 6. MOTORISTAS

Conectado com:

- Veículos
- Corridas
- Financeiro
- Analytics
- Central Operação Live
- Segurança

Ao aprovar motorista:

- Libera acesso
- Ativa despacho
- Atualiza indicadores

---

## 7. PASSAGEIROS

Conectado com:

- Corridas
- Pagamentos
- Promoções
- Marketplace
- Analytics

---

## 8. VEÍCULOS

Conectado com:

- Motoristas
- Categorias
- Corridas
- Despacho

Veículo aprovado: libera corridas

---

## 9. CORRIDAS

É o módulo central da operação.

Conecta:

- Motoristas
- Passageiros
- Veículos
- Despacho
- Tarifas
- Pagamentos
- Financeiro
- Analytics
- IA

Eventos:

- Criada
- Aceita
- Iniciada
- Finalizada
- Cancelada

---

## 10. TARIFAS DINÂMICAS

Afetam:

- Corridas
- Financeiro
- Analytics

Calculadas em: Tempo Real

---

## 11. MAPA DE CALOR

Consome:

- Corridas
- Motoristas
- Passageiros

Fornece dados para:

- Analytics
- IA
- Expansão

---

## 12. CERCAS GEOGRÁFICAS

Afetam:

- Despacho
- Serviços
- Marketplace
- Corporativo

---

## 13. CENTRAL DE DESPACHO

Recebe: Nova Corrida

Consulta:

- Motoristas
- Categorias
- Veículos
- Geofence

Dispara:

- Notificações
- Alarmes Sonoros
- Operação Live

---

## 14. CENTRAL OPERAÇÃO LIVE

Consome:

- Tracking
- Corridas
- Motoristas
- Passageiros

Atualização: Tempo Real

---

## 15. CENTRAL DE NOTIFICAÇÕES

Recebe eventos de: Todos os módulos

Canais:

- Push
- Email
- SMS
- WhatsApp

---

## 16. FINANCEIRO

Recebe dados de:

- Corridas
- Serviços Personalizados
- Marketplace
- Corporativo
- Pagamentos

Atualiza:

- Controladoria
- Analytics
- IA

---

## 17. PAGAMENTOS

Conectado com:

- Corridas
- Financeiro
- Gateways
- Marketplace
- Corporativo

Eventos:

- Pagamento
- Estorno
- Falha
- Chargeback

---

## 18. CONTROLADORIA

Consome:

- Financeiro
- Pagamentos
- Marketplace
- Corporativo

Gera:

- DRE
- Fluxo de Caixa
- Indicadores

---

## 19. CONTABILIDADE

Consome:

- Controladoria
- Financeiro
- Pagamentos

---

## 20. RECURSOS HUMANOS

Conectado com:

- Usuários
- Permissões
- Auditoria

---

## 21. ANALYTICS

Consome dados de: Todos os módulos

Centraliza:

- KPIs
- Indicadores
- Métricas

---

## 22. IA & INSIGHTS

Consome:

- Analytics
- Corridas
- Financeiro
- Marketplace
- Corporativo

Produz:

- Previsões
- Alertas
- Anomalias
- Recomendações

---

## 23. SEGURANÇA

Monitora:

- Login
- Pagamentos
- GPS
- Fraudes
- Permissões

Pode bloquear:

- Usuários
- Motoristas
- Sessões

---

## 24. SERVIÇOS PERSONALIZADOS

Conectado com:

- Corridas (o passageiro escolhe; o despacho exige motorista que aceitou o serviço)
- Motoristas (aceite no cadastro e em "Meus serviços")
- Planos de cobrança do motorista (definem a divisão da receita)
- Notificações (aviso de novo serviço aos motoristas)
- Financeiro e Analytics

Ao ser contratado: adiciona o preço fixo do serviço ao valor da corrida

---

## 25. MARKETING & PROMOÇÕES

Conectado com:

- Passageiros
- Corridas
- Pagamentos

Pode aplicar:

- Descontos
- Cashback
- Bônus

---

## 26. CENTRAL DE SUPORTE

Recebe solicitações de:

- Motoristas
- Passageiros
- Franquias
- Empresas

Pode consultar:

- Corridas
- Pagamentos
- Usuários

---

## 27. MARKETPLACE

Conectado com:

- Pagamentos
- Financeiro
- Analytics
- Corporativo

---

## 28. CORPORATIVO

Conectado com:

- Corridas
- Pagamentos
- Financeiro
- Analytics

Permite:

- Centro de Custos
- Departamentos
- Funcionários

---

## 29. JURÍDICO & CONTRATOS

Conectado com:

- Franquias
- Motoristas
- Empresas
- RH

---

## 30. PLATAFORMA & INTEGRAÇÕES

É o módulo responsável por:

- Google Maps
- OpenStreetMap
- WhatsApp
- SMS
- Email
- Gateways
- IA

Todos os módulos dependem dele.

---

## 31. EVENT BUS OFICIAL

Toda ação relevante gera evento.

Exemplos:

- ride.created
- ride.accepted
- ride.finished
- driver.approved
- payment.approved
- payment.failed
- ticket.created
- promotion.applied

---

## 32. AUDITORIA GLOBAL

Todos os módulos obrigatoriamente registram:

- Usuário
- Tenant
- Data
- Hora
- IP
- Ação

---

## 33. ANALYTICS GLOBAL

Todos os módulos obrigatoriamente enviam dados para: Analytics

---

## 34. IA GLOBAL

Todos os módulos estratégicos alimentam: IA & Insights

---

## 35. REGRA OFICIAL

Nenhum módulo poderá ser desenvolvido sem:

- Integração com Analytics
- Integração com Auditoria
- Integração com Permissões
- Integração com Tenant
- Integração com Observabilidade
