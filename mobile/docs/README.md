<div align="center">

<img src="https://via.placeholder.com/120x120/1A1A2E/FFFFFF?text=TD" width="120" alt="TechDriver Logo" />

# TechDriver Mobile

**Mobilidade e Confiança**

[![Status](https://img.shields.io/badge/status-UI%20completa%20%7C%20dados%20mock-blue)](.)
[![PRD](https://img.shields.io/badge/PRD-v2.0%20aprovado-green)](./PRD.md)
[![Plataforma](https://img.shields.io/badge/plataforma-iOS%20%7C%20Android-blue)](.)
[![Framework](https://img.shields.io/badge/Expo-54%20%7C%20RN%200.81.5-61DAFB)](.)
[![Idiomas](https://img.shields.io/badge/idiomas-PT%20%7C%20EN%20%7C%20ES-orange)](.)

</div>

---

## Sobre o Projeto

O **TechDriver Mobile** é o aplicativo oficial da plataforma TechDriver — uma solução completa de mobilidade urbana que conecta passageiros e motoristas em um único binário, operando em modelo multi-cidade e multi-país via franquias regionais.

O app é sustentado por um backend centralizado e multi-tenant. Cada **franquia** opera em uma cidade e define sua própria configuração: documentos exigidos no cadastro de motorista, modelo de cobrança vigente, tarifas e regras locais. Essa arquitetura permite expansão global com suporte a operações White Label.

> **PRD de referência:** [`PRD.md`](./PRD.md) — versão 2.0, aprovado para desenvolvimento.

---

## Estado de Implementação (julho 2026)

| Área | Status | Detalhe |
|---|---|---|
| Onboarding | ✅ Implementado | Splash, Welcome, Country (país/estado/cidade em um único formulário), ProfileSelection. `StateScreen`/`CityScreen` existem mas estão órfãs (não navegáveis) |
| Sistema UI fullscreen | ✅ Implementado | Nav bar + status bar ocultas no Android |
| Navegação raiz | ✅ Implementado | AppNavigator, OnboardingNavigator, AuthNavigator, DriverNavigator (28 rotas), PassengerNavigator (21 rotas) + atalho de dev (`devHomeRole`) |
| Sistema de temas | ✅ Implementado | 3 temas (light/dark/gold) via Theme Engine (`shared/theme/`), persistido em AsyncStorage + `users.preferred_theme` (backend), modo automático (segue o aparelho, exceto Gold), `AparenciaScreen` acessível pelo menu de ambos os perfis |
| Internacionalização | 🟡 Construído, não conectado | `src/localization/` tem pt-BR/en-US/es-ES prontos, mas nenhuma tela usa `t()` ainda — textos hardcoded em PT |
| Auth — login/cadastro | 🟡 UI completa, integração parcial | Cadastro Passageiro (4 telas) e Motorista (6 telas, uma a mais que o PRD) enviam `POST` real para `/passengers│drivers/register`; login consulta `/auth/me` real |
| Home Passageiro / Motorista | 🟡 UI completa, dados mock | Mapa simulado (`MapRoadGrid`), toggle online/offline, menu lateral — sem integração de mapa real nem API |
| Corridas (passageiro e motorista) | 🟡 UI completa, dados mock | Fluxo de telas completo com máquina de estados local e timers simulando rede; sem WebSocket nem chamadas de API reais |
| Módulo financeiro | 🟡 UI completa, dados mock | Carteira, ganhos, saques, Pix, conta bancária — tudo com valores mockados |
| Documentos (motorista) | 🟡 UI completa, dados mock | Upload real de imagem (`expo-image-picker`), mas envio e status são simulados; dados duplicados em 3 telas diferentes |
| Push notifications | ❌ Não implementado | `expo-notifications` está instalado, mas o serviço de notificação foi removido do código; telas de notificação usam lista mockada |
| Segurança avançada | 🟡 Parcial | JWT/Secure Store/Refresh Token reais; Biometria implementada mas não chamada por nenhuma tela; Root/Jailbreak, Certificate Pinning e Device Binding **não implementados** |
| Backend/API | ❌ Não iniciado | Contrato definido em `core/api/endpoints.ts`; app usa dados mock enquanto isso |

---

## Índice

- [Funcionalidades](#funcionalidades)
- [Arquitetura e Modelo de Operação](#arquitetura-e-modelo-de-operação)
- [Perfis de Usuário](#perfis-de-usuário)
- [Fluxos Principais](#fluxos-principais)
- [Módulos do App](#módulos-do-app)
- [Segurança](#segurança)
- [Certificate Pinning e Chaves de API](#certificate-pinning-e-chaves-de-api)
- [Internacionalização](#internacionalização)
- [Restrições de Implementação](#restrições-de-implementação)
- [Critérios de Sucesso](#critérios-de-sucesso)
- [Fora do Escopo](#fora-do-escopo)
- [Estrutura de Pastas Sugerida](#estrutura-de-pastas-sugerida)
- [Como Executar](#como-executar)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Documentação Relacionada](#documentação-relacionada)

---

## Funcionalidades

### Passageiro
- Solicitação de corridas com seleção de categoria de veículo
- Pagamento via cartão, PIX ou carteira digital
- Acompanhamento em tempo real da corrida (mapa full-screen)
- Histórico de corridas e avaliações
- Carteira digital e histórico financeiro
- SOS com compartilhamento de localização
- Suporte a múltiplos idiomas e cidades

### Motorista
- Recebimento e gerenciamento de corridas
- Navegação integrada com mapa full-screen durante viagem
- Painel de ganhos com detalhamento por modelo de cobrança vigente
- Gerenciamento de documentos (incluindo reenvio pós-reprovação)
- SOS e alertas de segurança
- Notificações de mudanças operacionais da franquia

### Plataforma
- App único (passageiro + motorista no mesmo binário)
- Multi-cidade com detecção automática de localização (passageiro)
- Configuração dinâmica por franquia, sem hard-code no client
- White Label ready

---

## Arquitetura e Modelo de Operação

### Franquia como Unidade Operacional

A franquia é a entidade central do sistema. Cada franquia opera em uma cidade e é a **única fonte de verdade** para:

- Lista de documentos exigidos no cadastro do motorista
- Modelo de cobrança ativo (Comissão, Assinatura ou Híbrido)
- Taxas de cancelamento pós-match (`cancellation_fee_brl`)
- Disponibilidade do serviço na região

```
Backend (Multi-tenant)
       │
       ├── Franquia São Paulo ──► Config SP (documentos, cobrança, tarifas)
       ├── Franquia Lisboa    ──► Config Lisboa
       └── Franquia Miami     ──► Config Miami
                │
         App Mobile (único binário)
         └── Exibe apenas o que a API retorna para o contexto da franquia ativa
```

### Detecção de Cidade (Passageiro)

O passageiro **nunca** fica preso à cidade selecionada no onboarding. O app usa geolocalização para detectar automaticamente a franquia ativa:

| Situação | Comportamento |
|---|---|
| Passageiro em cidade com franquia ativa | Contexto atualizado automaticamente |
| Passageiro em cidade sem franquia | Exibe "serviço indisponível nesta região" — app não bloqueia |
| GPS indisponível | Mantém último contexto ou exibe seleção manual |

> O motorista **não** tem detecção automática. Seu vínculo de franquia é fixo, definido na aprovação do cadastro.

---

## Perfis de Usuário

O aplicativo diferencia o perfil **no onboarding**, mantendo um único binário:

```
Splash → Boas-vindas → Selecionar Cidade → [Passageiro | Motorista]
                                                    │              │
                                             Cadastro          Cadastro
                                             Simples           + Documentos
                                                │              + Aprovação
                                            Acesso         (Em análise → Aprovado)
                                           Imediato
```

---

## Fluxos Principais

> Os diagramas abaixo descrevem o fluxo de **produto** (alvo). Para o comportamento exato implementado hoje — incluindo o que roda sobre dados mockados, máquinas de estado locais e telas órfãs — ver [`FLOW.md`](./FLOW.md).

### Fluxo de Onboarding

```
Tela 01 — Splash Screen
    ↓
Tela 02 — Boas-vindas
    ↓
Tela 03 — Seleção de Localização (País → Estado → Cidade, hoje em um único formulário na CountryScreen)
    ↓
Tela 04 — Escolha de Perfil (Passageiro / Motorista)
    ↓
Cadastro específico do perfil
```

### Fluxo de Corrida — Passageiro

```
Home (mapa + busca)
    ↓
Selecionar Destino
    ↓
Escolher Forma de Pagamento   ← antes de solicitar
    ↓
Solicitar Corrida
    ↓
Buscar Motorista ─────────────────► Nenhum disponível
    ↓                                        ↓
Motorista Aceita               Exibir indisponibilidade + tentar novamente
    ↓
[MAPA FULL-SCREEN ATIVO]
    ↓
Motorista a Caminho ──► Cancelar (pré-match, sem taxa)
    ↓
Em Viagem ──► Cancelar (pós-match, exibe cancellation_fee_brl da API)
    ↓
Finalizada
    ↓
[MAPA FULL-SCREEN DESATIVO]
    ↓
Avaliação
```

### Fluxo de Corrida — Motorista

```
Home (Online/Offline)
    ↓
Receber Corrida
    ↓
Aceitar
    ↓
[MAPA FULL-SCREEN ATIVO]
    ↓
Chegar ao Local → Iniciar Corrida → Finalizar
    ↓
[MAPA FULL-SCREEN DESATIVO]
    ↓
Receber Valor
```

### Fluxo de Cadastro de Motorista

```
Selfie → Dados Pessoais → Documentos (lista dinâmica por franquia)
    → Informações Bancárias → Credenciais (senha) → Aceite Contratual → Enviar para análise

Status:
Em análise → Aprovado → Opera sob configuração da franquia
           → Reprovado → Exibe motivo por documento → Reenviar apenas reprovados
                                                     → Volta para Em análise
```

> A etapa "Credenciais" foi adicionada na implementação e ainda não está refletida no `PRD.md` (que descreve 5 etapas, sem essa).

---

## Módulos do App

### Autenticação
Login por e-mail e senha. Suporte a recuperação de senha e criação de conta.

### Home Passageiro
Mapa com localização atual, barra de busca de destino, categorias de veículo, histórico recente e indicador de cobertura.

### Home Motorista
Mapa, toggle Online/Offline, recebimento de corridas, status operacional e indicador somente leitura do modelo de cobrança vigente.

### Módulo de Corridas
Conforme fluxos da seção anterior. Mapa full-screen exclusivo durante corrida ativa (do match até finalização). SOS permanece como overlay flutuante durante todo o full-screen.

### Módulo Financeiro

| Perfil | Funcionalidades |
|---|---|
| Passageiro | Cartões, PIX, Carteira |
| Motorista | Ganhos, Extrato, Repasses, Saques + modelo de cobrança vigente (somente leitura) |

### Modelo de Cobrança do Motorista (Seção 9)

| Modelo | Descrição |
|---|---|
| Comissão | Percentual por corrida, definido pela franquia |
| Assinatura | Mensalidade fixa |
| Híbrido | Mensalidade reduzida + comissão reduzida |

O motorista **não escolhe e não altera** o modelo. O app exibe o que a API retorna. Mudanças feitas pela franquia são refletidas na próxima sincronização com notificação push ao motorista.

### Menu Passageiro
Notificações · Histórico · Carteira · Formas de Pagamento · Indicação · Favoritos · FAQ · SOS · Alterar Idioma · **Aparência** · Reclamações · Objetos Perdidos · Central da Cidade · Sobre · Excluir Conta · Sair

### Menu Motorista
Notificações · Histórico · Carteira · Pagamentos · Indicação · Informações do Veículo · Ganhos · Gerenciar Documentos · FAQ · SOS · Alterar Idioma · **Aparência** · Informações Bancárias · Reclamações · Sobre · Excluir Conta · Sair

> "Aparência" (`AparenciaScreen`) foi adicionada aos dois menus depois do PRD v2.0 — não está descrita no documento de produto.

### SOS
Disponível para ambos os perfis. Contato emergencial, compartilhamento de localização e acionamento rápido. Durante corrida ativa, um indicador de SOS permanece sempre visível na tela de corrida. Hoje é implementado inline em cada tela `SOSScreen`, sem usar o componente compartilhado `SosButton`.

### Notificações
Corridas · Pagamentos · Aprovação de cadastro/documentos · Mudança de modelo de cobrança · Promoções · Alertas de segurança — **especificado no PRD como push em tempo real, mas ainda não implementado**: as telas de notificação hoje exibem apenas uma lista mockada, e o serviço de push foi removido do código nesta fase.

---

## Segurança

Camadas exigidas pelo PRD, com status real de implementação (ver detalhe em `ARCHITECTURE.md`):

| Camada | Tecnologia / Prática | Status |
|---|---|---|
| Autenticação | JWT + Refresh Token | ✅ Implementado |
| Armazenamento local | Expo Secure Store | ✅ Implementado |
| Acesso biométrico | Biometria nativa (Face ID / Impressão Digital) | 🟡 Implementado, não integrado a nenhuma tela |
| Dispositivo | Device Binding + Proteção Root/Jailbreak | ❌ Não implementado (`isRooted()` sempre `false`) |
| Transporte | TLS 1.3 + Certificate Pinning | 🟡 Infraestrutura de pinning implementada (Android: `network_security_config.xml`; iOS: `NSAppTransportSecurity.NSPinnedDomains` via `app.config.js`), mas com hashes SHA-256 **placeholder** — ver [Certificate Pinning e Chaves de API](#certificate-pinning-e-chaves-de-api) |
| Auditoria | Log de eventos críticos | ❌ Não implementado |
| Abuso | Rate Limit por endpoint | ❌ Depende do backend, ainda inexistente |

---

## Certificate Pinning e Chaves de API

### Certificate Pinning (domínio da API própria)

Achado de auditoria de segurança (2026-09): `Env.CERTIFICATE_HASH` (`src/core/config/env.ts`) sempre existiu como campo declarado, mas nenhum código o lia — não havia pinning real, só a validação padrão de TLS via CA do sistema operacional.

Status atual: a **infraestrutura** de pinning existe e funciona, mas com hashes placeholder (qualquer conexão real ao domínio pinado falha a validação até os hashes reais serem preenchidos):

- **Android** — `android/app/src/main/res/xml/network_security_config.xml`, referenciado em `AndroidManifest.xml` via `android:networkSecurityConfig`. Editado à mão porque `android/` neste projeto não passa por `expo prebuild` (ver `app.config.js` e a nota `[[eas-build-mobile-prebuild-easignore]]`) — um plugin/config do Expo não teria efeito nenhum aqui.
- **iOS** — `NSAppTransportSecurity.NSPinnedDomains` dentro de `ios.infoPlist` em `app.config.js` (API nativa da Apple, ATS pinning / TN3151, disponível desde iOS 14 — não precisa de `expo-build-properties` nem de lib de terceiros). O prebuild do iOS roda de verdade neste projeto (não existe `ios/` commitado), então este valor é materializado no Info.plist gerado a cada build.

**TODO obrigatório antes de produção**: gerar os hashes SHA-256 reais do domínio (`api.techdriver.com.br`) e substituir os placeholders nos dois arquivos acima:

```bash
openssl s_client -connect api.techdriver.com.br:443 -servername api.techdriver.com.br </dev/null 2>/dev/null \
  | openssl x509 -pubkey -noout \
  | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary \
  | openssl enc -base64
```

Gerar pelo menos 2 pins (certificado ativo + um de backup, ex. o próximo certificado já emitido ou a SPKI da CA intermediária) para não bloquear o app numa rotação de certificado sem pin de contingência.

### Cleartext e backup (P0-24 / T-07)

- **Cleartext só em debug**: o `network_security_config.xml` de `src/main` bloqueia HTTP em texto puro (`base-config cleartextTrafficPermitted="false"`). As variantes `debug` e `debugOptimized` têm a própria cópia em `src/<variante>/res/xml/` liberando HTTP para o Metro/proxy local; `pins.mjs aplicar` reescreve o pin-set nas três.
- **`android:allowBackup="false"`**: o app não guarda nada que precise de backup do Android (sessão no SecureStore, rascunhos de cadastro com CPF/dados bancários no AsyncStorage) — tudo volta do servidor no login. As regras de exclusão (`secure_store_backup_rules.xml`/`secure_store_data_extraction_rules.xml`) continuam como segunda camada.

### Chave do Google Maps

Achado de auditoria de segurança (2026-09): a chave real do Google Maps estava hardcoded em texto puro em `android/app/src/main/AndroidManifest.xml` e commitada no git.

Correção aplicada: o Manifest agora referencia `${MAPS_API_KEY}` (placeholder de `manifestPlaceholders`), preenchido em `android/app/build.gradle` a partir de `local.properties` (arquivo padrão do Android, nunca commitado — já ignorado por `android/.gitignore`), com fallback para a variável de ambiente `MAPS_API_KEY` (útil em CI/EAS Build). Ver `mobile/local.properties.example` para o template.

**Checklist manual pendente (fora do alcance deste repositório — depende do Google Cloud Console)**:

- [ ] Restringir a chave por **nome de pacote Android + SHA-1 do certificado de release** (Console → Credenciais → a chave → Restrições de aplicativo → Apps Android). Sem isso, mesmo uma chave que veio de `local.properties`/variável de ambiente continua utilizável por qualquer app se vazar do build.
- [ ] Registrar o SHA-1 do keystore de **release** (não o de debug, que já está versionado em `android/app/debug.keystore` e é público por natureza) usado para assinar o AAB/APK publicado.
- [ ] Se o app também tiver build iOS publicado, restringir por Bundle ID em uma chave equivalente (ou confirmar que a mesma chave está com múltiplas restrições de app configuradas corretamente).
- [ ] (T-07, Etapa 1 da auditoria de mobilidade) A chave do bundle JS (`EXPO_PUBLIC_MAPS_API_KEY`, embutida no APK/IPA e legível por qualquer um que extraia o bundle) deve receber a **mesma restrição por pacote + SHA-1** e, em "Restrições de API", liberar só as APIs usadas pelo app (Maps SDK for Android/iOS, Places, Geocoding, Directions/Routes). Ação do dono da conta Google — ⏸ no `docs/auditoria/PROGRESSO.md`.
- [ ] Revisar se a chave atual (a que estava hardcoded e commitada) precisa ser **rotacionada** — ela já esteve exposta no histórico do git; mesmo saindo do arquivo daqui pra frente, quem tiver acesso ao histórico do repositório ainda a vê nos commits antigos.

---

## Internacionalização

Multi-idioma é requisito de produto. A estrutura já existe em `src/localization/` (`pt-BR`, `en-US`, `es-ES`), mas **ainda não está conectada às telas** — todo o texto hoje é hardcoded em português, e `LanguageScreen` apenas simula a seleção sem efeito real.

| Idioma | Código | Status |
|---|---|---|
| Português (Brasil) | `pt-BR` | Default — hardcoded nas telas, JSON de tradução pronto mas não usado |
| Inglês | `en-US` | JSON de tradução pronto, não conectado |
| Espanhol | `es-ES` | JSON de tradução pronto, não conectado |

---

## Restrições de Implementação

**Nenhuma regra de negócio é processada no client.** O app apenas consome e exibe o que a API retorna.

| ❌ Proibido no client | ✅ Correto |
|---|---|
| Calcular valor de corrida ou tarifa | Exibir valor retornado pela API |
| Calcular `cancellation_fee_brl` | Exibir valor retornado pela API para o estado da corrida |
| Oferecer troca de modelo de cobrança ao motorista | Essa opção não existe no client |
| Validar conteúdo de documento enviado | Exibir lista dinâmica da API; validação é 100% backend |
| Decidir se franquia está ativa na cidade detectada | Consultar API a cada mudança de localização |
| Persistir regra de negócio além do necessário para UX offline | Cache só para leitura; toda escrita é validada pela API |

---

## Critérios de Sucesso

| Métrica | Meta |
|---|---|
| Taxa de conclusão de cadastro | > 90% |
| Tempo de login | < 2 segundos |
| Latência de corridas em tempo real | Tempo real |
| Disponibilidade da plataforma | > 99,9% |
| Suporte multi-cidade | ✅ |
| Suporte multi-país | ✅ |
| Escalabilidade White Label | ✅ |

---

## Fora do Escopo

Este repositório contempla **exclusivamente o aplicativo mobile**. Os seguintes sistemas são independentes e não fazem parte deste documento:

- Painel Master (administração de franquias)
- Painel Administrativo
- Backend / API
- Website Institucional
- Marketplace Público

---

## Estrutura de Pastas

Visão de alto nível — a árvore completa e comentada (com o que está órfão, deprecado ou ainda não integrado) está em [`ARCHITECTURE.md`](./ARCHITECTURE.md).

```
TechDriver-Mobile/
├── App.tsx, index.ts, app.json, package.json, tsconfig.json, babel.config.js
├── docs/                    PRD.md · ARCHITECTURE.md · API.md · FLOW.md · README.md
└── src/
    ├── core/                Núcleo imutável: api/, auth/, config/, security/, storage/, utils/
    ├── navigation/          AppNavigator, OnboardingNavigator, AuthNavigator, DriverNavigator, PassengerNavigator, routes.ts
    ├── localization/        i18n (pt-BR/en-US/es-ES) — pronto, ainda não conectado às telas
    ├── shared/
    │   ├── theme/           Theme Engine (light/dark/gold), persistido em AsyncStorage
    │   ├── components/      Button, Input, Loader, Modal, SosButton, DevNavBar, StepHeader, TechDriverLogo, MapRoadGrid
    │   ├── constants/       countries, languages, currencies, vehicleCategories
    │   └── utils/           currency, date, masks, validators
    ├── store/               app.store.ts (Zustand — único store global hoje)
    ├── types/               api.ts, ride.ts, user.ts
    └── modules/
        ├── onboarding/      splash, welcome, location (Country/State/City), profile
        ├── auth/            login, forgot-password, passenger-register (4), driver-register (6)
        ├── settings/        AparenciaScreen (rota compartilhada)
        ├── passenger/       home, rides, account, wallet, payments, referrals, favorites, faq, sos,
        │                    language, complaints, lost-found, city-center, about, notifications,
        │                    history + store/services/types próprios
        └── driver/          home, rides, account, vehicle, documents, banking, earnings, wallet,
                             payments, referrals, notifications, history, complaints, faq, sos,
                             language, about + store/services/types próprios
```

### Regras de Ouro da Arquitetura

**1. `core/` nunca depende de módulos** — módulos usam `core`, nunca o contrário.
**2. Módulos são isolados entre si** — `driver/` não importa `passenger/` e vice-versa.
**3. `navigation/` é orquestração pura** — decide o fluxo, não contém regra de negócio.

Detalhes completos (incluindo arquivos órfãos/deprecados, duplicações conhecidas e o Theme Engine) em [`ARCHITECTURE.md`](./ARCHITECTURE.md).

### Regras de Ouro da Arquitetura

**1. `core/` nunca depende de módulos**
`core` é independente. Módulos usam `core` — nunca o contrário.

**2. Módulos são isolados entre si**
`driver/` não importa `passenger/` e vice-versa. Ambos consomem apenas `core/`, `shared/` e serviços globais.

**3. `navigation/` é orquestração pura**
Decide o fluxo, não contém regra de negócio.

### Fluxo de Inicialização

```
App inicia
    ↓
core/auth verifica token
    ↓
onboarding (se novo usuário)
    ↓
auth/login
    ↓
verifica user.type
    ↓
PASSAGEIRO → PassengerNavigator
MOTORISTA  → DriverNavigator
```

---

## Como Executar

```bash
# 1. Clonar o repositório
git clone https://github.com/Bonnyteixeira/TechDriver-Mobile.git
cd TechDriver-Mobile

# 2. Instalar dependências
npm install

# 3. Iniciar o Expo
npx expo start --clear

# 4. Abrir no dispositivo
# → Expo Go (Android/iOS) — escanear QR code
# → EAS Build — para testar com expo-navigation-bar (exige Development Build)
```

> **Pré-requisitos:** Node.js ≥ 18, Expo CLI.
> 
> **Atenção:** `expo-navigation-bar` (ocultar barra nativa Android) exige **Development Build**
> ou **EAS Build** — não funciona no Expo Go padrão.

---

## Variáveis de Ambiente

Lidas em `src/core/config/env.ts` (todas com prefixo `EXPO_PUBLIC_`, exigido pelo Expo para variáveis expostas ao client). Todas têm default de desenvolvimento caso não sejam definidas:

```env
# API
EXPO_PUBLIC_API_URL=https://api.techdriver.com.br/v1
EXPO_PUBLIC_API_TIMEOUT_MS=10000

# Mapas
EXPO_PUBLIC_MAPS_API_KEY=

# Segurança
EXPO_PUBLIC_JWT_ISSUER=techdriver
EXPO_PUBLIC_CERTIFICATE_HASH=

# Ambiente
EXPO_PUBLIC_APP_ENV=development  # development | staging | production
```

> Não há variável de push notification hoje — o serviço de push foi removido do código (ver `FLOW.md` → Fluxo de Notificações).

---

## Documentação Relacionada

| Documento | Descrição |
|---|---|
| [`PRD.md`](./PRD.md) | Product Requirements Document v2.0 — fonte de verdade do produto |
| `CHANGELOG.md` | Histórico de versões |
| `CONTRIBUTING.md` | Guia de contribuição e padrões de código |

---

<div align="center">

**TechDriver Mobile** — Mobilidade e Confiança  
© 2026 TechDriver. Todos os direitos reservados.

</div>
