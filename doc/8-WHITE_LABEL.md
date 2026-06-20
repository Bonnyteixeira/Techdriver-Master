# 🎨 WHITE_LABEL.md

# Sistema White Label TechDriver

Versão: 1.0

Status: Oficial

---

# Visão Geral

O módulo White Label permite que empresas, cooperativas, associações, grupos empresariais e operadores de mobilidade urbana utilizem toda a infraestrutura tecnológica do TechDriver operando sob sua própria marca.

O cliente White Label utiliza:

* Aplicativo
* Painel Administrativo
* Backend
* Infraestrutura
* Sistema Financeiro
* Geolocalização

Tudo fornecido pelo TechDriver.

Para o usuário final, a marca TechDriver pode ficar totalmente invisível.

---

# Objetivos

* Expandir receita recorrente
* Acelerar expansão nacional
* Atender empresas privadas
* Atender cooperativas
* Atender associações de motoristas
* Atender prefeituras e projetos de mobilidade

---

# Conceito White Label

O cliente contrata a plataforma e opera utilizando sua própria identidade visual.

Exemplo:

```text
TechDriver (Infraestrutura)

↓
Move Brasil
↓
Move Catanduva
↓
City Driver
↓
Go Urban
```

Todos utilizando o mesmo backend.

---

# Estrutura Operacional

```text
TechDriver Holding
        │
        ├── White Label A
        ├── White Label B
        ├── White Label C
        └── White Label N
```

Cada White Label funciona como um Tenant independente.

---

# Processo de Criação

A criação será realizada exclusivamente através do Painel Master.

Ao criar um novo White Label o sistema deverá:

---

## Criar Tenant

Ambiente isolado.

---

## Criar Cidade Inicial

Cidade principal da operação.

---

## Criar Administrador Principal

Responsável pelo ambiente.

---

## Criar Configurações Iniciais

Parâmetros padrão.

---

## Criar Identidade Visual

Configurações da marca.

---

# Dados Obrigatórios

```text
Razão Social
Nome Fantasia
CNPJ
Responsável
Telefone
E-mail
Cidade Principal
Estado
País
```

---

# Status do White Label

Controlado pelo campo `status` da entidade `Tenant` (mesmo enum usado pelas franquias):

```text
PENDENTE    — recém provisionado, aguardando aprovação
EM_ANALISE  — documentação em revisão
ATIVO       — operando normalmente
SUSPENSO    — suspenso temporariamente (motivo em suspension_reason)
BLOQUEADO   — bloqueado por descumprimento contratual
ENCERRADO   — encerrado (dados históricos preservados)
```

---

# Personalização de Marca

Cada White Label poderá definir:

---

## Nome Comercial

Exemplo:

```text
Move Brasil
```

---

## Logotipo

Upload realizado pelo administrador.

Formatos:

```text
PNG
SVG
WEBP
```

---

## Ícone do Aplicativo

Personalizado.

---

## Splash Screen

Tela inicial personalizada.

---

## Cores e Tipografia

Campos implementados na entidade `Tenant` e gerenciados pelo módulo `branding` (`/api/v1/branding`):

```text
primaryColor    — cor primária (default: #0055FF)
secondaryColor  — cor secundária (default: #111111)
accentColor     — cor de destaque
fontFamily      — família tipográfica (default: Inter)
```

---

## Identidade Visual Completa

```text
appName    — nome do aplicativo
logoUrl    — URL do logotipo
iconUrl    — URL do ícone do app
splashUrl  — URL da splash screen
```

---

# Personalização Operacional

Cada White Label poderá configurar:

---

## Tarifação

* Valor inicial
* Valor por km
* Valor por minuto
* Tarifa mínima

---

## Raio de Atendimento

Configurável.

---

## Categorias de Serviço

Exemplos:

```text
Econômico
Executivo
Premium
Mototáxi
Entrega
```

---

# Modelos Financeiros

O operador White Label poderá escolher:

---

## Comissão

Percentual por corrida.

---

## Diária

Taxa diária.

---

## Assinatura

Plano recorrente.

---

## Híbrido

Combinação de modelos.

---

# Gestão de Motoristas

O operador poderá:

* Aprovar motoristas
* Suspender motoristas
* Bloquear motoristas
* Solicitar documentos

---

# Gestão de Passageiros

Poderá:

* Consultar usuários
* Bloquear usuários
* Gerenciar suporte

---

# Gestão de Corridas

Poderá:

* Visualizar corridas
* Monitorar operações
* Consultar mapas
* Gerar relatórios

---

# Painel Administrativo White Label

Módulos disponíveis:

```text
Dashboard
Motoristas
Passageiros
Corridas
Financeiro
Promoções
Relatórios
Configurações
```

---

# Aplicativo White Label

O aplicativo deverá carregar automaticamente:

* Nome da marca
* Logo
* Cores
* Configurações

Com base na operação selecionada.

---

# Estratégia de Aplicativo

O projeto deverá suportar dois cenários.

---

## Cenário 1

Aplicativo único TechDriver.

O usuário seleciona a cidade.

O sistema carrega a identidade visual correspondente.

---

## Cenário 2

Aplicativo dedicado.

O cliente White Label poderá publicar seu próprio aplicativo.

Exemplo:

```text
Move Brasil App
```

Utilizando o mesmo backend.

---

# Domínio Personalizado

Cada White Label poderá utilizar:

```text
app.movebrasil.com.br
painel.movebrasil.com.br
```

---

# E-mails Personalizados

Exemplo:

```text
suporte@movebrasil.com.br
```

---

# Notificações Personalizadas

Mensagens exibidas com a marca do operador.

---

# Relatórios

Cada White Label possuirá:

* Relatórios financeiros
* Relatórios operacionais
* Relatórios de crescimento
* Indicadores de desempenho

---

# Auditoria

Todas as ações deverão ser registradas.

Exemplos:

* Alteração de tarifas
* Aprovação de motoristas
* Alteração de identidade visual
* Movimentações financeiras

---

# Limitações do White Label

O operador NÃO poderá:

* Criar novos tenants
* Acessar outros White Labels
* Acessar franquias
* Acessar o Painel Master
* Alterar código-fonte

---

# Segurança

Cada White Label possuirá:

* Dados isolados
* Usuários isolados
* Configurações isoladas

---

# Cobrança do White Label

A TechDriver poderá monetizar através de:

---

## Licença Mensal

Valor fixo.

---

## Comissão sobre Corridas

Percentual sobre faturamento.

---

## Royalties

Percentual sobre receita.

---

## Modelo Híbrido

Combinação dos formatos.

---

# SLA

O sistema deverá suportar:

* Alta disponibilidade
* Monitoramento contínuo
* Backups automáticos
* Recuperação de desastres

---

# Regras de Negócio

## RN-WL-001

Todo White Label deve possuir um tenant exclusivo.

---

## RN-WL-002

Nenhum White Label pode acessar dados de outro White Label.

---

## RN-WL-003

Toda personalização deve ocorrer sem alteração da arquitetura principal.

---

## RN-WL-004

Toda operação financeira deve ser auditável.

---

## RN-WL-005

Toda alteração visual deve ser versionada.

---

## RN-WL-006

A TechDriver poderá suspender qualquer White Label por questões contratuais ou operacionais.

---

## RN-WL-007

O encerramento de um White Label não remove seus dados históricos.

---

# Escalabilidade

A arquitetura deverá suportar:

* Centenas de White Labels
* Milhares de cidades
* Milhões de usuários

Sem necessidade de reestruturação.

---

# Diferencial Estratégico

O módulo White Label transforma o TechDriver em uma plataforma de tecnologia para mobilidade urbana, permitindo que empresas criem suas próprias operações sem necessidade de desenvolver aplicativos, painéis administrativos ou infraestrutura própria.

---

# Objetivo Final

Permitir que qualquer empresa, cooperativa, associação ou empreendedor opere uma plataforma completa de mobilidade urbana utilizando sua própria marca, enquanto toda a infraestrutura tecnológica permanece centralizada e gerenciada pelo ecossistema TechDriver.
