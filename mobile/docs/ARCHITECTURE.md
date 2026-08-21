# ARCHITECTURE.md — TechDriver Mobile

> Atualizado em julho/2026 a partir de leitura direta do código-fonte (não apenas do PRD). Onde a implementação diverge do documento de produto, isso é sinalizado explicitamente.

## Visão Geral

O TechDriver Mobile é um aplicativo único que atende **Passageiros** e **Motoristas** no mesmo binário. A arquitetura é orientada ao **domínio do usuário** — cada perfil possui seu próprio módulo isolado com todas as suas funcionalidades.

Estado real hoje: a **UI de praticamente todas as telas está implementada**, mas roda sobre **dados mockados localmente** (constantes/`useState`/`setTimeout` simulando rede). Os `services` que fazem chamadas HTTP existem e apontam para os endpoints corretos, mas a maioria das telas ainda não os chama. Não há backend.

---

## Princípios

1. **Módulos por domínio** — funcionalidades pertencem ao perfil que as usa.
2. **Sem módulos globais de negócio** — não existem `notifications/`, `payments/`, `sos/` independentes fora de `driver/` e `passenger/`. Cada perfil tem os seus.
3. **Core imutável** — `core/` nunca importa nada de `modules/`.
4. **Módulos isolados** — módulos não importam outros módulos diretamente.
5. **Uma tela = um arquivo** — estrutura pensada para 100+ telas.
6. **Zero lógica de negócio no cliente** — regra de produto (PRD); na prática, como não há backend, as telas usam dados mock em vez de chamar a API, mas nenhuma calcula tarifa/taxa localmente.

---

## Estrutura de Pastas (real, julho/2026)

```
src/
│
├── core/                          # Núcleo imutável (API, Auth, Storage, Utils, Segurança)
│   ├── api/
│   │   ├── axios.ts               # instância axios (baseURL = Env.API_URL, timeout = Env.API_TIMEOUT_MS)
│   │   ├── endpoints.ts           # constantes de endpoint (ver API.md)
│   │   └── interceptors.ts        # injeta Bearer token; refresh automático em 401
│   ├── auth/
│   │   ├── AuthContext.tsx        # ver seção "Auth" abaixo
│   │   ├── auth.service.ts
│   │   └── auth.types.ts
│   ├── config/
│   │   ├── constants.ts
│   │   ├── env.ts
│   │   └── theme.ts                # ⚠️ marcado @deprecated no próprio arquivo — paleta azul antiga, substituída pelo Theme Engine em shared/theme/
│   ├── security/
│   │   ├── biometrics.ts          # funcional (expo-local-authentication), mas não é chamado por nenhuma tela ainda
│   │   ├── device.ts              # getInfo()/isPhysicalDevice() reais; isRooted() sempre false (comentário: exige módulo nativo)
│   │   └── jwt.ts                 # decodifica payload/expiração; não plugado no fluxo de refresh (que reage só a 401)
│   ├── storage/
│   │   ├── keys.ts
│   │   └── secureStore.ts
│   └── utils/
│       ├── formatters.ts
│       ├── helpers.ts
│       └── validators.ts
│
├── navigation/                    # Toda a navegação do app
│   ├── AppNavigator.tsx           # Raiz: decide qual stack exibir (ver seção "Navegação")
│   ├── OnboardingNavigator.tsx
│   ├── AuthNavigator.tsx
│   ├── PassengerNavigator.tsx
│   ├── DriverNavigator.tsx
│   └── routes.ts                  # todas as rotas nomeadas (ver lista completa abaixo)
│
├── localization/                  # 🆕 i18n — existe mas NÃO está conectado a nenhuma tela ainda
│   ├── index.ts                   # translations, defaultLocale='pt-BR', t(locale, 'a.b.c')
│   ├── pt-BR.json
│   ├── en-US.json
│   └── es-ES.json
│
├── shared/                        # Componentes, tema e hooks globais
│   ├── components/
│   │   ├── Button/, Input/, Loader/, Modal/   # barrel exports padrão
│   │   ├── SosButton/                          # existe mas não é usado — telas de SOS implementam o botão inline
│   │   ├── DevNavBar/                          # barra "‹ Voltar | Próxima ›" — presente em quase toda tela, remover antes da entrega
│   │   ├── StepHeader/                         # usado nos wizards de cadastro
│   │   ├── TechDriverLogo/                     # usado nos wizards de cadastro / onboarding
│   │   └── MapRoadGrid/                        # 🆕 untracked — grade de "ruas" simulando mapa (ver seção Tema/Mapa)
│   ├── theme/                                  # 🆕 Theme Engine completo (ver seção dedicada abaixo)
│   │   ├── ThemeProvider.tsx, ThemeContext.tsx, useTheme.ts, useThemedStyles.ts
│   │   ├── themes/{base,dark,light,gold,types,index}.ts
│   │   ├── assets/{darkAssets,lightAssets,goldAssets,index}.ts
│   │   ├── colors.ts, spacing.ts, typography.ts, shadows.ts, radius.ts, index.ts  # legado/estático, ainda exportado para compatibilidade
│   ├── constants/
│   │   ├── countries.ts, languages.ts, currencies.ts, vehicleCategories.ts  # vehicleCategories não é usado pelas telas de corrida (que têm categorias próprias hardcoded: TechEco/TechConfort/TechPremium)
│   └── utils/
│       ├── currency.ts, date.ts, masks.ts, validators.ts
│
├── store/                         # Estado global Zustand
│   └── app.store.ts               # onboardingDone, pendingRole, devHomeRole (bypass de dev), language, isOnline
│                                   # ⚠️ user.store.ts e location.store.ts foram REMOVIDOS — não existem mais
│
├── types/
│   ├── api.ts, ride.ts, user.ts
│
└── modules/
    │
    ├── onboarding/
    │   ├── splash/SplashScreen.tsx
    │   ├── welcome/WelcomeScreen.tsx
    │   ├── location/
    │   │   ├── CountryScreen.tsx    # tela ÚNICA e real de localização hoje: 3 dropdowns modais (País/Estado/Cidade) sobre uma imagem, dados estáticos
    │   │   ├── StateScreen.tsx      # ⚠️ órfã — não referenciada por nenhum fluxo de navegação atual
    │   │   └── CityScreen.tsx       # ⚠️ órfã — idem
    │   ├── profile/ProfileSelectionScreen.tsx   # chama setPendingRole + setOnboardingDone(true)
    │   ├── onboarding.types.ts, onboarding.service.ts  # não usados pelas telas (que usam dados hardcoded)
    │
    ├── auth/                      # login + os dois wizards de cadastro
    │   ├── login/LoginScreen.tsx
    │   ├── forgot-password/ForgotPasswordScreen.tsx
    │   ├── passenger-register/    # 4 telas: Selfie → Data → Security → Terms
    │   ├── driver-register/       # 6 telas: Selfie → Data → Documents → Banking → Credentials → Contract
    │   ├── auth.schema.ts         # validações puras (validateLogin, validatePersonalData, validatePassword, validateRegisterPassenger, validateBanking)
    │   ├── register.store.ts      # Zustand: rascunho do wizard (PassengerDraft/DriverDraft) entre telas
    │   └── register.service.ts    # monta FormData multipart, POST /passengers/register ou /drivers/register
    │
    ├── settings/
    │   └── AparenciaScreen.tsx        # Central de Aparência (light/dark/gold + modo automático + preview em tempo real) — rota THEME_SETTINGS, compartilhada por Driver e Passenger
    │
    ├── passenger/                 # 33 arquivos de tela + store/services/types
    │   ├── home/HomeScreen.tsx, PassengerMenu.tsx   # HomeMap/HomeStyles/HomeBottomSheet/HomeHeader existem mas são ÓRFÃOS (HomeScreen implementa tudo inline)
    │   ├── rides/                 # RideRequestScreen, RideTrackingScreen, RideActiveScreen, RideCompletedScreen, RidesScreen — fluxo real conectado por passenger.store
    │   ├── account/                # ProfileScreen, EditProfileScreen, DeleteAccountScreen, LogoutScreen
    │   ├── wallet/, payments/, referrals/, favorites/, faq/, sos/, language/, complaints/, lost-found/, city-center/, about/, notifications/, history/
    │   ├── store/passenger.store.ts    # guarda APENAS estado de corrida: destination, selectedCategory, selectedPaymentMethod, activeRide, rideStatus, resetRide()
    │   ├── services/passenger.service.ts, rides.service.ts, payments.service.ts   # existem, mas nenhuma tela os chama hoje
    │   └── types/passenger.types.ts, payment.types.ts
    │
    └── driver/                    # 43 arquivos de tela + store/services/types
        ├── home/HomeScreen.tsx, DriverMenu.tsx   # HomeMap/HomeStyles/HomeBottomSheet/HomeHeader também órfãos aqui
        ├── rides/                  # RidesScreen (tela de solicitação recebida, não histórico), RideActiveScreen, RideCompletedScreen
        ├── account/                # ProfileScreen, EditProfileScreen, DeleteAccountScreen, LogoutScreen
        ├── vehicle/                # VehicleInfoScreen, EditVehicleScreen, VehiclePhotosScreen, VehicleDocumentsScreen
        ├── documents/              # DocumentsScreen, DocumentDetailsScreen, UploadDocumentScreen, DocumentStatusScreen
        ├── banking/                # BankingScreen (hub), BankAccountScreen, PixScreen, WithdrawScreen
        ├── earnings/EarningsScreen.tsx, wallet/WalletScreen.tsx, payments/PaymentsScreen.tsx, referrals/ReferralsScreen.tsx
        ├── notifications/, history/, complaints/, faq/, sos/, language/, about/
        ├── store/driver.store.ts   # guarda: isOnline, activeRide, incomingRide, chargingModel — NÃO absorveu documentos/ganhos (essas telas usam mock local)
        │                           # ⚠️ o toggle online/offline real da HomeScreen usa app.store, não driver.store — duplicação de conceito a reconciliar
        ├── services/driver.service.ts, rides.service.ts, earnings.service.ts, documents.service.ts, vehicle.service.ts
        └── types/earnings.types.ts, vehicle.types.ts, document.types.ts
```

> Arquivos que existiam na documentação anterior e **foram removidos do código** (não devem ser recriados sem necessidade real): `driver/hooks/{useDriver,useDriverStatus,useEarnings}.ts`, `driver/store/{documents,earnings}.store.ts`, `passenger/hooks/usePassenger.ts`, `passenger/services/notification.service.ts`, `passenger/store/{notification,wallet}.store.ts`, `shared/hooks/{useDebounce,useLocation,useSocket}.ts`, `store/{user,location}.store.ts`.

---

## Navegação (`AppNavigator`)

Ordem exata de decisão da stack raiz:

```
1. __DEV__ && devHomeRole === 'driver'     → DriverNavigator     (bypass de dev, pula auth)
2. __DEV__ && devHomeRole === 'passenger'  → PassengerNavigator  (bypass de dev, pula auth)
3. !onboardingDone (app.store)             → OnboardingNavigator
4. !isAuthenticated                        → AuthNavigator
5. user?.role === 'driver'                 → DriverNavigator
6. (default)                               → PassengerNavigator
```

`isLoading` do `AuthContext` bloqueia a tela (retorna `null`) até resolver. **Mudança recente:** antes também dependia de `useTheme().isThemeReady`; isso foi removido porque o tema já tem default seguro (`dark`) desde o primeiro render.

### Rotas por Navigator

**OnboardingNavigator**: `SPLASH`, `WELCOME`, `COUNTRY`, `PROFILE_SELECTION`. (`STATE`/`CITY` existem em `routes.ts` mas **não têm tela registrada** — não fazem parte do fluxo atual.)

**AuthNavigator**: `initialRouteName` depende de `pendingRole` (app.store) — `driver` → `DRIVER_SELFIE`, `passenger` → `PASSENGER_SELFIE`, senão `LOGIN`.
- Login: `LOGIN`, `FORGOT_PASSWORD`
- Cadastro Passageiro (4): `PASSENGER_SELFIE` → `PASSENGER_DATA` → `PASSENGER_SECURITY` → `PASSENGER_TERMS`
- Cadastro Motorista (6 — **diverge do PRD, que descreve 5**): `DRIVER_SELFIE` → `DRIVER_DATA` → `DRIVER_DOCUMENTS_REGISTER` → `DRIVER_BANKING_REGISTER` → `DRIVER_CREDENTIALS` → `DRIVER_CONTRACT`

**DriverNavigator** (28 rotas): `DRIVER_HOME`, `DRIVER_RIDES`, `DRIVER_RIDE_ACTIVE`, `DRIVER_RIDE_COMPLETED`, `DRIVER_NOTIFICATIONS`, `DRIVER_HISTORY`, `DRIVER_WALLET`, `DRIVER_PAYMENTS`, `DRIVER_REFERRALS`, `DRIVER_EARNINGS`, `DRIVER_FAQ`, `DRIVER_SOS`, `DRIVER_LANGUAGE`, `DRIVER_COMPLAINTS`, `DRIVER_ABOUT`, `DRIVER_VEHICLE`, `DRIVER_EDIT_VEHICLE`, `DRIVER_VEHICLE_PHOTOS`, `DRIVER_VEHICLE_DOCUMENTS`, `DRIVER_DOCUMENTS`, `DRIVER_UPLOAD_DOCUMENT`, `DRIVER_DOCUMENT_DETAILS`, `DRIVER_DOCUMENT_STATUS`, `DRIVER_BANKING`, `DRIVER_BANK_ACCOUNT`, `DRIVER_PIX`, `DRIVER_WITHDRAW`, `DRIVER_PROFILE`, `DRIVER_EDIT_PROFILE`, `DRIVER_DELETE_ACCOUNT`, `DRIVER_LOGOUT`, `THEME_SETTINGS` (compartilhada).

**PassengerNavigator** (21 rotas): `PASSENGER_HOME`, `PASSENGER_RIDES`, `PASSENGER_RIDE_REQUEST`, `PASSENGER_RIDE_TRACKING`, `PASSENGER_RIDE_ACTIVE`, `PASSENGER_RIDE_COMPLETED`, `PASSENGER_NOTIFICATIONS`, `PASSENGER_HISTORY`, `PASSENGER_WALLET`, `PASSENGER_PAYMENTS`, `PASSENGER_REFERRALS`, `PASSENGER_FAVORITES`, `PASSENGER_FAQ`, `PASSENGER_SOS`, `PASSENGER_LANGUAGE`, `PASSENGER_COMPLAINTS`, `PASSENGER_LOST_FOUND`, `PASSENGER_CITY_CENTER`, `PASSENGER_ABOUT`, `PASSENGER_PROFILE`, `PASSENGER_EDIT_PROFILE`, `PASSENGER_DELETE_ACCOUNT`, `PASSENGER_LOGOUT`, `THEME_SETTINGS`.

Apenas a primeira tela de cada stack usa `component` (import estático); todas as demais usam `getComponent={() => require(...)}` (lazy-load).

### Sistema UI (Android)

| Camada | Implementação |
|---|---|
| Barra de status | `StatusBar hidden` global em `AppNavigator` |
| Barra de navegação nativa | `expo-navigation-bar` — oculta em 3 pontos: módulo-level, `useEffect`, `AppState 'active'` |
| Imagens fullscreen | `useWindowDimensions()` — reativo após nav bar oculta |

---

## Auth (`core/auth/AuthContext.tsx`)

Expõe: `user`, `isAuthenticated` (`!!user`), `isLoading`, `login(payload)`, `logout()`, `refreshUser()`.

Na montagem: lê token do `SecureStore` → `GET /auth/me`. Timeout de segurança de **1.5s** força `isLoading = false` independente do resultado (nunca trava a splash).

**Mudança recente de comportamento:** `logout()` agora chama `setUser(null)` **imediatamente** e dispara `authService.logout().catch(() => {})` sem aguardar — evita travar a UI se o backend estiver fora do ar. (Antes aguardava a resposta do backend antes de limpar o usuário local.) Métodos usam `useCallback`, `value` do contexto usa `useMemo`.

---

## Tema (Theme Engine) — `shared/theme/`

Sistema completo de temas, adicionado após a documentação anterior. Três temas: **`light`**, **`dark`** (padrão) e **`gold`**, cada um implementando `ThemeDefinition`: `{ mode, colors, spacing, radius, typography, shadows }`.

- `spacing`, `radius`, `typography` são **idênticos** nos três (vêm de `themes/base.ts`).
- `colors` (~30 chaves) varia por tema — ex.: dark tem fundo `#080E1A` / primary `#00D4E8`; light tem fundo `#F5F7FA` / primary `#00B8CC`; gold tem fundo `#0A0A0A` / primary `#FFD700`.
- `shadows` acompanha a cor primária de cada tema.

**`ThemeProvider`**: estado `theme: ThemeMode` (default `'dark'`), persistido em `AsyncStorage` sob a chave `@techdriver:theme`. Ao montar, lê o valor salvo e aplica se válido; `isThemeReady` fica `true` ao final. `setTheme(mode)` atualiza o state e grava no `AsyncStorage` (fire-and-forget). Faz preload silencioso das 4 imagens do tema ativo (evita decodificar assets dos outros temas).

**`ThemeContext`** expõe: `theme, themeDefinition, colors, spacing, radius, typography, shadows, assets, isThemeReady, setTheme, autoMode, setAutoMode, manualTheme, changingTheme`.

**Hooks**: `useTheme()` → `useContext(ThemeContext)`. `useThemedStyles<T>(factory: (colors) => T)` → memoiza estilos por `colors`; padrão usado em praticamente 100% das telas (`const styles = useThemedStyles(colors => StyleSheet.create({...}))`).

**Assets por tema** (`darkAssets`/`lightAssets`/`goldAssets`): interface `ThemeAssets = { splash, welcome, location, profile, login, background }` (imagens estáticas via `require`). Usadas pelas telas de onboarding/menu para trocar a imagem de fundo conforme o tema ativo. O antigo `menu.png` por tema **não existe mais** na interface — sua remoção do repositório é esperada.

**Persistência e sincronização com backend**: `manualTheme` fica salvo em `AsyncStorage` (`@techdriver:theme`, offline-first) e, quando há usuário logado, é espelhado em `users.preferred_theme` via `PATCH /users/me/theme` (best-effort — falha de rede nunca desfaz a escolha local). No login, se `user.preferredTheme` divergir do valor local, o servidor prevalece (mesmo padrão de `LanguageContext`/`preferredLanguage`). `ThemeProvider` precisou passar a viver **dentro** de `AuthProvider` em `App.tsx` para poder chamar `useAuth()`.

**Modo automático** (`autoMode`/`setAutoMode`, persistido só localmente em `@techdriver:themeAutoMode`): quando ativo, o tema efetivo (`theme`) segue `Appearance.getColorScheme()` do aparelho (claro→`light`, escuro→`dark`) via `Appearance.addChangeListener`, e nunca resolve para `'gold'`. A última escolha manual fica preservada em `manualTheme` e volta a valer assim que o automático é desligado.

**Transição entre temas**: `ThemeProvider` envolve `children` num `Animated.View` cujo `opacity` faz um fade rápido (~240ms, `useNativeDriver`) toda vez que `theme` muda — cobre a árvore inteira de uma vez, sem cada tela precisar animar nada.

**`AparenciaScreen`** (`modules/settings/AparenciaScreen.tsx`, reconstruída do zero sobre `ScreenBackground`/`ScreenHeader`/`Card`/`Modal`): card "Tema Atual", mini-preview de interface (Home/Corridas/Carteira/Perfil) que reage em tempo real via `colors` do contexto, lista de cards por tema (miniatura real com as cores de `THEME_CATALOG`, badges Padrão/Premium) que abrem um modal de confirmação ("Deseja aplicar este tema?"/"Aplicar Tema") antes de chamar `setTheme()`, card do modo automático, e uma seção "Em Breve" (`UPCOMING_THEMES`) só ilustrativa. Acessível pelo menu lateral de ambos os perfis (item "Aparência" → rota `THEME_SETTINGS`). Catálogo extensível em `shared/theme/themeCatalog.ts` — um tema novo de verdade entra registrando a paleta em `themes/<nome>.ts` + `ThemeProvider.themeMap/assetsMap` e uma entrada em `THEME_CATALOG`; a tela não muda.

Existe também um módulo de tema legado e **desconectado**: `src/core/config/theme.ts`, marcado `@deprecated`, paleta azul não relacionada — não é usado pelo `ThemeProvider` atual.

### MapRoadGrid (`shared/components/MapRoadGrid/`)

Componente novo (ainda não commitado) que centraliza o "mapa simulado" usado pelas telas de corrida de ambos os perfis, substituindo duplicações anteriores de `MapBackground` por tela. Renderiza uma grade de linhas absolutas rotacionadas sobre `colors.mapBg`. Props: `labelPosition?: 'top'|'bottom'`, `twoLineLabel?: boolean`, `hideLabel?: boolean`, `children?: ReactNode` (overlay de pins/carro/rota). O nome da cidade exibido é hardcoded (`"SÃO JOSÉ DOS CAMPOS"`), não vem de prop/store/API.

---

## Internacionalização (`src/localization/`)

3 idiomas: `pt-BR` (default), `en-US`, `es-ES`, cada um em JSON com o mesmo shape (`common`, `auth`, `passenger`, `driver`). Função `t(locale, 'chave.aninhada')` resolve por dot-notation e retorna a própria chave se não encontrar.

**Estado atual: o sistema existe mas não está conectado a nenhuma tela.** Todas as strings hoje são hardcoded em português diretamente nos componentes, inclusive as telas `LanguageScreen` (driver/passenger), que apenas alternam um `useState` local sem efeito real no idioma exibido.

---

## Segurança — implementado vs. apenas especificado

| Item (do PRD) | Status real no código |
|---|---|
| JWT (decodificação/expiração) | ✅ `core/security/jwt.ts` funcional, mas não plugado no fluxo de refresh (que reage só a 401 via interceptor) |
| Refresh Token | ✅ implementado em `core/api/interceptors.ts` |
| Expo Secure Store | ✅ implementado (`core/storage/secureStore.ts`) |
| Biometria (Face ID / digital) | 🟡 `core/security/biometrics.ts` funcional via `expo-local-authentication`, mas nenhuma tela chama isso ainda |
| Device info / dispositivo físico | ✅ via `expo-device` |
| Proteção Root/Jailbreak | ❌ `isRooted()` sempre retorna `false` — comentário no código diz que exige módulo nativo adicional |
| TLS 1.3 / Certificate Pinning | ❌ nenhum código encontrado — apenas requisito de documento |
| Device Binding | ❌ nenhum código encontrado |
| Rate Limit por endpoint | ❌ responsabilidade de backend, não há backend ainda |

---

## Regras de Importação

| Camada      | Pode importar de                      | Nunca importa de        |
|-------------|---------------------------------------|--------------------------|
| `core/`     | bibliotecas externas                  | `modules/` `shared/` `store/` |
| `shared/`   | `core/`                               | `modules/`               |
| `store/`    | `core/`                               | `modules/`               |
| `modules/*` | `core/` `shared/` `store/` `types/`  | outros `modules/`         |
| `navigation/`| todos                                 | —                         |

---

## Aliases (tsconfig.json / babel.config.js)

```
@/*           → ./src/*
@core/*       → ./src/core/*
@modules/*    → ./src/modules/*
@shared/*     → ./src/shared/*
@store/*      → ./src/store/*
@navigation/* → ./src/navigation/*
@types-app/*  → ./src/types/*
```

(`localization/` é importado via caminho relativo ou `@/localization` — não tem alias dedicado.)

---

## Padrão observado em praticamente todas as telas

- `useTheme()` / `useThemedStyles()` para cores e estilos — 100% de adoção.
- Dados mockados localmente (`useState`/constantes no topo do arquivo) em vez de chamar os `services` reais — mesmo quando o service correspondente existe.
- `<DevNavBar>` presente para navegação manual durante desenvolvimento — remover antes da entrega final.
- Fluxos multi-etapa usam uma máquina de estados local simples (`useState<'fase1'|'fase2'|...>`) em vez de navegação entre telas separadas, quando as fases são rápidas (ex.: upload de documento, saque bancário, objetos perdidos).

---

## Escalabilidade

- **White Label**: troca de `shared/theme/themes/*` e `shared/theme/assets/*` por franquia/cliente — a infraestrutura de temas já suporta isso.
- **Multi-País/Cidade**: hoje resolvido inteiramente em `onboarding/location/CountryScreen.tsx` com dados estáticos; migrar para API é o próximo passo natural (`onboarding.service.ts` já tem os métodos, só não é chamado).
- **Novas telas**: criar pasta dentro do módulo correspondente (`passenger/` ou `driver/`), registrar em `routes.ts` e no Navigator correspondente.
- **100+ telas**: cada tela em seu próprio arquivo dentro da sub-pasta do domínio — padrão já em uso com 43 arquivos no módulo motorista e 33 no de passageiro.
