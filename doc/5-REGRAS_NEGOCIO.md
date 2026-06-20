# 📜 REGRAS_NEGOCIO.md

# Regras de Negócio - TechDriver

Versão: 2.0

Status: Oficial — atualizado com implementação real

---

# Objetivo

Este documento define todas as regras de negócio obrigatórias da plataforma TechDriver.

Nenhuma funcionalidade poderá ser desenvolvida contrariando as regras aqui descritas.

---

# RN-001 — Arquitetura Multi-Tenant

A plataforma deverá operar em arquitetura SaaS Multi-Tenant.

Cada operação deverá possuir:

* Usuários próprios
* Motoristas próprios
* Passageiros próprios
* Corridas próprias
* Financeiro próprio
* Configurações próprias

---

# RN-002 — Isolamento de Dados

Nenhuma operação poderá acessar dados de outra operação.

Exemplos:

* Franquia A não acessa dados da Franquia B.
* White Label A não acessa dados da White Label B.
* Operações próprias não acessam dados de terceiros.

---

# RN-003 — Cidade como Identificador Operacional

O usuário visualizará apenas cidades disponíveis.

Exemplo:

```text
Catanduva/SP
Araraquara/SP
Ribeirão Preto/SP
```

O usuário nunca visualizará:

* Tenant
* Franquia
* White Label

Esses conceitos são internos.

---

# RN-004 — Criação Automática de Cidade

Ao cadastrar uma nova operação:

* Própria
* Franquia
* White Label

O sistema deverá criar automaticamente:

* Tenant
* Cidade
* Configurações padrão
* Administrador inicial

---

# RN-005 — Aplicativo Unificado

A plataforma possuirá apenas um aplicativo.

Compatível com:

* Android
* iOS

---

# RN-006 — Multi Perfil

O mesmo e-mail (mesmo `user_id`) poderá estar associado a:

* Um registro na tabela `passageiros`
* Um registro na tabela `motoristas`

Ambos apontando para o mesmo usuário. O `role` na tabela `users` é único (ex.: `DRIVER`), mas as entidades separadas permitem que o usuário acumule histórico nos dois modos.

---

# RN-007 — Alternância de Perfil

O app mobile alterna entre **Modo Passageiro** e **Modo Motorista** sem novo login.

A troca é feita no lado do cliente — o token JWT permanece o mesmo. O backend valida as entidades `passageiros` ou `motoristas` conforme o contexto da requisição.

---

# RN-008 — Cadastro de Passageiro

Campos obrigatórios:

* Nome
* CPF
* Telefone
* E-mail
* Senha

---

# RN-009 — Cadastro de Motorista

Campos obrigatórios:

* Nome
* CPF
* RG
* CNH
* Endereço
* Dados do veículo
* PIX

---

# RN-010 — Aprovação de Motorista

Nenhum motorista poderá operar sem aprovação.

Status válidos (implementados na entidade `motoristas`):

```text
PENDENTE    — recém cadastrado, aguardando análise
EM_ANALISE  — documentos em revisão
APROVADO    — aprovado, pode receber corridas
REJEITADO   — cadastro recusado
SUSPENSO    — temporariamente impedido de operar
BLOQUEADO   — impedido permanentemente
```

---

# RN-011 — Veículo Obrigatório

Todo motorista deverá possuir ao menos um veículo aprovado.

---

# RN-012 — Recebimento de Corridas

Somente motoristas:

* Aprovados
* Online
* Com veículo aprovado

poderão receber corridas.

---

# RN-013 — Solicitação de Corrida

Toda corrida deverá conter:

* Origem
* Destino

---

# RN-014 — Cálculo de Corrida

Antes da confirmação, o sistema deverá informar:

* Distância estimada
* Tempo estimado
* Valor estimado

---

# RN-015 — Distribuição de Corridas

A corrida deverá ser enviada aos motoristas mais próximos.

Critérios:

* Distância
* Disponibilidade
* Avaliação
* Regras da operação

---

# RN-016 — Rastreamento Obrigatório

Toda corrida deverá possuir rastreamento em tempo real.

---

# RN-017 — Histórico de Corridas

Nenhuma corrida poderá ser removida do histórico operacional.

---

# RN-018 — Cancelamento pelo Passageiro

O passageiro poderá cancelar corridas.

Regras de taxa de cancelamento serão configuráveis por operação.

---

# RN-019 — Cancelamento pelo Motorista

O motorista poderá cancelar corridas.

O sistema deverá registrar:

* Data
* Hora
* Motivo

---

# RN-020 — Avaliações

Após a corrida:

Passageiro avalia motorista.

Motorista avalia passageiro.

Escala:

```text
1 a 5 estrelas
```

---

# RN-021 — Bloqueio por Avaliação

Cada operação poderá configurar avaliação mínima.

Usuários abaixo do limite poderão sofrer restrições.

---

# RN-022 — Carteira Digital

Todo motorista possuirá carteira digital.

---

# RN-023 — Movimentação Financeira

Toda movimentação deverá gerar:

* Histórico
* Auditoria
* Rastreabilidade

---

# RN-024 — Solicitação de Saque

O motorista poderá solicitar saque apenas se possuir saldo disponível.

---

# RN-025 — Métodos de Pagamento

Métodos permitidos:

* PIX
* Cartão de Crédito
* Cartão de Débito

Métodos adicionais poderão ser ativados futuramente.

---

# RN-026 — Planos de Cobrança

Cada operação poderá definir:

### Comissão

Percentual sobre corridas.

---

### Diária

Valor fixo diário.

---

### Assinatura

Valor mensal recorrente.

---

### Híbrido

Combinação de modelos.

---

# RN-027 — Configuração Independente

Cada operação poderá definir:

* Tarifas
* Taxas
* Comissão
* Planos
* Promoções

Sem impactar outras operações.

---

# RN-028 — White Label

Cada White Label poderá personalizar:

* Nome
* Logotipo
* Cores
* Domínio

Sem alterar o backend principal.

---

# RN-029 — Franquias

Cada franquia possuirá:

* Administradores próprios
* Motoristas próprios
* Passageiros próprios
* Relatórios próprios

---

# RN-030 — Operações Próprias

Operações próprias seguem as mesmas regras das franquias.

---

# RN-031 — Painel Administrativo Local

Administradores locais poderão:

* Aprovar motoristas
* Gerenciar usuários
* Configurar tarifas
* Gerenciar promoções
* Visualizar relatórios

---

# RN-032 — Painel Master

A TechDriver possuirá acesso global.

Poderá:

* Criar tenants
* Criar franquias
* Criar White Labels
* Bloquear operações
* Consultar auditorias

---

# RN-033 — Auditoria Obrigatória

O sistema deverá registrar:

* Logins
* Alterações cadastrais
* Corridas
* Pagamentos
* Configurações

---

# RN-034 — LGPD

O sistema deverá atender integralmente à legislação aplicável de proteção de dados.

---

# RN-035 — Exclusão de Dados

Dados críticos não poderão ser removidos fisicamente.

Estratégia:

```text
Soft Delete
```

---

# RN-036 — Notificações

O sistema deverá enviar notificações para:

* Corridas
* Pagamentos
* Aprovações
* Promoções
* Alertas operacionais

---

# RN-037 — Disponibilidade

Motoristas poderão definir:

```text
ONLINE
OFFLINE
OCUPADO
```

---

# RN-038 — Geolocalização

A localização deverá ser atualizada periodicamente enquanto o motorista estiver online.

---

# RN-039 — Expansão de Cidade

Uma nova cidade poderá ser ativada apenas por:

* TechDriver
* Franqueado autorizado
* Operador White Label autorizado

---

# RN-040 — Inteligência Artificial

Recursos futuros:

* Precificação dinâmica
* Detecção de fraude
* Previsão de demanda
* Relatórios inteligentes

---

# RN-041 — Escalabilidade

A plataforma deverá suportar:

* Milhões de usuários
* Milhares de motoristas simultâneos
* Centenas de cidades
* Centenas de operações

---

# RN-042 — Backups

Backups obrigatórios:

* Diário
* Semanal
* Mensal

---

# RN-043 — Segurança

Obrigatório:

* JWT
* HTTPS
* Criptografia
* Controle de acesso
* Auditoria

---

# RN-044 — Proibição de Compartilhamento de Dados

Dados de passageiros, motoristas e corridas nunca poderão ser compartilhados entre operações.

---

# RN-045 — Objetivo Estratégico

Toda funcionalidade futura deverá respeitar o propósito principal do TechDriver:

> Ser a maior plataforma de mobilidade urbana baseada em franquias, operações próprias e licenciamento White Label da América Latina, operando através de uma infraestrutura tecnológica única, escalável, segura e multi-tenant.
