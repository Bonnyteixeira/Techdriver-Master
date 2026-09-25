# ADR-0004 — Senhas com Argon2id e limitador de concorrência

- **Status**: Aceito · **Decidido**: 2026-08 (Operação Zero Pendências, achado A-3) · **Registrado**: 2026-09-25

## Contexto

`doc/SECURITY_ARCHITECTURE.md` exige Argon2id. Existiam hashes bcrypt legados. E
Argon2id é propositalmente caro em CPU e memória: sob pico de login (ou ataque de
credential stuffing), verificações simultâneas sem limite saturavam o event loop
e derrubavam a API inteira — não só o login.

## Decisão

- Novas senhas: **Argon2id** (`common/utils/password.util.ts`). bcrypt só é aceito
  para verificar hash legado, e é regravado em Argon2id no próximo login.
- `argon2Limiter`: fila de concorrência com teto (`ARGON2_MAX_CONCURRENCY`) e
  tempo máximo de espera; acima disso a requisição falha rápido (503) em vez de
  enfileirar indefinidamente.
- Política de senha por tenant (RH): força mínima, troca obrigatória no 1º acesso.

## Consequências

- ✅ Resistência a GPU/ASIC muito maior que bcrypt.
- ✅ Pico de login degrada só o login, não o resto da API.
- ⚠️ Custo de CPU por login — dimensionar vCPU considerando pico de autenticação.
