# ADR-0005 — Rate limit em camadas

- **Status**: Aceito · **Decidido**: 2026-08/09 (certificação nacional P2, TD-M06, fechamento 2026-09-22/25) · **Registrado**: 2026-09-25

## Contexto

Três problemas distintos apareceram nas auditorias:

1. **CGNAT**: o throttler por IP punia milhares de usuários de celular que saem pelo
   mesmo IP da operadora (achado real na certificação nacional).
2. **Força bruta distribuída**: limite por IP não para um ataque de muitos IPs
   contra **uma** conta.
3. **Rotas sensíveis sem teto próprio**: `change-password`, `mfa/setup`, ajustes de
   carteira aceitavam o limite global (300/min).
4. `@nestjs/throttler` guarda contagem **em memória por réplica** — com 3 réplicas,
   "3 por dia" vira 9.

## Decisão

| Camada | Onde | Para quê |
|---|---|---|
| `PerUserThrottlerGuard` global (300/min) | rastreia pelo `sub` do JWT; IP só para anônimo | proteção geral sem punir CGNAT |
| `@Throttle` por rota sensível | login 20/min, verify-password/change-password/verificação MFA 5/min, MFA setup 10/min, forgot 3/min, ajuste de carteira 10/min, export LGPD 5/min | superfícies de credencial e dinheiro |
| Lockout progressivo (`LoginThrottleService`, Redis) | por conta: 5 falhas → 15 min, 10 → 1 h, 15 → 24 h; chaves separadas p/ senha, MFA, biometria, export LGPD | força bruta distribuída contra uma conta; vale em todas as réplicas |
| Cota exata no Postgres | `pg_advisory_xact_lock` + contagem (ex.: 3 exports LGPD/24 h) | limites de negócio/legais que não podem ser multiplicados por réplica |

## Consequências

- ✅ Um usuário legítimo atrás de CGNAT não é afetado pelo vizinho.
- ✅ Redis fora do ar: lockout cai para memória local (nunca derruba o login), com `commandTimeout` de 800 ms para Redis congelado.
- ⚠️ Os `@Throttle` continuam por réplica (aceitável: são a 1ª linha; o que precisa ser exato usa a camada 4).
