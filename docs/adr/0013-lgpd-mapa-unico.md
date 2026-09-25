# ADR-0013 — LGPD dirigida por um mapa único de dados pessoais

- **Status**: Aceito · **Decidido**: 2026-09-25 · **Registrado**: 2026-09-25

## Contexto

Exportação (art. 18, V) e exclusão (art. 18, VI) tinham, cada uma, a sua lista de
4 tabelas escrita à mão, e casavam `motoristas.id`/`passageiros.id` com o
`users.id` do titular. Em todo autocadastro do app esses ids são diferentes (o
perfil liga à conta por `user_id`): a exclusão respondia **201** e deixava **68
colunas com dado pessoal** (CPF, CNH, PIX, conta bancária, endereço, foto,
contatos de emergência, cartões, GPS) — provado por varredura no banco real.

## Decisão

- `backend/src/lgpd/lgpd-data-map.ts` é a **fonte única**: cada tabela com dado
  pessoal declara o vínculo com o titular, o que exportar (nunca segredo) e o
  tratamento na exclusão — `ANONIMIZAR`, `EXCLUIR` ou `RETER` com **base legal
  obrigatória** (art. 16: fiscal, segurança, prova de consentimento, registro de
  operações, SAC, trabalhista).
- Titular resolvido por `user_id = U OR id = U` (cobre autocadastro e cadastro legado).
- Exclusão numa **única transação**; revoga a conta (token_version, senha, MFA, biometria).
- Export estruturado (`techdriver.lgpd.portabilidade/v1`); erro de SQL propaga.
- **Autoatendimento**: senha + 2º fator (TOTP ou código por e-mail), desafio de
  uso único, lockout, cota 3/24 h no banco, auditoria na mesma transação.
- **Cobertura verificável**: a varredura `scripts/audit/lgpd-sweep` falha se surgir
  coluna que referencia pessoa sem estar no mapa ou em `REFERENCIAS_CLASSIFICADAS`.

## Consequências

- ✅ 0 coluna com PII órfã após exclusão (varredura de todas as colunas texto/jsonb).
- ⚠️ Retidos por base legal: endereço de origem/destino da corrida, chave PIX do
  saque pago e mensagens da corrida — pseudonimizados pelo perfil anonimizado.
- ⚠️ Tabela nova com dado pessoal exige entrada no mapa (a varredura cobra).
