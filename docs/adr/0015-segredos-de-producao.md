# ADR-0015 — Segredos de produção

- **Status**: Aceito · **Decidido**: 2026-09-24/25 · **Registrado**: 2026-09-25

## Contexto

Achados reais: o `.env.production.example` trazia placeholders ("SUBSTITUIR_POR_…")
com ≥ 32 caracteres que **passavam** na validação de boot; o `METRICS_TOKEN` e a
senha do Redis locais estavam publicados em scripts do repositório; e os 8 segredos
reais de produção existiam numa **única cópia** num notebook.

## Decisão

1. **Boot em produção recusa** (`common/config/production-secrets.ts`): placeholders,
   valores de exemplo conhecidos, segredos já publicados (guardados por SHA-256 em
   `KNOWN_PUBLIC_SECRET_SHA256`, sem repetir o literal), JWT < 32 caracteres e
   `JWT_SECRET == JWT_REFRESH_SECRET`.
2. **Ferramenta versionada, valores nunca** (`scripts/secrets/td-secrets.mjs`):
   gerar, validar, rotacionar (com backup antes), backup cifrado AES-256-GCM em
   **≥ 2 destinos** conferidos, e publicar/puxar de Vault/OpenBao (KV v2).
   Nenhum comando imprime valor.
3. Runbook de rotação por segredo em `doc/SEGREDOS_PRODUCAO.md`.

## Consequências

- ✅ Um `.env` copiado do exemplo sem editar não sobe em produção.
- ✅ Perder o notebook não perde os segredos; vazar um segredo tem roteiro.
- ⚠️ Segredos antigos continuam no histórico do git (rotacionados + bloqueados no
  boot; reescrever histórico foi descartado — quebra clones e não apaga cópias já feitas).
