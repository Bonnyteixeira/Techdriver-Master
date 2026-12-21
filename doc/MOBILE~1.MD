# MOBILE_APP_SPECIFICATION.md

## Especificação Oficial dos Aplicativos Mobile TechDriver

---

## 1. OBJETIVO

Este documento define toda a arquitetura funcional dos aplicativos móveis da TechDriver.

Aplicativos suportados:

- TechDriver Passageiro
- TechDriver Motorista

Arquitetura:

- Aplicativo Único
- Perfil Passageiro
- Perfil Motorista

---

## 2. TECNOLOGIAS OFICIAIS

Framework: React Native

Base: Expo

Linguagem: TypeScript

Gerenciamento de Estado: Zustand

Navegação: React Navigation

---

## 3. ESTRUTURA DE PERFIS

Após login:

- Passageiro
- Motorista

O sistema carrega automaticamente:

- Permissões
- Menus
- Fluxos

---

## 4. ONBOARDING

Fluxo oficial:

1. Splash
2. Boas-vindas
3. Seleção de País
4. Seleção de Estado
5. Seleção de Cidade
6. Escolha de Perfil
7. Login
8. Cadastro

---

## 5. SPLASH SCREEN

Objetivo: Carregamento Inicial

Exibe:

- Logo TechDriver
- Tema Ativo
- Versão

---

## 6. TELA DE BOAS-VINDAS

Exibe:

- Mensagem
- Benefícios
- Entrar
- Cadastrar

---

## 7. LOCALIZAÇÃO

Usuário escolhe:

- País
- Estado
- Cidade

Utilizado para:

- Tenant
- Franquia
- Operação

---

## 8. PERFIL

Opções:

- Passageiro
- Motorista

---

## 9. LOGIN

Campos:

- Email
- Senha

Opções:

- Entrar
- Recuperar Senha

---

## 10. CADASTRO PASSAGEIRO

Campos:

- Nome
- Telefone
- Email
- Senha

Validação:

- OTP
- Email

---

## 11. CADASTRO MOTORISTA

Campos:

- Nome
- CPF
- CNH
- Telefone
- Email
- Senha

Upload:

- CNH
- CRLV
- Foto

---

## 12. APP PASSAGEIRO

Menu principal:

- Home
- Corridas
- Favoritos
- Promoções
- Marketplace
- Carteira
- Perfil

---

## 13. HOME PASSAGEIRO

Exibe:

- Mapa
- Origem
- Destino
- Categorias

---

## 14. SOLICITAÇÃO DE CORRIDA

Campos:

- Origem
- Destino

Opções:

- Categoria
- Serviços Personalizados
- Cupom

---

## 15. CATEGORIAS

Exemplos:

- Econômico
- Executivo
- SUV
- Pet
- Entrega

Carregadas da franquia.

---

## 16. SERVIÇOS PERSONALIZADOS

Exemplos:

- Wi-Fi
- Pet
- Mercado
- Ar Condicionado
- Bagagem

**Passageiro:** seleciona antes da corrida; cada serviço tem preço fixo, somado ao valor da corrida. A lista vem do painel da franquia — nada fixo no app.

**Motorista:**

- escolhe os serviços que oferece na etapa de serviços do cadastro;
- pode mudar a qualquer momento na tela **"Meus serviços"** (menu do motorista), que mostra o valor de cada serviço;
- quando a franquia cria um serviço novo, recebe o push "Novo serviço disponível", que abre "Meus serviços";
- só recebe corridas com serviços que ativou.

---

## 17. MATCHING

Após solicitar: Busca de Motorista

Tela exibe: "Procurando Motorista..."

---

## 18. MOTORISTA ENCONTRADO

Exibe:

- Nome
- Foto
- Nota
- Veículo
- Tempo de Chegada

---

## 19. ACOMPANHAMENTO DA CORRIDA

Exibe:

- Mapa
- Rota
- Tempo
- Motorista

Atualização: Tempo Real

---

## 20. PAGAMENTO

Métodos:

- PIX
- Cartão
- Dinheiro
- Carteira

---

## 21. AVALIAÇÃO

Após corrida:

- Nota
- Comentário

---

## 22. HISTÓRICO

Exibe:

- Corridas
- Valores
- Motoristas

---

## 23. PROMOÇÕES

Exibe:

- Cupons
- Campanhas
- Cashback

---

## 24. MARKETPLACE

Exibe:

- Produtos
- Serviços
- Promoções

---

## 25. CARTEIRA

Exibe:

- Saldo
- Cashback
- Créditos

---

## 26. PERFIL PASSAGEIRO

Campos:

- Foto
- Nome
- Telefone
- Email

---

## 27. APP MOTORISTA

Menu principal:

- Home
- Corridas
- Ganhos
- Carteira
- Marketplace
- Perfil

---

## 28. HOME MOTORISTA

Exibe:

- Mapa
- Status Online
- Status Offline

---

## 29. STATUS OPERACIONAL

Opções:

- Online
- Offline
- Pausado

---

## 30. NOVA CORRIDA

Recebe:

- Push
- Alarme Sonoro

---

## 31. ALARME SONORO

Obrigatório.

Função: alertar nova corrida

Configurações:

- Volume
- Ativar
- Desativar

---

## 32. ACEITE

Botões:

- Aceitar
- Recusar

---

## 33. CHEGADA

Botão: Cheguei

---

## 34. INICIAR CORRIDA

Botão: Iniciar Corrida

---

## 35. FINALIZAR CORRIDA

Botão: Finalizar Corrida

---

## 36. GANHOS

Exibe:

- Hoje
- Semana
- Mês

---

## 37. MODELOS OPERACIONAIS

Motorista pode operar em:

- Assinatura
- Diária
- Percentual
- Híbrido

Configurado pela franquia.

---

## 38. CARTEIRA MOTORISTA

Exibe:

- Saldo
- Saques
- Transferências

---

## 39. MARKETPLACE MOTORISTA

Exibe:

- Produtos
- Benefícios
- Parcerias

---

## 40. PERFIL MOTORISTA

Exibe:

- Foto
- Veículo
- Nota
- Documentos

---

## 41. TRACKING GPS

Obrigatório.

Atualização: Tempo Real

Utilizado por:

- Corridas
- Despacho
- Operação Live

---

## 42. DETECÇÃO DE FAKE GPS

Monitorar:

- Mock Location
- GPS Falso

---

## 43. ROOT E JAILBREAK

Detectar:

- Android Root
- iOS Jailbreak

---

## 44. NOTIFICAÇÕES

Tipos:

- Corridas
- Promoções
- Financeiro
- Marketplace

---

## 45. TEMAS

Disponíveis:

- Dark
- Light
- Gold

Alteração dinâmica.

---

## 46. MODO OFFLINE

Permitir: visualização parcial

Sincronização automática.

---

## 47. SEGURANÇA MOBILE

Aplicar:

- SSL Pinning
- JWT
- MFA
- Biometria

---

## 48. BIOMETRIA

Suporte:

- Face ID
- Touch ID
- Biometria Android

---

## 49. PERFORMANCE

Meta: Inicialização < 3 segundos

---

## 50. META OFICIAL

- Aplicativo Único
- 69 Telas
- Passageiro
- Motorista
- Tempo Real
- GPS
- Matching
- Alarme Sonoro
- Marketplace
- Corporativo
- Promoções
- Multi-Tenant
