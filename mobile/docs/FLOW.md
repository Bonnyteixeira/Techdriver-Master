# FLOW.md — TechDriver Mobile

> Atualizado em julho/2026 a partir do código real. Cada fluxo indica o **comportamento atual** (UI implementada, dados mockados, sem backend) e, quando relevante, o **comportamento alvo** descrito no PRD (para quando a API existir).

---

## 1. Fluxo de Inicialização do App

```
App.tsx
  └── AuthProvider
        ├── isLoading = true
        ├── Token no SecureStore?
        │     ├── SIM → GET /auth/me
        │     │           ├── OK  → user setado
        │     │           └── 401 → limpar SecureStore, user = null
        │     └── NÃO → user = null
        ├── Timeout de segurança de 1.5s força isLoading = false de qualquer forma
        └── AppNavigator decide a stack (ver ARCHITECTURE.md → seção Navegação):
              1. __DEV__ && devHomeRole setado  → pula direto para Driver/PassengerNavigator (atalho de dev)
              2. !onboardingDone                → OnboardingNavigator
              3. !isAuthenticated                → AuthNavigator
              4. role === 'driver'/'passenger'   → Driver/PassengerNavigator
```

---

## 2. Fluxo de Onboarding

```
SplashScreen
    └── DevNavBar → próxima

WelcomeScreen
    ├── Imagem de fundo vem de assets[tema ativo].welcome (ThemeProvider)
    ├── Botão "Vamos Começar!" → CountryScreen
    └── DevNavBar ‹ / ›

CountryScreen  ← tela ÚNICA e real de localização hoje
    ├── Formulário com 3 dropdowns modais: País → Estado → Cidade
    ├── Dados 100% estáticos (COUNTRIES, BR_STATES, CITIES — mapa fixo de +25 estados BR)
    └── DevNavBar ‹ / › → ProfileSelectionScreen

ProfileSelectionScreen
    ├── Escolha Passageiro / Motorista
    └── setPendingRole(role) + setOnboardingDone(true) → AuthNavigator (Login ou wizard de cadastro, conforme pendingRole)
```

> ⚠️ **Telas órfãs**: `onboarding/location/StateScreen.tsx` e `CityScreen.tsx` existem no código mas **não são referenciadas por nenhum fluxo de navegação atual** — `CountryScreen` já resolve país/estado/cidade sozinha em um único formulário. Provavelmente resquício de uma etapa anterior de refatoração; considerar removê-las ou finalizar a migração para telas separadas.

---

## 3. Fluxo de Autenticação e Cadastro

```
AuthNavigator.initialRouteName = f(pendingRole)
    pendingRole === 'driver'    → DriverSelfie
    pendingRole === 'passenger' → PassengerSelfie
    (nenhum)                    → Login
```

### Cadastro de Passageiro (4 telas)
```
PassengerSelfie → PassengerData → PassengerSecurity → PassengerTerms
    └── register.store guarda o rascunho (PassengerDraft) entre as telas
    └── register.service monta FormData multipart → POST /passengers/register
```
Campos reais coletados: selfie (obrigatória), nome/sobrenome/CPF/data de nascimento/telefone/e-mail, senha/confirmar senha, aceite de termos.

### Cadastro de Motorista (6 telas — diverge do PRD, que descreve 5)
```
DriverSelfie → DriverData → DriverDocumentsRegister → DriverBankingRegister → DriverCredentials → DriverContract
    └── register.store guarda o rascunho (DriverDraft), incl. setDriverDocument(tipo, uri)
    └── register.service monta FormData multipart (documents[tipo] por arquivo) → POST /drivers/register
```
A etapa **Credenciais** (senha/confirmar senha) foi adicionada depois do PRD v2.0 ser escrito — documentar essa divergência ao revisar o PRD.

`auth.schema.ts` valida localmente antes de avançar cada etapa (`validatePersonalData`, `validatePassword` — exige maiúscula/minúscula/número/8+ caracteres, `validateBanking`, etc.), mas a aprovação final do cadastro (status `under_review` → `approved`/`rejected`) depende do backend, que ainda não existe — essa parte do fluxo está apenas especificada no PRD, sem tela real de polling implementada nas fontes lidas.

---

## 4. Fluxo de Corrida — Passageiro

Sequência real de telas, conectadas via `passenger.store` (destination, selectedCategory, selectedPaymentMethod, activeRide, rideStatus):

```
HomeScreen
    └── toca destino → RideRequestScreen (fase "search")

RideRequestScreen
    ├── fase "search"  → busca com sugestões estáticas de destino
    └── fase "confirm" → mapa (MapRoadGrid) com rota, categoria (TechEco/TechConfort/TechPremium),
                          forma de pagamento → "Solicitar" → RideTrackingScreen

RideTrackingScreen — máquina de estados local com auto-avanço por setTimeout (demonstração, sem WebSocket real):
    searching → matched → driver_en_route → driver_arrived
    ├── Motorista mock, ETA mock
    └── Botão SOS sempre visível → RideActiveScreen

RideActiveScreen
    ├── Progresso de corrida animado (0–100%) via setInterval
    ├── Mapa com carro se movendo (MapRoadGrid + overlay)
    ├── SOS sempre visível
    └── Finalizar → RideCompletedScreen

RideCompletedScreen
    ├── Recibo, avaliação por estrelas, gorjeta, comentário
    └── Confirmar → passenger.store.resetRide() → volta para HomeScreen
```

**Nota sobre o alvo do PRD:** a versão de produto prevê busca real via WebSocket (`ride.matched`, `ride.in_progress`, `ride.completed`), estado explícito de "nenhum motorista disponível", e taxa de cancelamento (`cancellation_fee_brl`) vinda da API por estado da corrida (pré-match sem taxa, pós-match com taxa exibida, nunca calculada no client). **Nenhuma dessas integrações existe hoje** — o fluxo atual é 100% timers locais para fins de demonstração de UI. Ao integrar o backend, essa é a lógica que precisa substituir os timers.

---

## 5. Fluxo de Corrida — Motorista

```
HomeScreen
    ├── Toggle Online/Offline — usa app.store.isOnline (não driver.store.isOnline; ver nota de duplicação em ARCHITECTURE.md)
    └── "Deslizar para ficar online" → (mock) recebe corrida → RidesScreen

RidesScreen  ← tela de SOLICITAÇÃO recebida, não é histórico
    ├── Countdown de 20s para aceitar/recusar uma corrida mockada (MOCK_REQUEST)
    ├── Expira ou recusa → volta a aguardar nova solicitação
    └── Aceitar → navigation.replace(RideActiveScreen)

RideActiveScreen — máquina de estados local:
    to_pickup → arrived → in_progress → completed
    ├── Bottom sheet contextual por fase (Cheguei / Iniciar / Encerrar)
    ├── SOS sempre visível
    └── "Ver resumo" → navigation.replace(RideCompletedScreen)

RideCompletedScreen (componente DriverRideCompletedScreen)
    ├── Resumo financeiro: tarifa bruta − taxa 15% = líquido (valores mockados)
    ├── Resumo da viagem, avaliação do passageiro (1–5 estrelas + comentário)
    ├── "Confirmar avaliação + Próxima corrida" → replace(RidesScreen)
    └── "Voltar ao início" → replace(HomeScreen)
```

Todo o fluxo usa dados mockados (`MOCK_REQUEST`, `MOCK_RIDE`), sem chamada real a `rides.service.ts`.

---

## 6. Fluxo Bancário — Motorista

```
BankingScreen (hub)
    ├── Saldo disponível + contas cadastradas (mock)
    ├── "Sacar agora"              → WithdrawScreen
    ├── "Adicionar chave Pix"      → PixScreen
    └── "Adicionar conta bancária" → BankAccountScreen

BankAccountScreen — formulário: banco (lista fixa de 8 bancos BR), tipo de conta, agência/conta/dígito → salva (delay simulado) → volta para Banking

PixScreen — formulário: tipo de chave (CPF/telefone/e-mail/aleatória) com máscara e validação por tipo → volta para Banking

WithdrawScreen — 3 fases: form (valor + conta destino) → confirm (saldo antes/depois) → done (sucesso)
    Saldo fixo mockado: R$ 842,75
```

---

## 7. Fluxo de Documentos — Motorista

```
DocumentsScreen — lista de 6 documentos mockados, separados em obrigatórios/opcionais, card de progresso
    ├── item obrigatório → DocumentDetailsScreen
    ├── item opcional    → UploadDocumentScreen (direto)
    └── link "Status"    → DocumentStatusScreen

DocumentDetailsScreen — recebe docId via params
    ├── banner de status, motivo de reprovação (se houver), metadados, guidelines por tipo
    └── enviar/reenviar → UploadDocumentScreen

UploadDocumentScreen — 3 fases: select (câmera/galeria via expo-image-picker, real) → preview → done
    └── upload simulado (setTimeout) → volta para DocumentsScreen

DocumentStatusScreen — visão consolidada: status geral, stepper de 4 etapas do cadastro, stats, lista completa com badges
```

> ⚠️ Os dados mock dos 6 documentos são **duplicados de forma independente** em `DocumentsScreen`, `DocumentDetailsScreen` (como `DOC_CATALOG`, mais completo) e `DocumentStatusScreen` — três fontes de verdade diferentes para o mesmo conjunto de documentos. Ao integrar a API real (lista dinâmica por franquia, conforme PRD §8), consolidar em um único lugar (`documents.service.ts` + um store, hoje inexistente para essa finalidade).

---

## 8. Fluxo de Tema (Theme Engine)

```
App inicia → ThemeProvider monta
    ├── AsyncStorage.getItem('@techdriver:theme')
    │     ├── valor salvo válido ('light'|'dark'|'gold') → aplica
    │     └── nada salvo → mantém default 'dark'
    ├── isThemeReady = true
    └── Preload silencioso das 4 imagens do tema ativo (splash/welcome/location/profile)

Usuário abre menu lateral (Driver ou Passenger) → "Aparência" → AparenciaScreen
    └── Toca em Light / Dark Blue / Gold Premium → modal "Deseja aplicar este tema?" → confirma → setTheme(mode)
          ├── Atualiza o estado (re-render imediato de toda a árvore via ThemeContext, fade cross-theme)
          ├── AsyncStorage.setItem('@techdriver:theme', mode)  — fire-and-forget, offline-first
          └── PATCH /users/me/theme (best-effort, não desfaz a escolha local se falhar)
    └── Toggle "Seguir configuração do aparelho" → setAutoMode(true)
          └── theme efetivo passa a seguir Appearance.getColorScheme() (nunca 'gold') até ser desligado
```

---

## 9. Fluxo SOS

```
SOSScreen (Driver ou Passenger) — implementação inline, não usa o componente compartilhado SosButton
    ├── Botão pulsante de emergência (animação)
    ├── Contatos: 190 / 192 / 193 / suporte
    └── Dicas de segurança
```

Durante corrida ativa (`RideActiveScreen`, ambos os perfis), um botão/linha de SOS fica sempre visível na tela — comportamento consistente com o PRD §16 (overlay persistente), embora hoje seja parte do layout da tela de corrida, não um overlay flutuante separado sobre um mapa full-screen real (não há biblioteca de mapas integrada — `MapRoadGrid` é uma simulação visual).

---

## 10. Fluxo de Notificações

```
NotificationsScreen (Driver ou Passenger)
    ├── Lista mockada com filtros (todas/não lidas/corrida/pagamento)
    └── Marcar como lida (estado local)
```

**Estado real:** `expo-notifications` está nas dependências do projeto, mas não há nenhum serviço de push implementado hoje — `notification.service.ts` (passageiro) e `notification.store.ts` foram **removidos** do código. A integração de push (registro de token, `POST /notifications/push-token`, handler de notificação em foreground/background) precisa ser recriada do zero quando o backend existir.

---

## 11. Internacionalização

O sistema em `src/localization/` (pt-BR/en-US/es-ES) está pronto estruturalmente mas **não conectado a nenhuma tela** — inclusive `LanguageScreen` (driver/passenger) apenas alterna um `useState` local sem trocar o idioma exibido de fato. Para ativar: substituir os textos hardcoded pelas chamadas `t(locale, 'chave')` e ligar `LanguageScreen` a um estado global (hoje não existe `language` persistido além do campo homônimo não utilizado em `app.store`).
