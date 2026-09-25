# Política de Segurança

## Como reportar uma vulnerabilidade

**Não abra issue pública.** Use um destes canais privados:

1. **GitHub → aba *Security* → *Report a vulnerability*** (Private Vulnerability Reporting).
2. E-mail **security@techdriver.com.br** — criptografe com PGP se o conteúdo tiver
   dados pessoais ou credenciais.

Inclua: componente/rota, passos para reproduzir, impacto observado e, se possível,
uma prova de conceito mínima. **Não** acesse, altere ou exfiltre dados de outros
usuários além do estritamente necessário para demonstrar o problema.

| Etapa | Prazo |
|---|---|
| Confirmação de recebimento | até 2 dias úteis |
| Triagem e severidade (CVSS 3.1) | até 5 dias úteis |
| Correção — crítica / alta | 7 / 30 dias |
| Correção — média / baixa | 90 dias / próximo ciclo |

Pesquisa feita de boa-fé, dentro destas regras, não será objeto de ação legal
(*safe harbor*). Fora de escopo: ataques de negação de serviço volumétricos,
engenharia social contra a equipe, e relatórios só de *scanner* sem impacto demonstrado.

**Versões suportadas**: apenas a branch `main` (o que está em produção).

## O que já está implementado

Resumo — o porquê de cada item está nos ADRs.

- **Isolamento multi-tenant** fail-closed na aplicação + RLS como 2ª camada; cerca de
  RBAC no CI: **886/886 rotas sob `RolesGuard` com papel declarado** ([ADR-0001](docs/adr/0001-multi-tenancy-schema-compartilhado.md)).
- **Autenticação**: Argon2id com limitador de concorrência; JWT 15 min + refresh 7 d
  com `token_version` (revogação imediata); MFA TOTP obrigatório para papéis da
  Matriz; lockout progressivo por conta ([ADR-0004](docs/adr/0004-senhas-argon2id.md), [ADR-0005](docs/adr/0005-rate-limit-em-camadas.md)).
- **Segredos em repouso**: tokens e códigos só como hash; segredos de terceiros
  cifrados na coluna (AES-GCM, rotação por chave dupla) ([ADR-0003](docs/adr/0003-hash-de-tokens-em-repouso.md)).
- **Banco**: papel de aplicação sem DDL; trilha de auditoria imutável com hash-chain
  verificada a cada deploy ([ADR-0006](docs/adr/0006-auditoria-imutavel-hash-chain.md), [ADR-0011](docs/adr/0011-menor-privilegio-banco.md)).
- **Borda**: TLS automático (Caddy), HSTS, `nosniff`, `X-Frame-Options: DENY`;
  firewall do host bloqueia qualquer porta de container fora 80/443; SSRF com IP fixado.
- **LGPD**: exportação e exclusão dirigidas por mapa único; autoatendimento com
  senha + 2º fator ([ADR-0013](docs/adr/0013-lgpd-mapa-unico.md)).
- **App**: certificate pinning de CA, SecureStore fora do backup do Android ([ADR-0014](docs/adr/0014-pinning-de-ca.md)).
- **Operação**: boot recusa segredos fracos/publicados; backup com PITR e cópia
  offsite cifrada no cliente; scripts de auditoria travados contra produção.

## Histórico de auditorias

Cada gate testou o módulo **contra Postgres e API reais** (concorrência, IDOR/cross-tenant,
fuzzing, carga, caos) além da suíte unitária. Relatórios em `docs/audits/` e
`backend/scripts/audit/`.

| Quando | Escopo | Resultado |
|---|---|---|
| 2026-08 | Revisão de RBAC da plataforma | enum de papéis limpo, *fail-open* eliminado, 100% das rotas com papel |
| 2026-08 | Remediação go-live | 1 crítico, 14 altos, 17 médios corrigidos |
| 2026-08 | Motoristas · Passageiros/Corridas · Veículos · Categorias · Corridas · Central Urbana | 20 · 15 · 14 · — · — · 7 achados corrigidos; aceite de corrida atômico |
| 2026-08 | Financeiro (k6) · Gestão Operacional | 13 achados (9 críticos) · IDOR + WebSocket + restart sob carga |
| 2026-09 | Central de Atendimento | reprovado → remediado → gate final sem ressalvas (race condition, CSV injection) |
| 2026-09 | Pagamentos (Gate 6 + Chaos 7) · Controladoria (Gates 1–6) | chaos físico 9/9 · snapshot linearizável, PITR, menor privilégio, auditoria imutável |
| 2026-09 | Contabilidade / Portal Contábil B2B · Corporativo · Marketplace | papel contador dedicado, grants multi-franquia · faturamento derivado · estoque atômico |
| 2026-09 | Analytics (Gates 10–12.1) | vazamento multi-tenant corrigido; rollups; réplica |
| 2026-09 | Recursos Humanos · IA & Insights | ofensivo 47/47 · 54/54 (vazamento de `/cities` corrigido) |
| 2026-09 | Segurança & Risco (Gate 1.0 + Final) | LGPD cross-tenant e botão de pânico corrigidos; 37/37 |
| 2026-09 | Mapa de Calor · Tarifas Dinâmicas · Cercas · Central de Despacho | aprovados (despacho: configuração passou a valer no motor real; IDOR e mass-assignment fechados) |
| 2026-09 | Central de Comunicação · Central de Suporte | aprovados sem ressalvas (RBAC, buffer WS, lock de mensagem) |
| 2026-09 | Central Operacional Live · Serviços Personalizados | 🟡 aprovados **com ressalvas** (ver riscos abaixo) |
| 2026-09-22 → 24 | Fechamento pré-deploy (identidade, acesso, governança, backup) | MFA reemitível, SSRF por DNS rebinding, token de reset em claro, chaves de IA expostas a franquia, backup não atômico — corrigidos |
| **2026-09-25** | **Fechamento — varredura de regressão** de todo arquivo alterado desde 22/09 (75 commits, 469 arquivos) | ver abaixo |

### Fechamento de 2026-09-25

- **Crítico corrigido**: exclusão LGPD deixava **68 colunas de PII** de titulares de
  autocadastro — agora **0**, provado por varredura de todas as colunas texto/jsonb.
- **Endurecido**: `GET /ai/logs` deixou de depender só do `@Roles` para o escopo de tenant.
- **Pego pela cerca de CI**: controller novo sem declaração de papel — corrigido antes do merge.
- Revisados sem regressão: autenticação/MFA/biometria, SSRF (provado no Node 20 contra
  Google/Stripe e contra `127.0.0.1`, `[::1]`, `169.254.169.254`), settings, storage,
  validadores de anexo/imagem, e-mails, carteira/saques, marketplace, ratings,
  cobrança, painel operacional, workflows de CI/CD.
- **Suíte completa, rodada única no commit final**: **228/228 suítes · 3.289/3.289 testes**;
  `tsc` e lint sem erro (backend e frontend); build de produção do frontend e do backend OK.

## Riscos residuais conhecidos

| Risco | Mitigação atual | Próximo passo |
|---|---|---|
| Painel guarda access/refresh token em `localStorage` e **não há Content-Security-Policy** | escape de saída do React 19 (bloqueia `javascript:`), validação de anexos no backend | CSP em modo *report-only* no Caddy → estrita; depois refresh token em cookie `HttpOnly` |
| RLS instalado mas **inerte** (fase A) | isolamento na aplicação, fail-closed, 100% das rotas cobertas | ligar o interceptor (fase B) e cortar o bypass (fase C) |
| Central Operacional Live e Serviços Personalizados com ressalvas de gate | achados críticos corrigidos | fechar as fases pendentes dos gates |
| Segredos antigos no histórico do git | rotacionados e bloqueados no boot por hash | — (reescrita de histórico descartada) |
| Release Android **local** assina com `debug.keystore` | EAS injeta a chave de upload real | nunca publicar artefato gerado localmente |
| Worker do Jest não encerra limpo (vazamento de *teardown* em algum spec) | não afeta resultado | investigar com `--detectOpenHandles` |
