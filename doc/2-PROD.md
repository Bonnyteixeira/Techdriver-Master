# 📋 PRD.md

# TechDriver – Product Requirements Document

Versão: 2.0

Status: Em Desenvolvimento — backend e Painel Master implementados, aplicativo mobile planejado (implementação não iniciada)

---

# 1. Visão do Produto

O TechDriver é uma plataforma de mobilidade urbana desenvolvida para conectar passageiros e motoristas através de um ecossistema tecnológico moderno, escalável e preparado para operação nacional e internacional.

O sistema foi concebido para operar simultaneamente através de:

* Unidades próprias
* Franquias
* Operações White Label

utilizando uma arquitetura SaaS Multi-Tenant.

---

# 2. Objetivo do Produto

Criar uma plataforma de mobilidade urbana altamente escalável, permitindo que empreendedores e empresas possam operar serviços de transporte utilizando uma infraestrutura centralizada, segura e configurável.

---

# 3. Problema que o Produto Resolve

Atualmente, empreendedores que desejam atuar no setor de mobilidade urbana enfrentam:

* Alto custo de desenvolvimento
* Dependência de grandes plataformas
* Falta de controle operacional
* Ausência de personalização
* Limitações de expansão

O TechDriver resolve esse problema fornecendo uma plataforma pronta para operação.

---

# 4. Público-Alvo

## Passageiros

Usuários que desejam solicitar transporte urbano.

---

## Motoristas

Profissionais interessados em gerar renda utilizando a plataforma.

---

## Franqueados

Empreendedores que desejam operar uma unidade regional.

---

## Empresas

Organizações interessadas em adquirir uma solução White Label.

---

# 5. Estrutura Organizacional

## Nível 1 — TechDriver Holding

Responsável por:

* Gestão global
* Gestão financeira
* Gestão de franquias
* Gestão White Label
* Expansão da rede

---

## Nível 2 — Operações

Podem ser:

* Unidade própria
* Franquia
* White Label

---

## Nível 3 — Usuários

* Passageiros
* Motoristas

---

# 6. Aplicativo Unificado

A plataforma deverá possuir apenas um aplicativo.

Compatível com:

* Android
* iOS

---

# 7. Fluxo Inicial do Aplicativo

## Etapa 1

Selecionar, País, Estado e cidade de operação.

Exemplo:

* Catanduva/SP
* Ribeirão Preto/SP
* Araraquara/SP

O usuário nunca visualizará:

* Tenant
* Franquia
* White Label

Esses conceitos são internos ao sistema.

---

## Etapa 2

Escolha do perfil:

* Passageiro
* Motorista

---

## Etapa 3

Cadastro

---

# 8. Perfis de Usuário (Roles)

## Passageiro (PASSENGER)

* Solicitar corridas
* Agendar corridas
* Avaliar motoristas
* Visualizar histórico

---

## Motorista (DRIVER)

* Receber e aceitar corridas
* Gerenciar ganhos e carteira digital
* Solicitar saques

---

## Gerente da Operação (MANAGER)

* Gestão operacional do tenant

---

## Administrador do Tenant (TENANT_ADMIN)

* Administração completa da própria operação/franquia/white-label

---

## Franqueado (FRANCHISEE)

* Acesso ao portal do franqueado: dashboard, financeiro e royalties da própria franquia

---

## Administradores Globais (sem tenant_id)

| Role | Acesso |
|---|---|
| MASTER_ADMIN | Total — sem restrições |
| SUPER_ADMIN | Total com restrições configuráveis |
| FINANCIAL_ADMIN | Módulos financeiros globais |
| SUPPORT_ADMIN | Operacional e suporte |
| AUDITOR_ADMIN | Somente leitura e auditoria |

---

# 9. Cadastro de Passageiro

Campos obrigatórios:

* Nome
* CPF
* Telefone
* E-mail
* Senha

---

# 10. Cadastro de Motorista

Campos obrigatórios:

* Nome
* CPF
* RG
* CNH
* Dados do veículo
* Endereço
* Telefone
* E-mail
* PIX

---

# 11. Aprovação de Motoristas

Status possíveis:

* Pendente
* Em análise
* Aprovado
* Rejeitado
* Suspenso
* Bloqueado

Somente motoristas aprovados podem operar.

---

# 12. Corridas

## Solicitação

Passageiro informa:

* Origem
* Destino

---

## Cálculo

Sistema calcula:

* Distância
* Tempo estimado
* Valor estimado

---

## Aceitação

Motoristas próximos recebem a solicitação.

---

## Execução

Corrida é iniciada.

---

## Finalização

Corrida é encerrada.

---

# 13. Avaliações

Passageiros avaliam motoristas.

Motoristas avaliam passageiros.

Escala:

* 1 estrela
* 2 estrelas
* 3 estrelas
* 4 estrelas
* 5 estrelas

---

# 14. Modelos de Monetização

Cada operação poderá definir seu modelo.

---

## Modelo 1

Comissão por corrida.

---

## Modelo 2

Taxa diária.

---

## Modelo 3

Assinatura mensal.

---

## Modelo 4

Modelo híbrido.

---

# 15. Carteira Digital

O sistema deverá possuir carteira digital.

Funções:

* Recebimentos
* Comissões
* Saques
* Extratos

---

# 16. Pagamentos

Métodos suportados:

* PIX
* Cartão de Crédito
* Cartão de Débito

---

# 17. Painel Administrativo Local

Módulos:

* Dashboard
* Motoristas
* Passageiros
* Corridas
* Financeiro
* Relatórios
* Configurações

---

# 18. Painel Master

Módulos:

* Dashboard Global
* Operações
* Franquias
* White Labels
* Financeiro Global
* Auditoria
* Relatórios

---

# 19. Gestão de Cidades

Cada cidade pertence a uma operação.

Tipos:

* Própria
* Franquia
* White Label

Ao cadastrar uma nova operação:

* Cidade é criada automaticamente
* Disponibilizada automaticamente no aplicativo

---

# 20. Regras de Negócio

## RN-001

Usuários nunca visualizarão conceitos internos como Tenant ou Franquia.

---

## RN-002

Toda cidade deve pertencer a uma operação ativa.

---

## RN-003

Motoristas não aprovados não podem receber corridas.

---

## RN-004

Cada corrida deve possuir rastreamento completo.

---

## RN-005

Toda movimentação financeira deve ser auditável.

---

## RN-006

Operações não compartilham dados.

---

## RN-007

Cada operação possui configurações independentes.

---

# 21. White Label

Deve permitir:

* Nome personalizado
* Logotipo personalizado
* Cores personalizadas
* Domínio personalizado

Sem alterar o backend principal.

---

# 22. Franquias

Cada franquia possuirá:

* Cidade
* Administradores
* Motoristas
* Passageiros
* Financeiro próprio

---

# 23. Segurança

Obrigatório:

* JWT
* Refresh Token
* Criptografia
* Logs de auditoria
* LGPD

---

# 24. Escalabilidade

O sistema deve suportar:

* Milhões de usuários
* Milhares de motoristas
* Centenas de operações
* Centenas de cidades

---

# 25. Inteligência Artificial

Recursos planejados:

* Precificação dinâmica
* Previsão de demanda
* Relatórios inteligentes
* Detecção de fraudes

---

# 26. Objetivo Final

Transformar o TechDriver na principal plataforma de mobilidade urbana baseada em franquias e licenciamento White Label da América Latina, oferecendo uma infraestrutura tecnológica moderna, escalável e preparada para expansão global.
