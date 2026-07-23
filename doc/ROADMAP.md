# Roadmap de Desenvolvimento — TechDriver

> Gerado a partir da análise cruzada entre a documentação de produto (`doc/*.md`) e o estado real do código (frontend `frontend/src/modules/*`, backend `backend/src/*`) em 2026-07-22. Este documento é o plano de trabalho vivo — atualize as caixas de seleção conforme as fases avançam.

## Diagnóstico resumido

- O **backend está estruturalmente mais avançado do que o frontend consegue expor**: existem módulos NestJS completos e migrados (`master`, `contracts`, `pricing-rules`, `ratings`, `audit-logs`, `branding`, `ai`, `lgpd`, `siem`, `i18n`, `franchisees`) que nenhuma tela do painel consome hoje.
- O **frontend novo tem 30 módulos e todas as subpáginas já construídas visualmente**, mas apenas 1 módulo (`categorias`) é 100% real. 16 são mistos (CRUD principal real + abas avançadas mockadas) e 13 são protótipo puro.
- `franquias` — o núcleo do modelo de negócio multi-tenant/franqueado — está **100% hardcoded** no frontend (`modules/franquias/data.ts`), apesar do backend ter `franchisees` e `/master/franchises` prontos.
- `marketplace` é o módulo com maior distância entre ambição de tela e realidade de banco: produtos/serviços/pedidos/cursos/seguros/convênios/ofertas/assinaturas não têm nenhuma entidade/migration correspondente (só `marketplace_partners` existe de verdade).
- A documentação nova (`doc/`) diverge do código em pontos que precisam de decisão explícita antes de codar em cima deles — ver Fase 0.

## Saneamento do backend (2026-07-22/23) — concluído

Rodar o backend de verdade contra um banco migrado do zero (em vez de assumir que `nest build`/testes unitários mockados bastam) revelou que o schema real havia se desviado silenciosamente das entidades por muito tempo — o projeto rodava historicamente com `synchronize: true` em pelo menos um caminho (script de seed), o que mascarava a divergência sempre que alguém resetava o banco localmente. Isso foi saneado por completo, não parcialmente:

- **Causa raiz nº 1** — `ModuleAccessGuard` quebrava o boot do backend porque `TenantsModule` não era `@Global()`. Corrigido.
- **Causa raiz nº 2** (o bug relatado pelo usuário — "salvei a chave do Google Maps e não funcionou") — usuários `MASTER_ADMIN`/`SUPER_ADMIN` têm `tenantId = null` (são globais), mas a tabela `settings` exigia `tenant_id NOT NULL`. Todo `PUT /settings` desses papéis falhava em silêncio (o frontend engolia o erro). Corrigido: `tenant_id` agora aceita `NULL` = configuração global da plataforma, com merge automático (global + override por franquia) em `SettingsService`.
- **Causa raiz nº 3** — `backend/src/database/seeds/run-seeds.ts` criava sua própria `DataSource` com `synchronize: true`, alterando o schema por fora do histórico de migrations toda vez que alguém rodava `npm run seed`. Trocado para reusar `typeorm.config.ts` (`synchronize: false`) — o seed agora depende de `migration:run` já ter rodado, como deveria ser desde o início.
- **Reconciliação de schema completa**: com o ponto acima corrigido, uma varredura automatizada (entidade × `information_schema.columns`) comparou as 34 entidades do projeto contra o banco real. Achou 15 tabelas divergentes (`motoristas`, `veiculos`, `passageiros`, `cities`, `franchisee_royalties`, `driver_billing_plans`, `ai_logs`, `audit_logs`, `cupons`, `consent_records`, `lgpd_requests`, `driver_documents`, `notifications`, `pricing_rules`, `ratings`, `siem_events`, `tracking_locations`, `wallets` — algumas migrations antigas modelavam um conceito completamente diferente do que a entidade atual usa, ex.: `franchisee_royalties` era um "lançamento mensal calculado" e virou "configuração ativa de royalty"). Cada `DROP COLUMN` foi conferido por grep contra `src/` antes de entrar na migration, pra não remover nada que algum service ainda lesse via SQL bruto — foi assim que se achou que `tracking.service.ts` ainda consultava `l.lat`/`l.lng` em uma raw query mesmo com a entidade já usando `latitude`/`longitude` (também corrigido). Duas migrations novas: `1700000014000-AlterOperationalTablesMatchEntities` e `1700000015000-AlterRemainingTablesMatchEntities`. **Nova varredura após aplicar: 0 divergências.**
- **Bugs de runtime achados testando toda rota GET do backend ao vivo** (58 rotas, extraídas automaticamente de todos os 35 controllers): `GET /tracking/drivers/online` quebrava com `syntax error at or near "DISTINCT"` — `.select('DISTINCT ON (...)')` não é a forma correta de fazer `DISTINCT ON` no QueryBuilder do TypeORM; trocado pelo método nativo `.distinctOn([...])`. `GET /notifications` quebrava para usuários sem tenant (master) porque o controller usava `tenantId ?? 'global'` como fallback — a string `"global"` não é um UUID válido; corrigido para omitir o filtro de tenant quando o usuário é global, em vez de forçar um valor inválido.
- **Verificação sistemática de ordenação de rotas** em todos os 35 controllers (rota parametrizada tipo `:id` declarada antes de uma rota literal do mesmo verbo "engole" a literal — bug clássico do NestJS): 0 conflitos encontrados.
- **Suíte de testes**: as 3 suítes que já falhavam antes de qualquer mudança desta sessão (`payments` — faltava mock de `AsaasService`; `auth` — teste esperava um `tempToken` que o fluxo de "MFA pendente" nunca emite; `marketplace` — fixture de teste desatualizada em relação à entidade) foram corrigidas. **Resultado final: 22/22 suítes, 282/282 testes, `tsc` limpo, `nest build` limpo.**
- **Achado documentado, não corrigido nesta sessão**: `npm run lint` no backend referencia um `eslint` que nunca foi instalado/configurado no projeto (sem dependência no `package.json`, sem arquivo de config) — mesma situação no frontend (nenhum script de lint). Configurar ESLint é um item separado, não uma correção de bug.

## Fase 0 — Reconciliação de fontes de verdade (curta, sem código pesado)

Decisões que precisam ser tomadas antes de expandir o backend, para não codificar em cima de specs desatualizadas:

- [ ] **ORM**: `DATABASE_SCHEMA.md` cita Prisma como oficial; o código real usa **TypeORM** (`synchronize: false`, migrations versionadas). Manter TypeORM — atualizar a doc ou marcá-la como aspiracional/desatualizada nesse ponto.
- [ ] **Enum de Roles**: `backend/src/roles/roles.enum.ts` (MASTER_ADMIN, SUPER_ADMIN, FINANCIAL_ADMIN, SUPPORT_ADMIN, AUDITOR_ADMIN, TENANT_ADMIN, MANAGER, FRANCHISEE, DRIVER, PASSENGER) diverge dos três esquemas de papéis citados em `PERMISSIONS.md`, `PERMISSIONS_MATRIX.md` e `DATABASE_SCHEMA.md` (nenhum bate entre si). Escolher um único enum canônico (recomendação: manter o enum do código como base e mapear a matriz de permissões da doc para ele).
- [ ] **Ciclo de vida da corrida**: `corrida.entity.ts` usa `SOLICITADA → BUSCANDO_MOTORISTA → MOTORISTA_ACEITO → MOTORISTA_A_CAMINHO → MOTORISTA_CHEGOU → EM_ANDAMENTO → FINALIZADA/CANCELADA`; `BUSINESS_RULES.md` e `DATABASE_SCHEMA.md` usam nomenclaturas mais curtas e diferentes entre si. Manter o enum do código como oficial.
- [ ] **Política de MFA**: `SECURITY.md`/`PERMISSIONS.md` exigem MFA obrigatório para Super Admin/Admin Matriz/Financeiro/Pagamentos/Integrações/Jurídico/Contabilidade. O código atual permite `MASTER_ADMIN` sem MFA configurado. Definir a regra definitiva (provavelmente reverter a exceção, ou restringi-la a ambiente de dev).
- [ ] **Escopo de integrações do MVP**: a doc cita 20+ provedores possíveis (7 gateways de pagamento, 3 provedores de IA, 3 de SMS, 3 de storage, etc.). Definir explicitamente quais entram na v1 (sugestão: 1 gateway — Asaas, já tem `.env` pronto —, WhatsApp oficial, Google Maps, Resend, Firebase, Gemini — todos já citados no `.env.example`).

## Fase 1 — Plataforma & Integrações (ponto de partida solicitado)

- [x] **Google Maps — chave global**: já funcional ponta a ponta. `plataforma-integracoes/pages/google-maps` salva via `settingsService` → `PUT /settings` → tabela `settings` (migrada). Ação necessária: nenhuma no código — só subir backend + Postgres e colar a chave na UI (`Plataforma & Integrações → Google Maps`).
- [ ] Confirmar que o backend efetivamente usa `GOOGLE_MAPS_API_KEY` do `.env`/tabela `settings` em algum lugar de geocodificação/rotas do lado servidor (hoje o uso encontrado é só no frontend, para renderizar mapas com `@react-google-maps/api`).
- [ ] Migrar as demais abas de `plataforma-integracoes` (WhatsApp, Gateways, IA, White Label, App Mobile, Monitoramento) de `plataforma-integracoes-mock.service.ts` para serviços reais, reaproveitando o que já existe no backend: `branding` (White Label), `ai` (IA), `settings` (chaves genéricas). Gateways/WhatsApp precisam de modelagem nova (ver Fase 3).

## Fase 2 — "Ligar os fios": trocar mock por real onde o backend já existe (ganho rápido)

Prioridade alta — sem necessidade de nova modelagem de dados, só troca de service no frontend + endpoints faltantes pontuais no controller:

1. [x] **`franquias`** (crítico) — módulo inteiro (Listagem, Detalhes e Cadastro) ligado a dados reais, sem mock:
   - **Listagem/Detalhes**: `franchisees.service.ts` → `/master/franchises`, `/tenants/:id`, `/master/tenants/:id/{activate,suspend,block}`, `/franchisees/royalty/:tenantId`, `/franchisees/:tenantId/{dashboard,financial}`, `/users?tenantId=`, `/audit-logs?tenantId=` (novo controller — o service já existia, só faltava o endpoint).
   - **Cadastro** (wizard de 11 etapas, mantido como está por decisão do usuário — reflete a spec de `doc/FRANCHISE_OPERATION_MANUAL.md`/`doc/MASTER_MODULES_SPECIFICATION.md`): backend estendido em vez de reduzir o formulário —
     - `Tenant`: + responsável legal (nome/CPF/RG/e-mail/telefone), endereço estruturado (CEP/número/complemento/bairro), razão social, inscrições estadual/municipal, `enabledModules` (JSONB com o mapa de módulos/itens liberados por franquia).
     - `FranchiseeRoyalty` (agora também representa o contrato comercial franquia↔Matriz): + `setupFee`, `monthlyFee`, `contractTerm`, `startDate`, `renewalDate`, `autoRenew`.
     - `DriverBillingPlan` (modelo de operação/cobrança dos motoristas — etapa 5 do wizard): + `secondaryValue` (para HYBRID) e `paymentConfig` (JSONB com meios de pagamento/parcelamento/repasse de juros).
     - Migration `1700000012000-AlterFranchiseWizardFields`.
     - Novo `GET/PUT /master/tenants/:id/settings` no `MasterController` (reaproveita `SettingsService` já existente) para a Matriz gravar as credenciais de integração (Google Maps/Gateway/WhatsApp/IA) de **qualquer** franquia, não só da própria.
     - Novo `POST /master/integrations/google-maps/test`: valida a chave do Google Maps com uma chamada real ao Geocoding API — não é mock.
     - Submit final do wizard agora orquestra: `createFranchise` → `configurarRoyalty` → `billingPlansService.create` → `putTenantSettings` → `createFranchiseAdmin` (usuário admin real via `/users`, senha com a mesma validação de complexidade do backend).
   - **Gaps fechados** (nada de aviso "indisponível" fingindo funcionar):
     - Novo módulo `backend/src/integrations/` (`IntegrationsController`/`IntegrationsService`) faz chamadas reais aos provedores para validar credenciais: Google Maps (Geocoding API), gateways (Asaas `/finance/balance`, Mercado Pago `/users/me`, Pagar.me `/core/v5/balance`, Stripe `/v1/balance`), IA (OpenAI `/v1/models`, Anthropic `/v1/models`, Gemini `/v1beta/models`, OpenRouter `/v1/auth/key`) e WhatsApp (Evolution API `/instance/fetchInstances`, Z-API `/status`, Meta Cloud API `graph.facebook.com/me`). Só o provedor genérico "Outro" (sem contrato de API conhecido) fica sem validação automática — honestamente, porque não existe uma forma genérica de testar uma API desconhecida, não por preguiça de implementar.
     - Pareamento por QR Code real para Evolution API e Z-API: `POST /master/integrations/whatsapp/qr` cria/conecta a instância e devolve o QR Code em base64 (imagem real, renderizada no wizard); `GET /master/integrations/whatsapp/qr-status` é consultado a cada 4s pelo frontend até a sessão conectar. Meta Cloud API não suporta QR (não é assim que a API oficial funciona) — a UI explica isso em vez de fingir.
     - `Tenant.enabledModules` agora é **aplicado de verdade**: `ModuleAccessGuard` (`backend/src/common/guards/module-access.guard.ts`) + decorator `@RequireModule('id')`, registrado globalmente via `AccessControlModule`. Aplicado nos 9 controllers que já existem e mapeiam 1:1 para um id do wizard: `motoristas`, `veiculos`, `passageiros`, `corridas`, `service-categories`(`categorias`), `payments`(`pagamentos`), `contracts`(`juridico-contratos`), `cupons`(`marketing-promocoes`), `marketplace`. Papéis de Matriz (`ADMIN_ROLES`) sempre passam; uma franquia sem `enabledModules` configurado (nunca passou pelo wizard) fica liberada por padrão, para não quebrar tenants existentes. Módulos do wizard sem controller ainda (RH, contabilidade, despacho, etc.) não têm o que guardar — isso é a Fase 3, não uma falha de permissão.
   - Branding (appName/logoUrl/cores/iconUrl/splashUrl) editável tanto no wizard quanto na aba White Label de Detalhes.
2. [x] **`dashboard-corporativo`**: os dados já eram reais (não inventados), mas agregados no navegador com `limit: 500` por chamada — em qualquer rede com mais de 500 corridas/pagamentos os totais de Evolução da Rede, Receita e Ranking de Franquias ficavam matematicamente errados. `/master/dashboard` e `/master/financial` (citados originalmente aqui) acabaram não servindo — são endpoints simples demais (só totais atuais, sem série histórica/ranking/crescimento). Criado `backend/src/dashboard/` (`DashboardController`/`DashboardService`, rotas `GET /dashboard-corporativo/{executivo,evolucao,corridas,receita,categorias,ranking-franquias,crescimento,resumo-financeiro,alertas,atividades}`) com agregação 100% em SQL (`SUM`/`COUNT`/`GROUP BY`, buckets via `UNNEST ... WITH ORDINALITY`), sem truncamento. Aberto a qualquer usuário autenticado — Matriz vê a rede inteira ou uma franquia via `?tenantId=`, franquia só vê a própria (tenantId do JWT, ignora o query param). De caminho, corrigidos dois bugs pré-existentes no mesmo caminho de dados: `GET /cities/stats` ignorava `tenantId` (toda franquia via contagem global de cidades) e não tinha o campo `ativas` que o frontend já esperava; e o mesmo endpoint exigia papel de Matriz, bloqueando franquias de ver o próprio card "Cidades Operando". `frontend/src/services/dashboard-corporativo.service.ts` (novo, real) substitui `dashboard-corporativo-mock.service.ts`/`analytics-mock.service.ts` só em `DashboardCorporativo.tsx` — o módulo `analytics` (ainda protótipo) continua usando os mocks antigos, não foi tocado. `financeiro` continua pendente (não teve tempo nesta sessão).
3. [ ] **`juridico-contratos`**: trocar `juridico-mock.service.ts` por `contracts.service.ts` (`/contracts`, já real).
4. [ ] **`tarifas-dinamicas`**: trocar `data.ts` local por `pricing.service.ts` (`/pricing-rules`, já real e não usado).
5. [ ] **Avaliações** (`motoristas/avaliacoes`, `passageiros/avaliacoes`): trocar mock por `ratings.service.ts` (`/ratings`, já real).
6. [ ] **Auditoria** (abas espalhadas em quase todo módulo — contabilidade, jurídico, marketplace, RH, segurança, etc.): consolidar num componente único que consome `audit-logs` real, em vez de cada módulo ter seu próprio mock de auditoria.
7. [ ] **Tracking ao vivo**: trocar `statusOnlineMock` por consumo real de `/tracking` no `central-operacional-live` e mapas ao vivo.
8. [ ] **Gestão de usuários administrativos**: não existe tela dedicada hoje; criar uma sobre o módulo `users` real (RH/controle-acessos hoje é mock).

## Fase 3 — Novo desenvolvimento de backend (módulos sem modelagem ainda)

Nenhum destes tem entidade/migration hoje — exigem desenho de schema + módulo NestJS novo:

- [ ] **Cercas Geográficas** (geofencing): hoje 100% `localStorage`. Nova entidade `geofences` (polígono, tenant, categoria vinculada) + módulo.
- [ ] **Mapa de Calor**: provavelmente não precisa de entidade nova — endpoint de agregação sobre `corridas`/`tracking` já existentes (heatmap de densidade por região/horário).
- [ ] **Marketplace completo** (maior gap): produtos, serviços, pedidos, cursos, seguros, convênios, ofertas, assinaturas — hoje só `marketplace_partners` existe de verdade.
- [ ] **Recursos Humanos**: funcionários, cargos, departamentos, organograma, controle de acesso interno.
- [ ] **Contabilidade**: escritórios contábeis, documentos, obrigações fiscais, folha de pagamento.
- [ ] **Corporativo / Multi-Empresa**: empresas clientes B2B, centros de custo, regras de utilização, faturamento corporativo.
- [ ] **Central de Despacho**: métodos/raio/exceções/modelos de despacho configuráveis por franquia (hoje mock; o Dispatch Engine descrito na doc não existe ainda no backend).
- [ ] **Central de Notificações**: templates, agendamentos, segmentações (existe `notifications.service.ts` real mas não é usado aqui — avaliar se dá para reaproveitar antes de modelar do zero).
- [ ] **Analytics** (construtor de dashboards, exportações): provavelmente camada de agregação sobre dados já existentes, não uma nova entidade central.
- [ ] **Serviços Personalizados**: entidade para serviços customizados por franquia (Pet, Wi-Fi, cadeirinha etc., citados no `BUSINESS_RULES.md`) + regras de compatibilidade/elegibilidade.

## Fase 4 — App mobile (por último, conforme definido)

- [ ] Retomar o scaffold Expo/React Native (app único, dois perfis pós-login: Passageiro e Motorista, conforme `MOBILE_APP_SPECIFICATION.md` — ~69 telas).
- [ ] Só iniciar depois que os módulos-base do painel (motoristas, passageiros, corridas, pagamentos, franquias) estiverem 100% reais, já que o app mobile depende diretamente dessas APIs (matching, despacho, tracking, pagamento).

## Notas de execução

- Preferir sempre a Fase 2 antes da Fase 3 por módulo equivalente: é retrabalho evitável escrever backend novo para algo que já existe e só não foi ligado.
- Cada troca de mock → real deve manter o padrão já usado (`tenantId` sempre escopado, resposta `{success, data}`, guards de `RolesGuard`).
- Regra de input numérico (campo vazio ao apagar, nunca "0" fixo) e MFA já são convenções estabelecidas — manter em qualquer tela nova.
