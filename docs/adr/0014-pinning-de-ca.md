# ADR-0014 — Certificate pinning de CA, não do certificado folha

- **Status**: Aceito · **Decidido**: 2026-09-25 · **Registrado**: 2026-09-25

## Contexto

O app tinha a infraestrutura de pinning (Android `network_security_config.xml`,
iOS `NSPinnedCAIdentities`) com hashes placeholder, e a instrução documentada
gerava o hash do certificado **folha**. Mas:

- o Caddy renova o certificado Let's Encrypt a cada ~60 dias e, por padrão, com
  **chave nova** → pin na folha derruba todos os apps instalados na renovação;
- o Let's Encrypt emite a partir de vários intermediários sorteados e trocou a
  hierarquia em 2026 (`YR1 → Root YR → ISRG Root X1`, observado em 2026-09-25);
- `NSPinnedCAIdentities` (iOS) só aceita hash de CA.

## Decisão

Pinar os **SPKI das CAs** da cadeia validada (intermediários + raiz) **mais uma raiz
de backup de outra hierarquia** (ISRG Root X2 quando a cadeia é X1). Os pins são
gerados por `mobile/scripts/pinning/pins.mjs aplicar` a partir da cadeia **real**,
gravados de uma vez em `mobile/config/api-pins.json` (iOS) e no `<pin-set>` do
Android. O hook `eas-build-pre-install` bloqueia build `production` com placeholder.

## Consequências

- ✅ Renovação de certificado não quebra o app; troca de intermediário também não.
- ⚠️ Protege contra CA maliciosa instalada no aparelho, mas não contra emissão
  indevida pela própria cadeia ISRG — trade-off aceito.
- ⚠️ `<pin-set expiration>` de 1 ano: republicar o app com pins renovados antes disso.
