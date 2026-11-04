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
- CANCELADA (pode ocorrer a partir de qualquer estado anterior à finalização)

Nenhuma corrida poderá:

- Pular estados

---

## 9. REGRA DE DESPACHO

O despacho é configurado pela franquia.

Modelos disponíveis:

- Mais Próximo
- Rodízio
- Motorista Específico
- Leilão
- Prioridade
- Híbrido

---

## 10. REGRA DE LEILÃO

Modelo:

- Aceitou Primeiro

Motoristas elegíveis recebem simultaneamente.

A corrida pertence ao primeiro que aceitar.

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

Pode variar por:

- Dia
- Horário
- Região
- Categoria
- Demanda

---

## 14. SERVIÇOS PERSONALIZADOS

Cada franquia possui autonomia total.

Pode:

- Criar
- Editar
- Excluir
- Ativar
- Desativar

Exemplos:

- Pet
- Wi-Fi
- Ar-condicionado
- Compras
- Bagagem Extra
- Cadeirinha

---

## 15. COMPATIBILIDADE DE SERVIÇOS

Serviços podem exigir:

- Categoria
- Veículo
- Motorista
- Documentação

---

## 16. DISTRIBUIÇÃO FINANCEIRA DOS SERVIÇOS

A Matriz não participa da divisão.

Participantes:

- Motorista
- Franquia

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

A plataforma suporta múltiplos gateways simultaneamente.

Exemplos:

- PIX
- Cartão
- Boleto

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

Regras novas numeradas pela auditoria (`docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md`, seção 5). Consolidação final: DOC-01 (Etapa 8).

- **RN-036 — Prontidão do tenant para produção.** O app só cadastra, autentica (DRIVER/PASSENGER) e cria corrida numa operação pronta: não é a Holding; status ATIVO; cidade e estado; ≥1 categoria ativa com tarifa configurada pelo franqueado; para passageiro, gateway de pagamento ativo **ou** dinheiro habilitado (`enabled_payment_methods` nulo = sem filtro); para motorista, contrato de parceria publicado, tipos de documento e ≥1 modalidade de cobrança. FCM é recomendado (sem ele o push usa o projeto da Matriz) e não bloqueia. Sem prontidão: **409 `TENANT_NOT_PRODUCTION_READY`** com `details.pendencias`; o app abre "serviço indisponível" com troca de cidade. Admin da franquia (painel) não passa por esta checagem. Nenhum item exige preço definido pela Matriz. Consulta: `GET /franchisees/:tenantId/production-readiness`.
- **RN-037 — Bloqueio por status do motorista.** Só motorista ATIVO entra no modo operacional (Home com Online e ofertas); os demais veem a situação da conta (`GET /motoristas/me/account-status`: status, motivo e pendências reais). O estado online vem sempre do servidor; suspender, bloquear ou reprovar força OFFLINE e fecha a sessão online (o despacho deve ignorar OFFLINE — COMP-F4-01, Etapa 4).
- **RN-038 — Telefone verificado por OTP (SMS) no cadastro.** Código de 6 dígitos, só o hash guardado, validade de 10 min, 5 tentativas, reenvio após 60 s e no máximo 3 envios por telefone em 15 min; o token de telefone verificado é de uso único e consumido na transação do cadastro. Telefone único por tenant. Envio por `SmsProvider`; sem provedor em produção responde 503 `SMS_PROVIDER_NOT_CONFIGURED` (provedor real pendente — B-03).
- **RN-039 — CNH obrigatória no autocadastro.** Número (11 dígitos, único), categoria e validade (não vencida); categoria compatível com o tipo de veículo da categoria escolhida (moto: A/AB; carro, SUV, táxi, utilitário: B ou superior; van: D/E).
- **RN-040 — Termos versionados.** Os documentos legais (Termos de Uso, Política de Privacidade, LGPD, Regras de Uso; LGPD do motorista) são servidos pelo backend com versão; a vigente é a publicada mais recente e uma versão publicada é imutável. Cadastro e reaceite só aceitam a versão vigente (defasada = 409 `TERMS_VERSION_OUTDATED`). Versão nova publicada pela Matriz exige novo aceite de todo o público antes de voltar a usar o app. Consentimento LGPD gravado na mesma transação em todos os cadastros (passageiro, motorista e criação de perfil).
- **RN-075 — Alternância de perfil.** A mesma conta pode ser passageiro e motorista. `users.role` é o perfil ativo da sessão; `users.perfis_app` lista os perfis que a conta possui (cada um com sua entidade, no mesmo tenant). Trocar de perfil reemite a sessão (tokens do perfil anterior deixam de valer) e respeita RN-036 do perfil de destino. Motorista cria o perfil de passageiro aceitando os termos de passageiro; passageiro vira motorista pelo mesmo autocadastro, sem criar outra conta.

## 32. SOLICITAÇÃO, CÁLCULO E COTAÇÃO (Etapa 3 — auditoria do fluxo de mobilidade)

- **RN-041 — Cotação travada.** `POST /corridas/estimar` calcula o preço no servidor e emite uma cotação (`quoteId`, `expiraEm`, validade de 300 s — `COTACAO_TTL_SEGUNDOS`), presa ao tenant e ao passageiro do JWT, com os pontos, paradas, categoria, serviços e cupom que a geraram (`corrida_cotacoes`, com RLS). `POST /corridas` do passageiro exige `quoteId`; a cotação é conferida (dona, validade, mesma corrida com tolerância de 50 m nos pontos) e consumida uma única vez dentro da transação da corrida. Recusas: `COTACAO_OBRIGATORIA`, `COTACAO_INVALIDA` (inexistente, de outro tenant ou de outro passageiro), `COTACAO_EXPIRADA`, `COTACAO_JA_USADA` (409), `COTACAO_DIVERGENTE`. A corrida grava `cotacao_id`/`valor_cotado` e a cobrança/reserva da confirmação usa o valor travado, nunca um recálculo nem valor do app. O valor final continua sendo fechado na finalização (Pix pós-pago — D3). Painel/atendimento e agendadas podem criar sem cotação.
- **RN-042 — Distância e tempo por rota real (estimativa).** A estimativa usa a rota real (Google Routes API, `computeRoutes` com as paradas como `intermediates`, chave do tenant ou global). Sem rota real (sem chave, API não habilitada, erro ou timeout de 4 s) aplica o fallback documentado: soma haversine dos trechos × 1,3 (fator de rota urbana), tempo a 30 km/h. A resposta e a cotação declaram a fonte (`fonteRota`: `ROTA_REAL` | `ESTIMATIVA_LINHA_RETA`) e devolvem a `polyline` da mesma rota usada no preço. O fechamento pelo trajeto real é da Etapa 6 (P0-10).
- **RN-043 — Cobertura obrigatória já na estimativa.** A área de atendimento da franquia são as suas cercas ATIVAS próprias de despacho (sem `categoriaUrbana`) que permitem embarque. Com ao menos uma configurada, a origem precisa estar dentro de uma delas — validado em `POST /corridas/estimar` **e** em `POST /corridas` (painel, atendimento e agendadas também): fora → **422 `FORA_DA_AREA_DE_COBERTURA`**. As restrições de embarque/desembarque das cercas também valem na estimativa (409), para nunca cotar o que o create recusaria. Franquia sem cerca de atendimento responde `cobertura: NAO_CONFIGURADA` (não bloqueia). O app mostra o estado "Fora da área de atendimento", com atalho para trocar o embarque, e não deixa seguir para a confirmação.
- **RN-044 — Precedência de tarifa.** Motor único (`CategoryPricingEngine`), na ordem: (1) a categoria da corrida quando **precificada** (ao menos um de bandeirada, km, minuto ou mínimo > 0) — bandeirada + km além da franquia (`includedDistanceKm`) × preço/km + minutos além da franquia (`includedTimeMinutes`) × preço/min, com piso no mínimo; (2) senão a `PricingRule` ativa do tenant (categoria sem preço próprio ou fluxo sem categoria); (3) senão 0. Sobre a base incide o multiplicador da cerca da origem (`Geofence.multiplicadorTarifa` de cerca ATIVA **do próprio tenant**, que case a categoria; várias → a maior; cerca de rede da Matriz não altera preço) e só depois a tarifa dinâmica (% sobre a base já multiplicada + fixo). A resposta detalha `breakdown.fonte`, a franquia aplicada e `multiplicadorCerca`. Vale igualmente na estimativa, na criação, nos cards do motorista, no fechamento e nos simuladores do painel.
