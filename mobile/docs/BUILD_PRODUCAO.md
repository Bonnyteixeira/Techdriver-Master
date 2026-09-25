# Build de produção do app — do zero ao `eas build`

> Tudo que é código já está pronto (2026-09-25). Os passos abaixo são as ações
> que dependem de você: domínio no ar, chave do Maps, conta EAS/lojas.

## 0. Uma vez: ferramentas

```bash
npm i -g eas-cli          # ≥ 16 (o eas.json exige; testado com o schema da 24.8)
eas login
cd mobile && eas init     # só se o projeto EAS ainda não existir (projectId já está no app.config.js)
```

## 1. Certificate pinning — quando `api.techdriver.com.br` estiver no ar com o certificado real

```bash
cd mobile
npm run pins:aplicar            # lê a cadeia REAL servida pelo domínio e grava os pins
npm run pins:verificar          # confere: ≥ 2 pins, iOS = Android, algum pin casa com o servidor
git add config/api-pins.json android/app/src/main/res/xml/network_security_config.xml
git commit -m "chore(mobile): pins reais do certificado de produção"
```

- **O que é pinado**: intermediário(s) + raiz da cadeia validada + uma **raiz de backup**
  (ISRG Root X2 quando a cadeia é X1). **Nunca a folha**: o Caddy troca a chave da
  folha a cada renovação Let's Encrypt (~60 dias) e o LE sorteia entre vários
  intermediários — pinar a folha derrubaria todos os apps instalados.
- **Fonte única**: `config/api-pins.json` (iOS, lido pelo `app.config.js`) e o
  `<pin-set>` do Android são escritos juntos pelo script; `verificar` falha se divergirem.
- **Trava de segurança**: o hook `eas-build-pre-install` roda `pins.mjs checar-build`
  em todo build EAS. No profile `production` (`TD_EXIGIR_PINS_REAIS=1`) um pin
  placeholder **bloqueia o build**; em `preview` só avisa.
- **Validade**: o `<pin-set>` do Android expira em 1 ano (`--expiracao` muda). Depois
  disso o Android para de exigir o pin (falha aberta, por desenho do Android) —
  rodar `pins:aplicar` de novo e publicar versão antes disso. `verificar` avisa
  quando faltam < 30 dias.
- Mudou de CA/provedor de certificado? Rode `pins:aplicar` e publique o app **antes**
  de trocar o certificado no servidor (os dois pins de raiz dão a folga para isso).

## 2. Chave do Google Maps — checklist de restrição (GCP Console)

Console → *APIs e serviços* → *Credenciais*. Use **uma chave por plataforma**
(o painel web usa outra, com restrição por HTTP referrer).

**Chave Android** (`MAPS_API_KEY`):
- [ ] *Restrições de aplicativo* → **Apps Android** → adicionar 3 impressões SHA-1 com o pacote `com.techdrivermobile`:
  - [ ] SHA-1 da **chave de upload do EAS**: `eas credentials -p android` → *Keystore* → SHA1 Fingerprint
  - [ ] SHA-1 da **chave de assinatura do Google Play**: Play Console → *Integridade do app* → *Assinatura de apps*
  - [ ] (dev) SHA-1 da debug: `keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android`
- [ ] *Restrições de API* → **somente** *Maps SDK for Android*

**Chave iOS** (`EXPO_PUBLIC_MAPS_API_KEY` no build iOS):
- [ ] *Restrições de aplicativo* → **Apps iOS** → bundle ID `com.techdrivermobile`
- [ ] *Restrições de API* → **somente** *Maps SDK for iOS*

**Nas duas**: [ ] alerta de orçamento no Billing · [ ] cota diária por API em *Cotas* (teto de gasto em caso de vazamento).

Registrar as chaves no EAS (nunca no repositório):

```bash
eas env:create --environment production --name MAPS_API_KEY            --value "<chave android>" --visibility sensitive
eas env:create --environment production --name EXPO_PUBLIC_MAPS_API_KEY --value "<chave ios>"     --visibility sensitive
```

(`android/` é nativo e commitado — o `expo prebuild` não roda no EAS — por isso o
Android lê `MAPS_API_KEY` via `android/app/build.gradle`, não o `app.config.js`.)

## 3. Build

```bash
cd mobile
npm run preflight:producao                          # pins vs servidor + recursos Android + versões Expo
eas build --profile production --platform android   # AAB assinado com a chave de upload do EAS
eas build --profile production --platform ios       # exige Apple Developer ($99/ano)
```

| Profile | Saída | Uso |
|---|---|---|
| `preview` | APK interno | testes do dia a dia (comportamento de antes, inalterado) |
| `production` | AAB (Android) / IPA de loja (iOS) | lojas; API de produção fixa; pins obrigatórios |
| `production-apk` | APK interno com a config de produção | testar o build de produção instalando direto no celular |

- Versão: `appVersionSource: remote` + `autoIncrement` — o EAS numera sozinho.
- Assinatura Android: no EAS as credenciais remotas substituem o `signingConfig`.
  **Build de release local** (`./gradlew bundleRelease`) ainda assina com a
  `debug.keystore` — nunca publique um artefato gerado localmente.

## 4. Envio para as lojas

```bash
eas submit --profile production --platform android   # trilha interna, rascunho (eas.json)
```

Antes do 1º envio: criar o app no Play Console, enviar **um** AAB manualmente
(exigência do Google) e cadastrar a *service account* do Google Play em
`eas credentials -p android`. iOS: criar o app no App Store Connect e rodar
`eas submit -p ios` (pede `ascAppId`/Apple ID na primeira vez).

## Evidência — 2026-09-25

| Teste | Resultado |
|---|---|
| `pins extrair` contra site real Let's Encrypt | ✅ hashes da folha e do intermediário **idênticos** ao pipeline `openssl … dgst -sha256 \| base64`; ISRG Root X1/X2 iguais aos valores públicos |
| `pins aplicar` (em cópias) | ✅ 4 pins (YR1, Root YR, ISRG Root X1, backup ISRG Root X2), XML Android válido, JSON iOS consistente |
| `pins verificar` contra o próprio host / contra host de outra CA / com Android≠iOS | ✅ passa / ❌ "o app NÃO conectaria" / ❌ "pins divergem" |
| Hook `eas-build-pre-install` com placeholders | ✅ `production` bloqueado (exit 1) · `preview` só avisa (exit 0) |
| `eas.json` | ✅ resolvido pelo parser oficial `@expo/eas-json` 24.8.0 (todos os profiles × plataformas) |
| `npx expo config` | ✅ `ios.bundleIdentifier` e `android.package` = `com.techdrivermobile`; ATS lendo os pins do JSON |

Observação: o Let's Encrypt já serve a hierarquia nova (`YR1 → Root YR → ISRG Root X1`)
— exatamente o tipo de troca que quebraria um app com pin só no intermediário antigo.
