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
