# BUSINESS_RULES.md

## Regras Oficiais de Negócio da Plataforma TechDriver

---

## 1. OBJETIVO

Este documento define todas as regras operacionais, financeiras, comerciais e funcionais da plataforma TechDriver.

Nenhum módulo, API, tela, integração ou automação poderá violar as regras definidas neste documento.

---

## 2. ESTRUTURA ORGANIZACIONAL

### Matriz

A Matriz é proprietária da plataforma.

Responsável por:

- Tecnologia
- Governança
- Expansão
- Suporte Corporativo
- Gestão da Rede

### Franquia

Responsável pela operação local.

Pode administrar:

- Motoristas
- Passageiros
- Corridas
- Financeiro Local
- Marketing Regional

### White Label

Operação independente.

Possui:

- Marca própria
- Configurações próprias
- Integrações próprias
- Dados próprios

---

## 3. REGRA PRINCIPAL MULTI-TENANT

Toda informação obrigatoriamente pertence a:

- tenant_id

Nenhuma franquia poderá acessar:

- Dados de outra franquia

A Matriz poderá acessar:

- Toda a rede

---

## 4. REGRA DE CIDADES

Regra Oficial:

- Uma cidade = uma franquia

Não será permitido:

- Duas franquias operarem a mesma cidade

---

## 5. REGRA DE MOTORISTAS

Motoristas pertencem à franquia onde foram aprovados.

Podem operar:

- Online
- Offline
- Bloqueado
- Suspenso
- Em Análise

---

## 6. REGRA DE PASSAGEIROS

Passageiros são globais.

Podem utilizar:

- Qualquer franquia

---

## 7. REGRA DE VEÍCULOS

Todo veículo deve possuir:

- Motorista vinculado
- Categoria
- Documentação válida

---

## 8. REGRA DE CORRIDAS

Estados possíveis (enum canônico — `backend/src/corridas/entities/corrida.entity.ts`, ver reconciliação em `doc/ROADMAP.md` Fase 0):

- SOLICITADA
- BUSCANDO_MOTORISTA
- MOTORISTA_ACEITO
- MOTORISTA_A_CAMINHO
- MOTORISTA_CHEGOU
- EM_ANDAMENTO
- FINALIZADA
- CANCELADA (pode ocorrer a partir de qualquer estado anterior ao embarque — SOLICITADA, AGUARDANDO_PAGAMENTO, BUSCANDO_MOTORISTA, MOTORISTA_ACEITO, MOTORISTA_A_CAMINHO, MOTORISTA_CHEGOU)

Há ainda o estado `AGUARDANDO_PAGAMENTO` (cartão em pré-autorização antes da busca — EST-07, seção 34), entre SOLICITADA e BUSCANDO_MOTORISTA.

**Cancelamento (DOC-04).** "Cancelar em qualquer estado" não vale: a corrida só é cancelada **antes do embarque** (lista acima). Corrida EM_ANDAMENTO não é cancelada (EST-01, Etapa 5) — `POST /corridas/:id/cancelar` responde 400 apontando o fechamento ou o SOS: ela termina pelo fechamento no destino ou, em emergência, pela interrupção do SOS (seção 35). FINALIZADA e CANCELADA são finais. A taxa e o motivo do cancelamento seguem RN-055/RN-056; a desistência do motorista antes do embarque não cancela, redespacha (RN-056).

**Não pular estados (DOC-05).** As transições seguem a ordem acima, com estas regras de implementação (seção 32):

- o aceite só parte de `BUSCANDO_MOTORISTA` (UPDATE condicional `status = BUSCANDO_MOTORISTA`); `SOLICITADA` nunca vai direto a `MOTORISTA_ACEITO`, inclusive pela operação no painel;
- `BUSCANDO_MOTORISTA` só é atingido pelo início do despacho, nunca pelo `PATCH /corridas/:id/status`, e a recusa nunca devolve a corrida para `SOLICITADA`;
- a única volta permitida é o redespacho (MOTORISTA_ACEITO/A_CAMINHO/CHEGOU → BUSCANDO_MOTORISTA) quando o motorista desiste antes do embarque (RN-056);
- `MOTORISTA_CHEGOU` exige a prova de proximidade (RN-059), `EM_ANDAMENTO` exige o PIN (RN-060) e `FINALIZADA` só sai de `EM_ANDAMENTO` pelo fechamento atômico (RN-063).

---

## 9. REGRA DE DESPACHO

O despacho é configurado pela franquia (Central de Despacho — `backend/src/dispatch`; a Matriz pode agir por uma franquia com `?tenantId=`). Cada categoria pode ter método próprio (Regras por Categoria).

Métodos implementados (`METODOS_VALIDOS` em `b/dispatch/dto/dispatch.dto.ts`):

| Método (código) | Nome de produto | Como convoca |
|---|---|---|
| `OFERTA_ABERTA` (padrão) | Leilão / "aceitou primeiro" | Até `maxMotoristas` (padrão 10) elegíveis recebem ao mesmo tempo; a corrida é do primeiro aceite (seção 10) |
| `PROXIMIDADE` | Mais Próximo | Um por vez, do mais próximo ao mais distante (raio 2 km → 8 km, +1 km por passo); timer por oferta e repasse ao próximo |
| `FILA_ROTATIVA` | Rodízio | Um por vez, pela ordem do critério: mais tempo sem corrida (padrão), menos corridas no dia, ordem de entrada ou aleatório |
| `INTELIGENTE` | Híbrido | Um por vez, pela pontuação 0,6 × proximidade + 0,4 × nota |
| `FAVORITO` / `ESPECIFICO` | — | Aceitos na configuração, mas **não existem como fluxo** (DOC-03, decisão F4-03): `FAVORITO` convoca pelo método de `aposTempoEsgotado` e `ESPECIFICO` por Proximidade; o resultado registra o `algoritmoAplicado` real |

**Não existem** (DOC-03): modo **VIP** e **Prioridade** por nível de motorista/passageiro, **Motorista Favorito** do passageiro e **Motorista Específico** pedido na corrida — não há campo para isso em nenhuma entidade. A atribuição de um motorista específico é a manual, pela operação. Detalhes na seção 32.

**Raio e janela.** Padrão da Central: raio inicial 3 km, +1 km a cada 10 s, até 10 km, com 15 s de aceite por oferta (janela de 85 s — RN-053). A proximidade é calculada no Postgres (D9 — ver `doc/ARCHITECTURE.md` §4.1). Motorista só é convocado se estiver online por ping nos últimos 5 min, ATIVO, com veículo e documentação válidos, livre (RN-054) e, em Diária/Híbrido, com a diária do dia paga (RN-065).

---

## 10. REGRA DE LEILÃO

Modelo (`OFERTA_ABERTA`):

- Aceitou Primeiro

Motoristas elegíveis recebem simultaneamente.

A corrida pertence ao primeiro que aceitar: o aceite é um UPDATE condicional no Postgres (`status = BUSCANDO_MOTORISTA`), sem trava em Redis; os demais recebem erro e a oferta some (ADR-0008). O mesmo motorista não aceita duas corridas ao mesmo tempo (trava por motorista — RN-054).

---

## 11. REGRA DE CATEGORIAS

Cada franquia possui suas próprias categorias.

Exemplos:

- Comum
- Executivo
- Black
- SUV
- Moto

---

## 12. REGRA DE TARIFAS

Cada categoria possui:

- Tarifa Base
- Valor por KM
- Valor por Minuto

---

## 13. TARIFA DINÂMICA

Pode variar por (regras da franquia em `dynamic_fare_rules`, módulo Tarifas Dinâmicas — preço do Franqueado):

- Dia — `dias`
- Horário — `horarios` (faixas com percentual ou valor fixo)
- Região — `geofence_ids` + `geo_escopo` (cercas da própria franquia: origem, destino, origem ou destino, ou qualquer lugar)
- Categoria — `aplicacao` + `categorias_ids`
- Demanda — `demanda_minima` (F2-12, seção 33): a regra só vale com o índice de demanda do tenant (pedidos abertos nos últimos 15 min ÷ motoristas online) ≥ o mínimo, e só para corrida "agora"

Várias regras válidas combinam pelo `modo_combinacao` do tenant: `SOMA` (padrão, todas somam) ou `PRIORIDADE` (só a de maior `prioridade`). A dinâmica incide sobre a base já multiplicada pela cerca (RN-044) e fica travada na cotação (RN-041): o fechamento usa a da cotação, nunca a do instante do fim. Antes da Etapa 3 a dinâmica por **Demanda** não existia no código (DOC-02); hoje existe nos termos acima.

---

## 14. SERVIÇOS PERSONALIZADOS

Extras que aumentam a receita da corrida (ex.: Pet, Wi-Fi, Ar-condicionado, Compras, Bagagem Extra, Cadeirinha).

**Quem configura:** a própria franquia (autonomia total — criar, editar, excluir, ativar e pausar). A Matriz só cria em nome de uma franquia escolhida na barra "Visualização da Rede".

**Preço:** sempre **fixo em reais** por corrida (ex.: Wi-Fi R$ 8,00). Não há preço por km, por minuto nem percentual.

**Fluxo:**

1. A franquia cria o serviço no painel. Ativo, ele aparece **automaticamente** no app — para o passageiro escolher e para o motorista aceitar.
2. O passageiro marca os serviços ao pedir a corrida; o valor de cada um é **somado ao valor da corrida**.
3. O despacho só oferece a corrida a motoristas que aceitaram **todos** os serviços pedidos.
4. O motorista aceita os serviços que oferece:
   - no **cadastro** (etapa de serviços do autocadastro);
   - a qualquer momento na tela **"Meus serviços"** do app.
5. Serviço criado (ou reativado) depois do cadastro: os motoristas da franquia que ainda não o oferecem recebem **notificação + push** "Novo serviço disponível", que abre direto "Meus serviços".

**Excluir:** arquiva o serviço (some do app do passageiro e do motorista); corridas antigas continuam mostrando o serviço no recibo.

---

## 15. COMPATIBILIDADE DE SERVIÇOS

Não há regras de compatibilidade por serviço (categoria, veículo, documentação, área geográfica). A única condição é o motorista ter aceitado o serviço (ver §14). Decisão de produto de 2026-12: o modelo anterior, com compatibilidades, elegibilidade e regras operacionais por serviço, era difícil de configurar e foi removido.

---

## 16. DISTRIBUIÇÃO FINANCEIRA DOS SERVIÇOS

A Matriz não participa da divisão. A receita de cada serviço segue **a modalidade de cobrança do motorista** que fez a corrida — não há divisão configurada por serviço:

| Modalidade do motorista | Franquia | Motorista |
|---|---|---|
| Comissão (porcentagem) | % acordado no plano | o restante |
| Híbrido | % acordado no plano | o restante |
| Mensalista | 0% | 100% |
| Diarista | 0% | 100% |

Detalhes e exemplo em `FINANCIAL_RULES.md` §5.

---

## 17. MODELOS DE COBRANÇA DOS MOTORISTAS

### Assinatura

Motorista paga mensalidade.

Recebe:

- 100% das corridas

### Percentual

Franquia recebe percentual configurado.

### Diária

Motorista paga diária.

Recebe:

- 100% das corridas do dia

### Híbrido

Combina:

- Diária
- Percentual

---

## 18. FINANCEIRO

Receitas possíveis:

- Corridas
- Assinaturas
- Diárias
- Marketplace
- Serviços Personalizados
- Corporativo

---

## 19. PAGAMENTOS

A plataforma suporta múltiplos gateways simultaneamente, sempre pelo Motor de Roteamento (D2 — seção 34; nenhum código de negócio chama um gateway direto).

Formas de pagamento da **corrida**: cartão de crédito/débito (Stripe é o primeiro adapter completo), Pix pós-pago (gateway da regra do tenant — D3), dinheiro e carteira. **Boleto não existe na corrida** — só na mensalidade do motorista (contexto `MENSALIDADE`, RN-080). Detalhes em `doc/FINANCIAL_RULES.md` §8.

---

## 20. MARKETPLACE

Pode comercializar:

- Produtos
- Serviços
- Benefícios
- Parceiros

---

## 21. CORPORATIVO

Empresas podem:

- Cadastrar funcionários
- Criar centros de custo
- Receber faturamento consolidado

---

## 22. IA & INSIGHTS

A IA não executa ações.

Funções:

- Analisar
- Prever
- Sugerir
- Detectar padrões

---

## 23. ANALYTICS

Consome dados de:

- Todos os módulos

Analytics nunca altera dados.

---

## 24. CENTRAL DE NOTIFICAÇÕES

Pode enviar:

- Push
- E-mail
- SMS
- WhatsApp

Não suporta vídeo.

---

## 25. SEGURANÇA

Princípios:

- Zero Trust
- Least Privilege
- MFA
- LGPD

---

## 26. AUDITORIA

Toda ação deve registrar:

- Usuário
- Data
- Hora
- IP
- Tenant
- Operação

---

## 27. PLATAFORMA & INTEGRAÇÕES

Apenas usuários autorizados da Matriz podem configurar:

- Google Maps
- WhatsApp
- Gateways
- IA
- Assets do Aplicativo
- Temas

---

## 28. REGRA GLOBAL DE INPUTS

Todos os inputs do sistema devem obedecer:

- Ao apagar conteúdo, o campo deve ficar vazio

Nunca:

- Exibir automaticamente 0

---

## 29. REGRA GLOBAL DE EVENTOS

Todo evento deve atualizar automaticamente os módulos dependentes.

---

## 30. REGRA DE PRODUÇÃO

Nenhuma funcionalidade poderá ser disponibilizada em produção sem:

- Permissões
- Auditoria
- Logs
- Validações
- Testes

---

## 31. ACESSO E CADASTRO DO APP (Etapa 1 — auditoria do fluxo de mobilidade)

Regras novas numeradas pela auditoria (`docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md`, seção 5). Catálogo consolidado de todas as RN: seção 38.

- **RN-036 — Prontidão do tenant para produção.** O app só cadastra, autentica (DRIVER/PASSENGER) e cria corrida numa operação pronta: não é a Holding; status ATIVO; cidade e estado; ≥1 categoria ativa com tarifa configurada pelo franqueado; para passageiro, gateway de pagamento ativo **ou** dinheiro habilitado (`enabled_payment_methods` nulo = sem filtro); para motorista, contrato de parceria publicado, tipos de documento e ≥1 modalidade de cobrança. FCM é recomendado (sem ele o push usa o projeto da Matriz) e não bloqueia. Sem prontidão: **409 `TENANT_NOT_PRODUCTION_READY`** com `details.pendencias`; o app abre "serviço indisponível" com troca de cidade. Admin da franquia (painel) não passa por esta checagem. Nenhum item exige preço definido pela Matriz. Consulta: `GET /franchisees/:tenantId/production-readiness`.
- **RN-037 — Bloqueio por status do motorista.** Só motorista ATIVO entra no modo operacional (Home com Online e ofertas); os demais veem a situação da conta (`GET /motoristas/me/account-status`: status, motivo e pendências reais). O estado online vem sempre do servidor; suspender, bloquear ou reprovar força OFFLINE e fecha a sessão online (o despacho deve ignorar OFFLINE — COMP-F4-01, Etapa 4).
- **RN-038 — Telefone verificado por OTP (WhatsApp; SMS opcional) no cadastro.** Código de 6 dígitos, só o hash guardado, validade de 10 min, 5 tentativas, reenvio após 60 s e no máximo 3 envios por telefone em 15 min; o token de telefone verificado é de uso único e consumido na transação do cadastro. Telefone único por tenant. Canal padrão do código é **WhatsApp** (D4 revisada), pela integração já cadastrada no painel — a da franquia, se completa; senão a da Matriz (nunca mistura os dois escopos). Evolution API e Z-API enviam texto; Meta Cloud API envia template de autenticação aprovado (Phone Number ID + nome/idioma do template). SMS é canal opcional (`OTP_CHANNEL=sms`, interface `SmsProvider`; provedor de SMS real pendente — B-03). Sem canal disponível em produção responde 503 `OTP_CHANNEL_NOT_CONFIGURED` (WhatsApp) ou `SMS_PROVIDER_NOT_CONFIGURED` (SMS); falha do provedor responde 503 `OTP_SEND_FAILED` e o código gerado é descartado. A resposta do envio informa o `canal` e o app mostra "WhatsApp" ou "SMS" conforme ela.
- **RN-039 — CNH obrigatória no autocadastro.** Número (11 dígitos, único), categoria e validade (não vencida); categoria compatível com o tipo de veículo da categoria escolhida (moto: A/AB; carro, SUV, táxi, utilitário: B ou superior; van: D/E).
- **RN-040 — Termos versionados.** Os documentos legais (Termos de Uso, Política de Privacidade, LGPD, Regras de Uso; LGPD do motorista) são servidos pelo backend com versão; a vigente é a publicada mais recente e uma versão publicada é imutável. Cadastro e reaceite só aceitam a versão vigente (defasada = 409 `TERMS_VERSION_OUTDATED`). Versão nova publicada pela Matriz exige novo aceite de todo o público antes de voltar a usar o app. Consentimento LGPD gravado na mesma transação em todos os cadastros (passageiro, motorista e criação de perfil).
- **RN-075 — Alternância de perfil.** A mesma conta pode ser passageiro e motorista. `users.role` é o perfil ativo da sessão; `users.perfis_app` lista os perfis que a conta possui (cada um com sua entidade, no mesmo tenant). Trocar de perfil reemite a sessão (tokens do perfil anterior deixam de valer) e respeita RN-036 do perfil de destino. Motorista cria o perfil de passageiro aceitando os termos de passageiro; passageiro vira motorista pelo mesmo autocadastro, sem criar outra conta.

---

## 32. BUSCA DE MOTORISTA E DESPACHO (Etapa 4 — auditoria do fluxo de mobilidade)

- **RN-053 — Janela de busca, timer por oferta, repasse e exclusão.** A busca começa quando a corrida entra em `BUSCANDO_MOTORISTA` (`despacho_iniciado_at`, depois da aprovação do pagamento e da operação), nunca em `created_at`. Cartão passa antes pelo estado `AGUARDANDO_PAGAMENTO` (pré-autorização, EST-07); cartão recusado cancela sem nunca entrar na busca. Pix é pós-pago (D3) e Carteira/Dinheiro resolvem na hora — não passam por esse estado. Nenhum estado é pulado: o aceite só parte de `BUSCANDO_MOTORISTA` e a corrida nunca volta de `BUSCANDO_MOTORISTA` para `SOLICITADA`. A janela cabe todas as expansões configuradas na Central de Despacho mais um tempo de aceite (padrão 3→10 km, +1 km a cada 10 s, 15 s de aceite = 85 s). Cada motorista convocado tem o seu próprio timer de oferta (`tempoAceiteSeg`); oferta vencida sai da lista e a corrida passa ao próximo elegível. Recusa é atômica e só vale em `BUSCANDO_MOTORISTA`; com "Reencaminhar corridas recusadas" ligado (padrão) a corrida passa na hora ao próximo, desligado espera o próximo passo da busca. Quem recusou ou deixou a oferta vencer nunca é reconvocado na mesma busca. Fim da janela sem aceite: cancelamento `MOTORISTA_NAO_ENCONTRADO` com estorno (ou fica para atribuição manual, se o cancelamento automático estiver desligado).
- **RN-054 — Motorista ocupado não recebe nem aceita oferta.** Motorista com corrida em `MOTORISTA_ACEITO`, `MOTORISTA_A_CAMINHO`, `MOTORISTA_CHEGOU` ou `EM_ANDAMENTO` não é convocado, não vê oferta pendente e tem o aceite recusado com **409 `DRIVER_BUSY`**. A checagem e o aceite rodam na mesma transação sob trava por motorista (dois aceites simultâneos do mesmo motorista em corridas diferentes: só um vence). O aceite é idempotente: repetir o aceite de uma corrida que já é do próprio motorista devolve sucesso, sem repetir notificações.
- **RN-065 (parte do despacho, DIA-02) — Diária paga como requisito de elegibilidade.** Motorista cuja modalidade é `DAILY_FEE` ou `HYBRID` (a parte fixa do híbrido é cobrada pelo mesmo fluxo de diárias) só fica online e só recebe oferta com uma `driver_daily_payments` **PAGA** para a data de hoje no fuso do tenant (`tenant_locales.timezone`, padrão America/Sao_Paulo; calculado no Postgres). A modalidade é a mesma que rege a comissão: o plano do motorista e, na falta dele, o plano principal ativo da franquia. O servidor recusa o "ficar online" com **403 `DIARIA_PENDENTE`** (o app mostra o CTA "Pagar diária via Pix") e o despacho exclui o motorista da convocação — o bloqueio do app nunca é a única barreira. Diária gerada e ainda PENDENTE, ou paga para outro dia, não libera; a confirmação da cobrança Pix (DIA-01) libera na hora.
- **Modos VIP, Favorito e Específico (decisão F4-03, Etapa 4).** Não existem como fluxo de produto: não há nível VIP de passageiro/motorista, nem "motorista favorito" do passageiro, nem "motorista solicitado" na corrida em nenhuma entidade. A Central de Despacho continua aceitando a configuração `FAVORITO`/`ESPECIFICO` (contrato do painel certificado preservado), mas o motor nunca finge a escolha: `FAVORITO` convoca imediatamente pelo algoritmo de `aposTempoEsgotado` e `ESPECIFICO` por Proximidade; o resultado registra o `algoritmoAplicado` real. A atribuição de um motorista específico é a manual (aceite pela operação). A oferta sequencial existe nos métodos de um convocado por vez (Proximidade, Fila Rotativa, Inteligente): timer próprio por oferta e repasse imediato ao próximo na recusa/vencimento (RN-053). Implementar VIP/Favorito/Específico de verdade exige modelo de dados e telas novas — fica como evolução de produto (a seção 9 reflete esta decisão — DOC-03).
- **Não pular estados (aceite).** O aceite só parte de `BUSCANDO_MOTORISTA`; `SOLICITADA` (pré-despacho ou aprovação operacional pendente) nunca vai direto para `MOTORISTA_ACEITO`, a recusa nunca devolve a corrida para `SOLICITADA` e `BUSCANDO_MOTORISTA` só é atingido pelo início do despacho (nunca pelo `PATCH /corridas/:id/status`).

---

## 33. SOLICITAÇÃO, CÁLCULO E COTAÇÃO (Etapa 3 — auditoria do fluxo de mobilidade)

- **RN-041 — Cotação travada.** `POST /corridas/estimar` calcula o preço no servidor e emite uma cotação (`quoteId`, `expiraEm`, validade de 300 s — `COTACAO_TTL_SEGUNDOS`), presa ao tenant e ao passageiro do JWT, com os pontos, paradas, categoria, serviços e cupom que a geraram (`corrida_cotacoes`, com RLS). `POST /corridas` do passageiro exige `quoteId`; a cotação é conferida (dona, validade, mesma corrida com tolerância de 50 m nos pontos) e consumida uma única vez dentro da transação da corrida. Recusas: `COTACAO_OBRIGATORIA`, `COTACAO_INVALIDA` (inexistente, de outro tenant ou de outro passageiro), `COTACAO_EXPIRADA`, `COTACAO_JA_USADA` (409), `COTACAO_DIVERGENTE`. A corrida grava `cotacao_id`/`valor_cotado` e a cobrança/reserva da confirmação usa o valor travado, nunca um recálculo nem valor do app. O valor final continua sendo fechado na finalização (Pix pós-pago — D3). Painel/atendimento e agendadas podem criar sem cotação.
- **RN-042 — Distância e tempo por rota real (estimativa).** A estimativa usa a rota real (Google Routes API, `computeRoutes` com as paradas como `intermediates`, chave do tenant ou global). Sem rota real (sem chave, API não habilitada, erro ou timeout de 4 s) aplica o fallback documentado: soma haversine dos trechos × 1,3 (fator de rota urbana), tempo a 30 km/h. A resposta e a cotação declaram a fonte (`fonteRota`: `ROTA_REAL` | `ESTIMATIVA_LINHA_RETA`) e devolvem a `polyline` da mesma rota usada no preço. O fechamento pelo trajeto real é da Etapa 6 (P0-10).
- **RN-043 — Cobertura obrigatória já na estimativa.** A área de atendimento da franquia são as suas cercas ATIVAS próprias de despacho (sem `categoriaUrbana`) que permitem embarque. Com ao menos uma configurada, a origem precisa estar dentro de uma delas — validado em `POST /corridas/estimar` **e** em `POST /corridas` (painel, atendimento e agendadas também): fora → **422 `FORA_DA_AREA_DE_COBERTURA`**. As restrições de embarque/desembarque das cercas também valem na estimativa (409), para nunca cotar o que o create recusaria. Franquia sem cerca de atendimento responde `cobertura: NAO_CONFIGURADA` (não bloqueia). O app mostra o estado "Fora da área de atendimento", com atalho para trocar o embarque, e não deixa seguir para a confirmação.
- **F2-12 — Tarifa dinâmica por demanda.** Uma regra de tarifa dinâmica da franquia pode ter "demanda mínima" (`dynamic_fare_rules.demanda_minima`, > 0; vazio = vale sempre). Índice de demanda do tenant = pedidos em SOLICITADA/BUSCANDO_MOTORISTA criados nos últimos 15 min ÷ motoristas com `online_status = ONLINE` (ninguém online com pedido esperando = escassez total). A regra só entra no cálculo com índice ≥ mínimo, e só para "agora" (horário a até 15 min do instante atual) — a cotação de um agendamento nunca usa a demanda do momento. O índice é recalculado no máximo a cada 60 s por tenant. O valor travado na cotação (RN-041) já inclui a dinâmica de demanda vigente na estimativa.
- **COMP-F2-02 — Flags operacionais da categoria aplicadas.** "Exigir Aprovação Manual" (`requiresManualApproval`) faz a corrida nascer com `aprovacaoOperacionalStatus = PENDENTE` (mesmo fluxo de aprovação dos serviços adicionais — não despacha até a operação aprovar). Sem "Permitir Corridas Intermunicipais" (`allowsIntercity = false`), com área de atendimento desenhada (RN-043), destino fora dela = 409 `CATEGORIA_SO_URBANA` na estimativa (no lote, indisponível só nesta categoria) e no create; sem área configurada não há limite a validar.
- **RN-077 — Atributos da categoria.** A franquia informa, no cadastro da categoria (painel › Categorias › "Capacidade e Comodidades"), a capacidade de passageiros (1–60), a quantidade de bagagens (0–60) e se aceita pet; vazio = não informado (`NULL`), e o app não mostra nada nesse caso. O app recebe esses campos em `GET /service-categories` (sem a fórmula de preço, P2-08), mostra o resumo no card da categoria e o detalhe em `PASSENGER_CATEGORY_DETAIL`. A lista de corrida imediata só traz `serviceType` PASSENGER/MOTOTAXI (F2-06).
- **RN-078 — Agendamento pelo passageiro.** O passageiro agenda pelo app (`POST /corridas/agendadas/minhas`; lista em `GET …/minhas`, cancela em `DELETE …/minhas/:id` enquanto AGENDADA/CONFIRMADA e sem corrida disparada). Passageiro e tenant sempre do JWT. Exige: categoria ativa com `allowsScheduling` (`CATEGORIA_NAO_AGENDAVEL`), toggle "Permitir Corridas Agendadas" da franquia ligado (`AGENDAMENTO_DESATIVADO`) e horário dentro da antecedência da franquia (`CORRIDAS_CONFIG.agendamentoAntecedenciaMinimaMinutos`/`agendamentoAntecedenciaMaximaDias`, padrão 30 min / 30 dias — `AGENDAMENTO_ANTECEDENCIA`). O preço é o da cotação emitida por `POST /corridas/estimar` com o mesmo `agendadoPara` (dinâmica do horário agendado, tolerância de 1 min); a cotação de agendamento nunca vale para corrida imediata (e vice-versa) e é consumida na transação que grava o agendamento. No horário, o scheduler cria a corrida com os pontos, paradas, categoria, pagamento e cupom do agendamento e o valor travado (`valor_cotado`). Serviço adicional que bloqueia agendamento continua bloqueando.
- **RN-044 — Precedência de tarifa.** Motor único (`CategoryPricingEngine`), na ordem: (1) a categoria da corrida quando **precificada** (ao menos um de bandeirada, km, minuto ou mínimo > 0) — bandeirada + km além da franquia (`includedDistanceKm`) × preço/km + minutos além da franquia (`includedTimeMinutes`) × preço/min, com piso no mínimo; (2) senão a `PricingRule` ativa do tenant (categoria sem preço próprio ou fluxo sem categoria); (3) senão 0. Sobre a base incide o multiplicador da cerca da origem (`Geofence.multiplicadorTarifa` de cerca ATIVA **do próprio tenant**, que case a categoria; várias → a maior; cerca de rede da Matriz não altera preço) e só depois a tarifa dinâmica (% sobre a base já multiplicada + fixo). A resposta detalha `breakdown.fonte`, a franquia aplicada e `multiplicadorCerca`. Vale igualmente na estimativa, na criação, nos cards do motorista, no fechamento e nos simuladores do painel.

---

## 34. ACEITE E PAGAMENTO (Etapa 2 — auditoria do fluxo de mobilidade)

Tudo passa pelo Motor de Roteamento (`PaymentRouterService` + `IPaymentProvider`, D2): regra = tenant + contexto + método, cadeia de até 4 gateways, `tenant_id NULL` = padrão da Matriz. Nenhum código de negócio chama um gateway direto.

- **RN-045 — Formas de pagamento por franquia.** A corrida só aceita o método que a franquia liberou (`Tenant.enabledPaymentMethods`, NULL = todos) **e** que o roteador consegue cobrar (regra ativa com gateway que declara a capacidade — CAP-01). Dinheiro exige "aceito pagar em dinheiro" do passageiro. Recusa antes de gravar a corrida; o app recebe a mesma lista com o motivo (`GET /passengers/me/payment-config`, só chave pública).
- **Método × contexto (CAP-13).** `CORRIDA` aceita cartão de crédito/débito e Pix; `MENSALIDADE` aceita boleto e Pix; boleto na corrida é erro explícito. Sem regra = "nenhum gateway configurado para <contexto>/<método>" (MEN-02), nunca um gateway fixo.
- **RN-047 — Classificação de erro e failover.** Recusa do meio de pagamento → `RECUSADO`, sem tentar outro gateway. Erro de configuração anterior ao envio (credencial, capacidade, 4xx) → próximo gateway da cadeia. Resultado incerto (timeout de 20 s, 5xx, rede) → `PROCESSANDO` + conciliação por consulta, **nunca** failover.
- **RN-049 — Produção sem sandbox.** Sem credencial em produção a operação é recusada (dry-run proibido); gateway em Sandbox ou com chave `*_test_` é pulado em produção, salvo homologação declarada (`PAGAMENTOS_PERMITIR_SANDBOX=true`).
- **RN-050 — Gate de pagamento.** Cartão e carteira só seguem para busca/aceite/transições com o pagamento garantido (pré-autorizado); dinheiro e Pix pós-pago são exceções.
- **Cartão (D2).** Cadastrado no aparelho pelo SDK do gateway (Stripe SetupIntent/PaymentSheet); o backend guarda só id, bandeira e 4 últimos — PAN/CVV nunca chegam (DTO recusa). Pré-autorização (`capture_method=manual`) na solicitação, captura no fechamento pelo valor final ≤ autorizado.
- **Recusa e nova tentativa (P0-04/F3-13).** Cartão recusado deixa a corrida em `AGUARDANDO_PAGAMENTO` com pagamento `RECUSADO` e push ao passageiro; nova tentativa é na mesma corrida (outro cartão ou Pix, nova chave de idempotência); sem nova tentativa na janela, a corrida é cancelada com `PAGAMENTO_RECUSADO`.
- **Pix pós-pago (D3 / P0-07 / RN-046).** Gerado no fechamento pelo valor final do servidor; validade em minutos no servidor (`pix_expira_em`, padrão 15 min, configurável por gateway); confirmação só por webhook assinado ou consulta ao gateway (Asaas/Efí, cujos webhooks não são assinados, sempre consultam — CAP-12). Pago depois do cancelamento ou em duplicidade → devolução automática.
- **RN-079 — Pix da corrida em aberto (CAP-11).** Passageiro com Pix de corrida anterior pendente ou vencido não solicita nova corrida (409 `PIX_PENDENTE`) até quitar; o Pix vencido pode ser reemitido pelo app.
- **RN-051 — Idempotência de ponta a ponta.** `Idempotency-Key` na criação da corrida (gravada na mesma transação), chave determinística `<pagamento>:<operação>:<tentativa>` repassada ao gateway, e `webhook_events(provider, event_id)` — reentrega não reaplica efeito.
- **RN-052 — Estorno garantido.** Estorno que falha fica `ESTORNO_PENDENTE` com retry e recuo; nunca vira `ESTORNADO` sem confirmação. Disputa (chargeback) não é estorno.
- **RN-080 — Mensalidade do motorista por parcela (MEN-06..08).** Meio (boleto/Pix/crédito/débito) e nº de parcelas validados contra o `paymentConfig` do plano (boleto ≤ `boletoMaxParcelas`, crédito ≤ `creditoMaxParcelas`, Pix e débito à vista; comissão e diária não parcelam). Cada ciclo de 30 dias gera as parcelas no servidor (valor em centavos exatos, 1º vencimento em 3 dias, os demais a cada 30/n dias); uma cobrança por parcela pelo roteador (`MENSALIDADE`), somando a tarifa do boleto cadastrada no gateway quando o plano tem `boletoRepasseCustos`. Baixa só por webhook assinado/consulta. Parcela vencida → `ATRASADA`; vencida há mais de 5 dias → assinatura `INADIMPLENTE`, que volta a `ATIVO` quando quitada.
- **RN-081 — Diária por Pix (DIA-01).** O motorista gera no app o Pix da diária de hoje (fuso do tenant), valor = plano do servidor. Confirmado pelo gateway: com `liberacaoAutomatica=true` a diária vira `PAGA` na hora e o app é avisado por WS (o despacho libera — DIA-02); com `false` aguarda a aprovação manual da franquia.

---

## 35. CORRIDA EM ANDAMENTO, TEMPO REAL E OFFLINE (Etapa 5 — auditoria do fluxo de mobilidade)

Regras da Fase 5 (corrida em andamento) da auditoria (`docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md`, seção 5). Regras puras em `backend/src/corridas/cancelamento-politica.ts`.

- **RN-055 — Taxa de cancelamento do passageiro por categoria.** Calculada só no servidor (`calcularTaxaCancelamento`): grátis sem motorista designado (SOLICITADA/AGUARDANDO_PAGAMENTO/BUSCANDO_MOTORISTA) e dentro de `freeCancellationMinutes` contados do aceite; fora da janela, ou com o motorista já no local (MOTORISTA_CHEGOU), cobra `cancellationFee` da categoria. Gravada em `corridas.taxa_cancelamento` no mesmo UPDATE que cancela; cobrada do saldo da carteira do passageiro depois da reversão do pagamento (nunca deixa saldo negativo; o que o saldo cobriu fica em `taxa_cancelamento_cobrada`) e repassada ao motorista. `GET /corridas/:id/taxa-cancelamento` devolve o mesmo cálculo para o app mostrar antes de confirmar (mesma posse do cancelar).
- **RN-056 — Motivo de cancelamento por papel e redespacho.** O motivo é validado pelo papel de quem cancela: passageiro só PASSAGEIRO_CANCELOU (e TEMPO_ESGOTADO enquanto não há motorista), motorista só MOTORISTA_CANCELOU ou PASSAGEIRO_AUSENTE, a operação os motivos operacionais; motivos de sistema (TEMPO_ESGOTADO após motorista, MOTORISTA_NAO_ENCONTRADO, FRANQUIA_SUSPENSA, REJEITADA_OPERACIONALMENTE) só nascem no servidor. A desistência do motorista antes do embarque (aceita, a caminho ou chegou) não cancela a corrida: ela volta a BUSCANDO_MOTORISTA sem ele (fica na lista de quem recusou), a janela de aceite recomeça (evento RIDE_REDISPATCHED), o passageiro recebe `ride.redispatched` e push e o app volta à tela de busca.
- **RN-060 — PIN de embarque.** O PIN da corrida aparece só para o passageiro; o motorista o digita para iniciar e o DTO do motorista nunca o traz. Tentativas erradas são limitadas por corrida (no limite o PIN é regenerado) e a rota de início tem limite de requisições.
- **RN-072 — Localização em segundo plano do motorista online.** Enquanto o motorista está Online o app envia a posição mesmo com outra tela/aplicativo em primeiro plano (tarefa do TaskManager com foreground service no Android e `UIBackgroundModes: location` no iOS), com permissão "sempre" pedida depois da "durante o uso"; o envio para ao ficar Offline ou sair do modo motorista. O ping em segundo plano não precisa informar a corrida: o servidor o associa à corrida ao vivo do motorista do JWT (aceita, a caminho, chegou ou em andamento), formando a trilha usada no fechamento. Oferta que chega com o app em segundo plano dispara alerta de prioridade máxima repetido (som da Nova Corrida) até o app abrir ou a oferta expirar.
- **RN-073 — Retomada da corrida ativa.** Ao abrir o app (passageiro ou motorista) a corrida em curso do usuário do JWT é consultada no servidor e a tela correspondente ao status é reaberta; o socket, ao reconectar, volta às salas `ride:<id>` das corridas acompanhadas.
- **RN-057 — No-show validado no servidor.** `PASSAGEIRO_AUSENTE` só em MOTORISTA_CHEGOU e, para o motorista, depois da tolerância contada de `waiting_started_at` (aberta pelo servidor no "Cheguei"); a tolerância é `toleranceMinutes` da categoria quando > 0, senão o "tempo de espera gratuito" do tenant — a mesma que o card do app recebe em `tempoEsperaGratuitoMinutos`. A operação (admin) registra sem esperar. O no-show cobra a taxa de cancelamento da categoria (RN-055: com o motorista no local é cobrável) e o cobrado é repassado ao motorista.
- **RN-058 — Taxa de espera calculada no servidor.** Fecha no embarque (`iniciar()`): minutos inteiros de `waiting_started_at` até o embarque além da tolerância (RN-057) × `waitFeePerMinute` da categoria, limitados a `maxWaitMinutes` (0 = sem limite), gravada em `corridas.taxa_espera`. O `finalizar()` usa esse valor e ignora o que o app mandar (antes o motorista digitava a taxa no card de finalização). Os DTOs do motorista e do passageiro trazem `espera` (tolerância, R$/min, teto, taxa fechada) para o contador ao vivo nos dois apps, com a mesma conta.
- **RN-059 — "Cheguei" e "Iniciar" por proximidade.** O motorista só marca MOTORISTA_CHEGOU com a zona de chegada já registrada pelo rastreamento do servidor (`arrival_zone_entered_at`, 100 m pelos pings) ou com a posição enviada no próprio "Cheguei" a até 200 m da origem (`chegadaNoEmbarque`, margem do GPS); fora disso 400 com a distância. O "Iniciar" exige MOTORISTA_CHEGOU e herda a prova. A operação (admin) registra sem a prova; corrida sem coordenadas de origem não é bloqueada.
- **RN-061 — Privacidade de contato.** O telefone real de uma parte nunca chega ao app da outra: os DTOs da corrida (oferta, corrida aceita, detalhe do motorista e do passageiro) não trazem `phone`. Para falar por voz, o app chama `POST /corridas/:id/ligar` (só PASSENGER/DRIVER da própria corrida, do aceite ao fim da viagem, 6/min): o servidor busca os dois números e pede um número intermediário ao `VoiceProxyProvider` (D5). Hoje o provedor é o Noop (adapter real pendente — B-04), então a rota responde 503 e o app oferece o chat da corrida (F5-05).
- **F5-05 — Chat da corrida.** Passageiro e motorista da corrida conversam por texto (`GET/POST /corridas/:id/chat`, WS `ride.chat` na sala da corrida), do aceite ao fim da viagem; papel e autor vêm do JWT; texto até 500 caracteres, sem caracteres de controle. Tabela `corrida_chat_mensagens` com `tenant_id` e RLS de isolamento por tenant; o admin do tenant lê, não escreve. É a via de contato padrão enquanto não houver proxy de voz (RN-061).

## 36. FINALIZAÇÃO E FECHAMENTO FINANCEIRO (Etapa 6 — auditoria do fluxo de mobilidade)

- **D1 / DEC-01 — A Matriz não recebe por corrida.** A comissão da corrida (plano do motorista) fica inteira com a franquia; a Matriz recebe só mensalidade e taxas fixas. Nenhuma corrida gera lançamento `ROYALTY`/`ROYALTY_RIDE_SPLIT` nem crédito/débito em carteira que não seja do motorista, da franquia ou do passageiro. Nas Regras Operacionais (Gestão Operacional › Repasses) o rateio é motorista + franquia = 100% (padrão de fábrica 80/20); percentual da Matriz diferente de 0 é recusado (400). As regras gravadas antes da decisão tiveram a fatia da Matriz somada à da franquia (migration `1700000290000`, valor anterior guardado para o `down`). Lançamentos `ROYALTY_RIDE_SPLIT` antigos continuam no razão como histórico (Carteira Matriz, DRE da Matriz e o abatimento do royalty mensal seguem lendo o que aconteceu).
- **RN-063 / P0-09 — Fechamento atômico.** `finalizar()` primeiro só calcula (leituras: tarifa, medição, comissão, revalidação do cupom) e depois grava tudo numa transação única: trava `FINALIZADA` por UPDATE condicional (`status = EM_ANDAMENTO`), consumo do cupom (mesma transação, isolado por SAVEPOINT), valores finais, evento de liquidação no `settlement_outbox` e contadores de corridas do passageiro e do motorista. Um `finalizar()` concorrente espera a linha e recebe 409; qualquer erro desfaz tudo e a corrida continua `EM_ANDAMENTO` para nova tentativa — nunca fica `FINALIZADA` sem valor ou sem repasse. Efeitos externos (liquidação rápida, pagamento, e-mails, push) só rodam depois do commit; a liquidação é refeita pelo worker do outbox se o caminho rápido falhar.
- **RN-042 (fechamento) / P0-10 / T-05 — Valor final pelo trajeto real.** Distância, duração e espera do fechamento são do servidor; o app não manda mais a estimativa do aceite (os campos antigos são aceitos só como conferência no rastro). Duração = `iniciado_at` → instante do fechamento (teto 600 min). Distância = trilha de GPS da viagem (`tracking_locations` com o `ride_id`, só pings do motorista atribuído), descartando saltos acima de 180 km/h e ruído abaixo de 15 m; intervalo sem ping acima de 120 s vale linha reta × 1,3. A trilha só vale com ≥ 3 pings cobrindo ≥ 50% da viagem; senão, rota real origem→paradas→destino (Google Routes), com o fallback documentado da RN-042 (linha reta × 1,3). A trilha é capada em max(2,5 × rota planejada, 5 km) (teto 300 km) com `SECURITY_EVENT FECHAMENTO_DISTANCIA_LIMITADA`. **Cotado × final:** com cotação (RN-041), se o trajeto medido ficar dentro da tolerância — distância ±max(15%, 1 km) e duração até +50% +10 min — vale o preço travado (distância, tempo e tarifa base da cotação); fora dela, recalcula pelo medido. Nos dois casos a dinâmica é a da cotação (inclusive por demanda e a do horário agendado), nunca a do instante do fim; sem cotação (painel/atendimento), recalcula pelo medido com a dinâmica do instante da solicitação. A corrida grava `fonte_distancia_fechamento` (TRILHA_GPS | ROTA_REAL | ESTIMATIVA_LINHA_RETA) e `criterio_valor_final` (COTACAO | TRAJETO_REAL | SEM_COTACAO).
- **RN-048 / P0-11 — Ajuste estimativa → final no gateway.** Cartão pré-autorizado pelo valor cotado: final ≤ autorizado → captura parcial pelo final (o resto é liberado pelo gateway; gateway sem `capturaParcial` captura o autorizado e devolve o excedente por estorno parcial — CAP-05). Final > autorizado → captura o autorizado e cobra o **complemento** da diferença no mesmo cartão, pelo roteador (CAP-04, chave `<pagamento>:ajuste:<tentativa>`). Cartão já capturado por valor maior que o final → estorno parcial da diferença. Tolerância: complemento abaixo de R$ 0,50 (mínimo cobrável) não é cobrado (`DISPENSADO`, auditado); estorno parcial não tem tolerância (o passageiro nunca paga mais que o final). O ajuste fica em `payments.ajuste_*` (PENDENTE → CONCLUIDO; recusa do emissor = `RECUSADO`, pendência auditada; incerto = retry com recuo pelo worker de pendências, até 6 tentativas → `FALHOU`). Pix é sempre gerado já pelo valor final (pós-pago, D3), sem ajuste.
- **RN-064 — Corrida em dinheiro.** O fechamento grava `dinheiro_status = PENDENTE`; o app do motorista abre na hora a etapa "Receba em dinheiro" (TELA-31 `DRIVER_CASH_COLLECTION`, dentro do fluxo da corrida ativa) com o total final do servidor. `PATCH /corridas/:id/dinheiro` (só DRIVER, só o motorista da corrida, uma vez — UPDATE condicional; repetir o mesmo registro é sucesso): **recebi** com o valor entregue (≥ total, até total + R$ 500; vazio = valor exato) → `RECEBIDO`, troco calculado no servidor; **passageiro não pagou** → `NAO_PAGO`: a comissão debitada do motorista volta (lançamento `ESTORNO` idempotente), a retenção da franquia é estornada, a liquidação em dinheiro não roda mais para essa corrida, e o passageiro não solicita nova corrida (409 `DIVIDA_CORRIDA_DINHEIRO`) até a franquia registrar o acerto (`PATCH /corridas/:id/dinheiro/regularizar`, TENANT_ADMIN/MANAGER no próprio tenant ou Matriz → `REGULARIZADO`). **Limite de dívida do motorista:** a comissão de corrida em dinheiro é debitada da carteira (pode ficar negativa); passou de −`CORRIDAS_CONFIG.limiteDividaMotorista` (padrão R$ 200) o motorista é bloqueado — fica OFFLINE, `motoristas.bloqueio_divida_limite` gravado, `SECURITY_EVENT MOTORISTA_BLOQUEADO_LIMITE_DIVIDA` — e o "ficar online" responde 403 `DIVIDA_LIMITE` até o saldo voltar para dentro do limite (o desbloqueio é automático na próxima tentativa).
- **RN-065 — Diária e Assinatura: 100% só em dia.** No fechamento, a comissão segue a modalidade do motorista (`motoristas.billing_plan_id`; na falta, o plano principal da franquia). Diária (`DAILY_FEE`) e a parte fixa do Híbrido só valem com diária `PAGA` para a data do início da viagem no fuso do tenant (mesma regra do despacho, DIA-02); Assinatura só com assinatura `ATIVO`, não vencida e sem parcela em aberto vencida há mais de 5 dias (status vindo da baixa da mensalidade por webhook/consulta — MEN-04). Fora disso — e quando o motorista não tem plano — a comissão é o percentual da franquia da Regra Operacional (Gestão Operacional › Repasses, cascata tenant→categoria→global; padrão de fábrica 20%), com `SECURITY_EVENT COMISSAO_SEM_PLANO_EM_DIA` no rastro. **O fallback fixo de 20% foi removido do fechamento**; ele permanece só nas estimativas informativas (`platform_fee` da pré-autorização, sobrescrito no fechamento). `registrarDiaria` usa o valor do plano do motorista (antes, o do plano principal da franquia).
- **TELA-32 / F6-07 / F6-01 — Resumo do motorista reabrível.** `GET /corridas/:id/resumo-motorista` (só DRIVER, só a própria corrida FINALIZADA) monta o resumo do que o fechamento gravou: composição (tarifa, dinâmica, serviços, pedágio, espera, −cupom) que soma o total; total − comissão da franquia (com o % e o modelo de cobrança aplicados — `corridas.comissao_percentual`/`modelo_cobranca`, ex. "Regra da franquia 20% (diária não paga)") = ganho do motorista; o cupom aparece como absorvido pela franquia; em dinheiro, recebido em mãos, troco e comissão devida. O app mostra esse resumo logo após finalizar ("Seu ganho nesta corrida", nunca mais "Você recebeu" com valores da estimativa) e permite reabri-lo pelo Histórico ("Ver resumo da corrida" → `DRIVER_RIDE_SUMMARY`). Retry de `finalizar()` numa corrida já fechada responde 409 `CORRIDA_JA_FINALIZADA`, que o app trata como sucesso e reabre o resumo.
- **F6-04 — Captura da Carteira com retry.** Corrida paga com a Carteira do passageiro: a reserva da confirmação é liberada e o valor final debitado numa transação só, com lock na carteira e idempotência por corrida (`DEBITO`, `reference_id` = corrida). Roda dentro da liquidação — no caminho rápido e no worker do `settlement_outbox` (retry com recuo, DLQ após 5 tentativas); a liquidação não repassa ao motorista antes de cobrar a carteira. Final acima do saldo deixa a carteira negativa (dívida auditada, `WALLET_SALDO_NEGATIVO_CORRIDA`), o que impede nova reserva pela carteira até quitar.
- **F6-02 — Espera e pedágio validados no servidor.** A taxa de espera tem uma fonte única: a fechada pelo servidor no embarque (RN-058 — `iniciar()`, regra da categoria: tolerância, valor/min, teto de minutos), gravada em `corridas.taxa_espera`. O fechamento não recalcula: lê esse valor (limitado a R$ 200 por segurança) e ignora o que o app mandar, só registrando a divergência em log. Pedágio: declarado pelo motorista, número ≥ 0 com 2 casas, limitado ao teto da franquia (`CORRIDAS_CONFIG.pedagioMaximoPorCorrida`, padrão R$ 100,00) com `SECURITY_EVENT FECHAMENTO_PEDAGIO_LIMITADO`; aparece no recibo e é contestável (RN-068).

---

## 37. PÓS-CORRIDA, SUPORTE E TELAS DE APOIO (Etapa 7 — auditoria do fluxo de mobilidade)

Regras da Fase 7 (pós-corrida) e Fase 8 (telas de apoio) da auditoria (`docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md`, seção 5). Catálogo consolidado: seção 38.

- **RN-066 — Avaliação.** Só corrida FINALIZADA e até 7 dias depois de `finalizado_at`; uma avaliação por corrida, autor e alvo (índice único `UQ_ratings_ride_from_target`, segundo envio = 409). A nota do motorista e a do passageiro saem só da tabela `ratings` (as colunas `corridas.rating_*` são espelho). Tags opcionais de um catálogo fechado por alvo (`ratings/rating-tags.ts`), no máximo 5; código fora do catálogo = 400.
- **RN-069 — Recibo gerado pelo servidor.** `GET /corridas/:id/recibo` monta a composição do valor a partir do que o fechamento gravou (tarifa, dinâmica, serviços adicionais, pedágios, espera, cupom) e a soma dos itens fecha sempre com `valor_total`. Só existe para corrida FINALIZADA; passageiro e motorista só da própria corrida, administração no próprio tenant. No fechamento o recibo vai por e-mail ao passageiro (best-effort, não segura o fechamento); o passageiro pode pedir o reenvio (`POST /corridas/:id/recibo/email`, 3/min).
- **RN-076 — Avaliação pendente (D7).** Avaliar é opcional e pulável. A corrida finalizada sem avaliação do usuário fica pendente até avaliar ou o prazo de RN-066 acabar (`GET /ratings/pendentes`, lado decidido pelo papel ativo do JWT). O passageiro recebe um lembrete na próxima abertura do app, uma vez por corrida; o motorista avalia o passageiro depois em "Avaliações pendentes" (`DRIVER_RATE_PASSENGER_LATER`).
- **RN-068 — Contestação de valor.** O passageiro contesta o valor de uma corrida FINALIZADA com cobrança, até 7 dias depois de `finalizado_at`, uma vez por corrida (`UQ_contestacoes_corrida_corrida`). Estados: ABERTA → EM_ANALISE → PROCEDENTE | IMPROCEDENTE (transição atômica). Decide a Matriz (financeiro/suporte) ou a administração da franquia, travada no próprio tenant. Procedente: reembolso ≤ valor da corrida, creditado na carteira do passageiro e debitado de motorista e franquia na proporção do que cada um recebeu (a Matriz não participa — D1); lançamentos ESTORNO idempotentes por contestação, o saldo do motorista pode ficar negativo. Estorno no meio de pagamento original depende do estorno parcial do roteador (CAP-05). A decisão vai por push ao passageiro.
- **RN-067 — Gorjeta.** O passageiro dá gorjeta ao motorista de uma corrida FINALIZADA com motorista, até 7 dias depois de `finalizado_at`, uma por corrida (`UQ_gorjetas_corrida_corrida`, segundo envio = 409). Valor de R$ 1,00 a R$ 200,00, conferido no servidor e por CHECK no banco (o app só sugere R$ 3/5/10). 100% vai para a carteira do motorista: não passa pela liquidação da corrida, não gera comissão da franquia e a Matriz não recebe nada (D1). Pela carteira do passageiro: débito no passageiro (saldo disponível = saldo − bloqueado), crédito no motorista e gorjeta PAGA numa transação só, lançamentos idempotentes por gorjeta (`reference_type = GORJETA_CORRIDA`); push ao motorista. Pix e cartão entram pelo roteador de pagamentos (D2/D3) quando a cobrança com cartão salvo e o webhook estiverem na interface (Etapa 2, CAP-01/03/04/08; chaves B-01) — até lá são recusados com 409, nunca simulados.
- **RN-070 — Push em todas as transições.** Toda notificação ao usuário do app é gravada em `notifications` com o `users.id` da conta (nunca o `passageiros.id`/`motoristas.id`; passageiro sem conta não é notificado — P0-21) e enviada por push (FCM da franquia; sem ele, o projeto da Matriz), além do WS `notification.new`. Recebem push: passageiro — motorista aceitou, a caminho (PUSH-01), chegou, viagem iniciada/finalizada, cancelada pelo motorista ou sem motorista (PUSH-02/03), redespacho, pagamento recusado/estornado/Pix gerado, vencido ou pago (PUSH-04), decisão da contestação; motorista — oferta de corrida, corrida cancelada, cadastro aprovado/reprovado/bloqueado (PUSH-05), documento aprovado/reprovado e vencimento (PUSH-06, RN-071), saque processado (PUSH-07), gorjeta recebida.
- **RN-071 — Vencimento de documentos do motorista.** Um job de hora em hora (`DocumentoVencimentoWorkerService`, contexto de rede, desligável com `DOCUMENTO_VENCIMENTO_DESLIGADO=true`) olha o envio mais recente APROVADO de cada (motorista, tipo) com validade e manda um push em cada marco: 30, 7 e 1 dia antes e no vencimento. O marco avisado fica no documento (`aviso_vencimento_dias`, UPDATE condicional) — cada aviso sai uma vez só, mesmo com várias réplicas. No vencimento de documento **obrigatório**, o motorista ATIVO sai de operação: status `DOCUMENTACAO_PENDENTE` com o motivo e OFFLINE na hora. O reenvio pelo motorista reabre a análise: `DOCUMENTACAO_PENDENTE`/`AGUARDANDO_CORRECAO` → `EM_ANALISE`.
- **RN-074 — Desempenho do motorista.** `GET /corridas/minhas/desempenho` (só DRIVER, motorista e tenant pelo JWT), janela móvel de 30 dias. Taxa de aceitação = aceitas ÷ (aceitas + recusadas): aceitas são as corridas atribuídas ao motorista (`aceito_at` na janela, qualquer desfecho); recusadas, as ofertas que ele recusou explicitamente (`motoristas_recusaram`). Oferta expirada sem resposta ou pega por outro motorista não conta. Taxa de cancelamento = canceladas pelo motorista (`MOTORISTA_CANCELOU`) ÷ aceitas. Nota = média de `ratings` (F7-05). Sem dados no período a taxa/nota é `null` e o app mostra "—" — nunca 0% nem 100%. Tela `DRIVER_PERFORMANCE` ("Meu desempenho") mostra a fórmula.
- **F7-09 — Objeto esquecido: taxa de devolução e consulta paginada.** Achado o objeto, o passageiro escolhe RETIRADA (sem taxa) ou ENTREGA (com a taxa de devolução da franquia). A taxa é preço da franquia: `settings.LOST_ITEM_DELIVERY_FEE_CENTS` do tenant, com o valor global da Matriz como default de rede; inteiro em centavos de 0 a 50.000 (valor inválido = sem taxa). O app só exibe a cotação (`taxaEntregaCents` no detalhe); o servidor grava no protocolo (`lost_item_delivery_fee_cents`) no momento da escolha. A taxa é paga ao motorista na entrega — 100% dele, fora da comissão; a plataforma não cobra nem retém e a Matriz não recebe (D1). As listas de protocolos do passageiro e do motorista são paginadas (`page`, `limit` ≤ 50; `meta` com `total`).
- **COMP-F8-01 — Chat com o suporte.** A Central de Ajuda do app (passageiro e motorista) tem "Falar com o suporte". A conversa é um protocolo da Central de Suporte (tipo SOLICITACAO, subcategoria "Chat do app"), atendido pelo painel com as mesmas regras de SLA, RBAC e auditoria — não é um módulo paralelo. Usuário e franquia vêm sempre do JWT. Uma conversa aberta por usuário; depois de RESOLVIDO/FECHADO, a próxima mensagem abre outra. Resposta da equipe gera notificação ao usuário; mensagens internas nunca aparecem no app. Mensagem de 1 a 2.000 caracteres, até 20 por minuto.
- **TELA-40 — Fotos do veículo pelo app.** O motorista vê e envia/substitui as fotos das posições da galeria definidas pela plataforma (`GET /veiculos/fotos/posicoes`), sempre do veículo vinculado a ele (`/veiculos/me/fotos`, nunca um id do cliente), com a mesma validação do painel (tipo real pelos bytes, 3 MB, antivírus) e auditoria. A foto principal do cadastro (`foto_url`) e a remoção de fotos ficam só com a administração.

---

## 38. CATÁLOGO CONSOLIDADO DE REGRAS (RN) — DOC-01

Índice único de todo identificador `RN-…` citado no código (`backend/src`, `mobile/src`, `frontend/src`) ou criado pela auditoria do fluxo de mobilidade. Quando o código e este catálogo divergirem, vale o código (ver `CLAUDE.md`). Regra nova recebe o próximo número livre da faixa RN-0XX (hoje o maior em uso é **RN-081**) e entra aqui e na seção do tema.

### 38.1 Numeração original (RN-001 … RN-035)

A numeração original nunca foi publicada como catálogo. Só quatro números aparecem no código; os demais **não têm definição** e não devem ser reaproveitados com outro sentido.

| ID | Regra | Onde |
|---|---|---|
| RN-001 | **Não existe** (DOC-20). O "modelo de cobrança do motorista" é RN-MON-001/002 (38.2), e as modalidades estão na seção 17 | — |
| RN-002 | Isolamento multi-tenant: todo dado operacional pertence a um `tenant_id`; um tenant nunca lê nem escreve dado de outro (seção 3) | testes de `i18n` e `marketplace` |
| RN-004 | Cidade criada pela Matriz; uma cidade = uma franquia (seção 4) | `POST /master/cities` |
| RN-020 | Avaliação em escala de 1 a 5 (detalhes em RN-066) | `POST /ratings` |
| RN-027 | **Não existe** (DOC-19). A prontidão do tenant com 409 `TENANT_NOT_PRODUCTION_READY` é a **RN-036**; a homologação da franquia continua em `getActivationReadiness` + `activate()` (cidade, estado, ≥1 categoria ativa — responde 400 com as pendências) | — |
| RN-035 | Cidade é removida por soft delete (histórico preservado) | `b/cities/cities.controller.ts` |

### 38.2 Família RN-MON (monetização)

| ID | Regra | Onde |
|---|---|---|
| RN-MON-001 | Comissão padrão de 20% quando não há plano de cobrança. **Hoje vale só nas estimativas** (`BillingPlansService.calculateCommission`/`calculateCommissionForDriver`: ganho previsto no card da oferta, `platform_fee` da pré-autorização). No fechamento o fallback fixo foi removido: sem plano, ou com Diária/Assinatura fora do dia, vale o percentual da franquia na Regra Operacional (RN-065) | `b/billing-plans/billing-plans.service.ts` |
| RN-MON-002 | Cada tenant define a própria estratégia de preço e de cobrança: `PricingRule` e categorias por tenant (`calculateFare` devolve `null` sem regra, nunca um default de rede); plano de cobrança do motorista por tenant | `pricing-rules`, `service-categories`, `billing-plans` |
| RN-MON-004 | Royalty **mensal** da franquia à Matriz (percentual sobre o faturamento ou valor fixo, configurado em Franquias › Detalhes), calculado e auditado (RN-FRQ-004). É taxa da relação franquia × Matriz, não um corte por corrida (D1) | `b/franchisees` |
| RN-MON-007 | Isolamento total dos planos entre tenants: plano de outro tenant nunca é aplicado a um motorista | `b/billing-plans` |

RN-MON-003, RN-MON-005 e RN-MON-006 não são citados no código.

### 38.3 Família RN-IA (IA & Insights)

| ID | Regra | Onde |
|---|---|---|
| RN-IA-001 | Toda análise automatizada gera log obrigatório (`ai_logs`, gravado sem bloquear a resposta) | `b/ai/ai.service.ts` |
| RN-IA-002 | Análise auditável: o resultado completo fica gravado e é consultável em `GET /ai/logs` | `b/ai` |
| RN-IA-003 | Isolamento por tenant/cidade: a IA nunca lê dado de outro tenant | `fraud-detection`, `dynamic-pricing` |
| RN-IA-005 | A IA não executa ação crítica, só recomenda (seção 22) | `fraud-detection.service.ts` |

RN-IA-004 não é citada no código.

### 38.4 Outras famílias citadas no código

| ID | Regra | Onde |
|---|---|---|
| RN-FRQ-004 | Alteração da configuração de royalty é auditada | `b/franchisees` |
| RN-LGPD-001 | Registro de consentimento | `b/lgpd` |
| RN-LGPD-003 | Solicitações dos direitos do titular (fluxo com aprovação) | `b/lgpd` |
| RN-LGPD-004 | Portabilidade: exportação dos dados do titular, só com solicitação APROVADA | `b/lgpd` |
| RN-LGPD-005 | Exclusão por anonimização (mapa único de PII, transação única), só com solicitação APROVADA | `b/lgpd` |
| RN-SEC-001 | Auditoria global da Matriz (`GET /master/audit`) | `b/master` |
| RN-SEC-005 | MFA obrigatório no login dos papéis que o exigem (tempToken → QR → tokens finais) | `b/auth` |
| RN-WL-001 | Branding do White Label servido por endpoint público (slug) | `b/branding` |
| RN-WL-002 | Branding isolado por tenant | `b/branding` |
| RN-WL-005 | Só o White Label altera a própria marca; alteração versionada pela auditoria | `b/branding` |
| RN-PM-001 | Transferência de cidade entre tenants; motivo de suspensão é dado sensível | `b/cities` |
| RN-BD-003 | Toda movimentação financeira é auditada | `b/audit-logs` |
| RN-CANCEL-006 | "Cancelar por ausência" é motivo real (`PASSAGEIRO_AUSENTE`, ver RN-057) | migration `1700000067000` |
| RN-QA-003 … RN-QA-012 | Regras de teste: fluxo crítico de corridas, testes financeiros, máquina de estados e isolamento multi-tenant por módulo (RH, Corporativo, Serviços Personalizados, Veículos/Cercas, Notificações) | `*.spec.ts` |

### 38.5 Regras da auditoria do fluxo de mobilidade (RN-036 … RN-081)

Estado: ✅ implementada · ⏸ parcial ou bloqueada (motivo em `docs/auditoria/PROGRESSO.md`) · ⬜ não implementada.

| ID | Regra | Seção | Estado |
|---|---|---|---|
| RN-036 | Prontidão do tenant para produção (409 `TENANT_NOT_PRODUCTION_READY`) | 31 | ✅ |
| RN-037 | Bloqueio por status do motorista; online vem do servidor | 31 | ✅ |
| RN-038 | Telefone verificado por OTP (WhatsApp; SMS opcional) | 31 | ✅ (entrega real ⏸ B-03) |
| RN-039 | CNH obrigatória no autocadastro | 31 | ✅ |
| RN-040 | Termos versionados e consentimento LGPD | 31 | ✅ |
| RN-041 | Cotação travada (`quoteId`, 300 s) | 33 | ✅ |
| RN-042 | Distância e tempo por rota real (estimativa) e pelo trajeto real (fechamento) | 33, 36 | ✅ |
| RN-043 | Cobertura obrigatória já na estimativa | 33 | ✅ |
| RN-044 | Precedência de tarifa (categoria → PricingRule → 0) + cerca + dinâmica | 33 | ✅ |
| RN-045 | Formas de pagamento por franquia | 34 | ✅ |
| RN-046 | Pix com validade no servidor e devolução automática | 34 | ✅ |
| RN-047 | Classificação de erro do gateway e failover | 34 | ✅ |
| RN-048 | Ajuste estimativa → final no gateway | 36 | ✅ |
| RN-049 | Produção sem dry-run nem sandbox | 34 | ✅ |
| RN-050 | Gate de pagamento no aceite e nas transições | 34 | ✅ |
| RN-051 | Idempotência de ponta a ponta | 34 | ✅ |
| RN-052 | Estorno garantido (`ESTORNO_PENDENTE` com retry) | 34 | ✅ |
| RN-053 | Janela de busca, timer por oferta, repasse e exclusão | 32 | ✅ |
| RN-054 | Motorista ocupado não recebe nem aceita (409 `DRIVER_BUSY`) | 32 | ✅ |
| RN-055 | Taxa de cancelamento do passageiro por categoria | 35 | ✅ |
| RN-056 | Motivo de cancelamento por papel e redespacho | 35 | ✅ |
| RN-057 | No-show validado no servidor | 35 | ✅ |
| RN-058 | Taxa de espera calculada no servidor (fonte única, fechada no embarque) | 35 | ✅ |
| RN-059 | "Cheguei" e "Iniciar" por proximidade | 35 | ✅ |
| RN-060 | PIN de embarque | 35 | ✅ |
| RN-061 | Privacidade de contato (telefone fora dos DTOs, ligação mascarada) | 35 | ✅ (proxy de voz real ⏸ B-04) |
| RN-062 | Alteração de destino com novo preço e aceite do motorista | — | ⬜ (o destino não muda durante a corrida) |
| RN-063 | Fechamento atômico | 36 | ✅ |
| RN-064 | Corrida em dinheiro (recebimento, troco, "não pagou", limite de dívida) | 36 | ✅ |
| RN-065 | Diária/Assinatura: 100% só em dia; diária paga como requisito do despacho | 32, 36 | ✅ |
| RN-066 | Avaliação (prazo, unicidade, fonte única de nota, tags) | 37 | ✅ (P2-04 ⏸) |
| RN-067 | Gorjeta 100% ao motorista | 37 | ⏸ parcial (só pela carteira; Pix e cartão recusados com 409) |
| RN-068 | Contestação de valor | 37 | ✅ |
| RN-069 | Recibo gerado pelo servidor + e-mail | 37 | ✅ |
| RN-070 | Push em todas as transições; notificação gravada com `users.id` | 37 | ✅ |
| RN-071 | Vencimento de documentos do motorista | 37 | ✅ |
| RN-072 | Localização em segundo plano do motorista online | 35 | ✅ |
| RN-073 | Retomada da corrida ativa | 35 | ✅ |
| RN-074 | Desempenho do motorista (aceitação, cancelamento, nota) | 37 | ✅ |
| RN-075 | Alternância de perfil (mesma conta, dois papéis — D8) | 31 | ✅ |
| RN-076 | Avaliação pendente pulável, com lembrete (D7) | 37 | ✅ |
| RN-077 | Atributos da categoria (capacidade, bagagem, pet) | 33 | ✅ |
| RN-078 | Agendamento pelo passageiro | 33 | ✅ |
| RN-079 | Pix de corrida em aberto bloqueia nova corrida (409 `PIX_PENDENTE`) | 34 | ✅ |
| RN-080 | Mensalidade do motorista por parcela (boleto/Pix/crédito/débito) | 34 | ✅ |
| RN-081 | Diária por Pix com liberação automática | 34 | ✅ |

Regras sem número RN, mas com o mesmo peso, ficam nas seções 32–37 com o ID da auditoria: D1/DEC-01 (Matriz fora da corrida), CAP-13 (método × contexto), F2-12 (dinâmica por demanda), COMP-F2-02, F4-03 (VIP/Favorito/Específico), F5-05 (chat da corrida), F6-02, F6-04, F7-09, COMP-F8-01, TELA-32 e TELA-40.
