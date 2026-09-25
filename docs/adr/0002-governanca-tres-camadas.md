# ADR-0002 — Governança Matriz × Franqueado em três camadas

- **Status**: Aceito · **Decidido**: 2026-08 · **Registrado**: 2026-09-25

## Contexto

A Matriz controla a plataforma e homologa franquias; o franqueado decide o negócio
local. Versões anteriores misturavam "a franquia tem o módulo?", "quem pode
configurar este tenant?" e "este usuário pode ver esta tela?" num só campo, e uma
franquia chegou a ficar **impossível de ativar** (o preset do wizard não liberava
`categorias`, pré-requisito da homologação).

## Decisão

Três camadas independentes, nunca misturadas:

1. **Módulo** — `Tenant.enabledModules[id].habilitado` (wizard de franquia),
   aplicado por `ModuleAccessGuard` no backend e na Sidebar. Infraestrutura que
   toda franquia precisa (`categorias`, `dashboard-corporativo`,
   `gestao-operacional`, `contabilidade`) fica em `MODULOS_SEMPRE_LIBERADOS`.
2. **Autoridade/escopo** — papéis Matriz escolhem o tenant (`?tenantId=`);
   papéis de franquia são travados no JWT. Um `@Roles` de escrita nunca lista
   `TENANT_ADMIN` sem `MASTER_ADMIN`.
3. **Permissão de usuário** — `User.permissoes` (Cargos/RH), snapshot editável.

**Preços, tarifas, tarifa dinâmica, cupons e cashback pertencem ao franqueado.**
Não existe tabela central de preços nem faixa obrigatória da Matriz.

## Consequências

- ✅ Cada pergunta de acesso tem um único lugar para ser respondida e auditada.
- ✅ Tenant sem `enabledModules` (legado) fica aberto, não travado — sem lockout acidental.
- ⚠️ Centralizar preço no futuro exige decisão de produto explícita e novo ADR.
