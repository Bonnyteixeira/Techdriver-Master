// TGHS — conteúdo inicial do primeiro pacote de módulos (Dashboard
// Corporativo, Franquias, Categorias), conforme o rollout combinado.
// Cadastro/edição a partir daqui é feito via Plataforma & Integrações →
// Central de Ajuda Global (só Matriz) — este arquivo só popula o estado
// inicial de um banco novo, idempotente (run-seeds.ts pula quem já existe).
//
// Títulos/códigos batem com o rótulo REAL exibido na tela (confirmado por
// varredura no código de cada módulo), não com o nome genérico do prompt
// original quando eles divergem. Campos do prompt sem equivalente real na UI
// hoje foram deixados de fora — nada de tooltip apontando pra um campo que
// não existe: "Conversão" (Dashboard Corporativo — sem card de conversão
// ainda), "Capacidade"/"Bagagem" (Categorias — formulário não tem esses
// campos), "Limites" e "Repasse" isolado (Franquias — "Repasse" só existe
// embutido em frases de checkbox, não como campo próprio).
export interface HelpContentSeedItem {
  codigo: string;
  modulo: string;
  subpagina?: string;
  campo?: string;
  titulo: string;
  descricao: string;
  exemplo?: string;
  impacto?: string;
  boasPraticas?: string;
}

export const HELP_CONTENT_SEED: HelpContentSeedItem[] = [
  // ── Dashboard Corporativo ────────────────────────────────────────────────
  {
    codigo: 'dashboard_corporativo.motoristas_ativos',
    modulo: 'dashboard-corporativo', campo: 'motoristas_ativos',
    titulo: 'Motoristas Ativos',
    descricao: 'Quantidade de motoristas com status ATIVO na rede (ou na franquia selecionada), aptos a receber corridas.',
    exemplo: '128 motoristas ativos',
    impacto: 'Uma queda brusca pode indicar bloqueios em massa, documentação vencida ou problema de cadastro — vale cruzar com a aba Motoristas.',
    boasPraticas: 'Acompanhe a variação diária/semanal, não só o valor absoluto — a tendência importa mais que o número isolado.',
  },
  {
    codigo: 'dashboard_corporativo.passageiros_ativos',
    modulo: 'dashboard-corporativo', campo: 'passageiros_ativos',
    titulo: 'Passageiros Ativos',
    descricao: 'Quantidade de passageiros com pelo menos uma corrida no período analisado.',
    exemplo: '3.482 passageiros ativos no mês',
    impacto: 'Mede engajamento real da base — diferente do total de passageiros cadastrados, que inclui contas inativas.',
    boasPraticas: 'Compare com o total de corridas para estimar a frequência média de uso por passageiro.',
  },
  {
    codigo: 'dashboard_corporativo.corridas',
    modulo: 'dashboard-corporativo', campo: 'corridas',
    titulo: 'Corridas',
    descricao: 'Total de corridas finalizadas no período, somando todas as franquias visíveis para o seu papel.',
    exemplo: '1.204 corridas hoje',
    impacto: 'Base de cálculo para receita, ticket médio e comissões — qualquer distorção aqui se propaga para os demais indicadores.',
    boasPraticas: 'Sempre confira o filtro de período/franquia ativo antes de comparar números entre dias diferentes.',
  },
  {
    codigo: 'dashboard_corporativo.receita',
    modulo: 'dashboard-corporativo', campo: 'receita',
    titulo: 'Receita',
    descricao: 'Soma do valor total cobrado nas corridas finalizadas do período (receita bruta, antes de repasses e comissões).',
    exemplo: 'R$ 48.320,00',
    impacto: 'Não é o lucro da operação — para isso, veja Receita Líquida em Financeiro/Controladoria, que já desconta repasses a motoristas.',
    boasPraticas: 'Use sempre junto com o número de corridas para avaliar se a receita cresceu por volume ou por ticket médio.',
  },
  {
    codigo: 'dashboard_corporativo.ticket_medio',
    modulo: 'dashboard-corporativo', campo: 'ticket_medio',
    titulo: 'Ticket Médio',
    descricao: 'Valor médio cobrado por corrida no período (Receita ÷ número de corridas).',
    exemplo: 'R$ 24,15',
    impacto: 'Quedas no ticket médio com aumento de corridas podem indicar promoções agressivas ou mudança no mix de categorias usadas.',
    boasPraticas: 'Compare o ticket médio entre categorias de serviço (Economy, Premium etc.) para entender a composição.',
  },
  {
    codigo: 'dashboard_corporativo.franquias_ativas',
    modulo: 'dashboard-corporativo', campo: 'franquias_ativas',
    titulo: 'Franquias Ativas',
    descricao: 'Quantidade de franquias com operação ativa (status ATIVO) na rede.',
    exemplo: '14 franquias ativas',
    impacto: 'Franquias suspensas ou bloqueadas não entram nesse total, mesmo que tenham corridas históricas.',
    boasPraticas: 'Use o Ranking de Franquias para ver o desempenho individual por trás desse número agregado.',
  },

  // ── Franquias ────────────────────────────────────────────────────────────
  {
    codigo: 'franquias.valor_setup',
    modulo: 'franquias', campo: 'valor_setup',
    titulo: 'Valor de Setup',
    descricao: 'Valor de entrada (setup fee) cobrado da franqueada na assinatura do contrato, referente ao direito de uso da marca e do sistema.',
    exemplo: 'R$ 25.000,00',
    impacto: 'É cobrado uma única vez — não confundir com Royalties, que são recorrentes mensais.',
    boasPraticas: 'Defina o valor considerando o porte da cidade/região e o suporte de implantação incluído.',
  },
  {
    codigo: 'franquias.royalties',
    modulo: 'franquias', campo: 'royalties',
    titulo: 'Royalties',
    descricao: 'Percentual ou valor fixo mensal repassado pela franqueada à Matriz, calculado sobre o faturamento da operação (RN-MON-004).',
    exemplo: '5% sobre o faturamento bruto do mês',
    impacto: 'Royalty mal configurado distorce o Resultado Operacional tanto da Matriz quanto da franquia na Controladoria.',
    boasPraticas: 'No modelo híbrido, revise o valor fixo periodicamente — ele não se ajusta automaticamente à inflação ou ao crescimento da operação.',
  },
  {
    codigo: 'franquias.percentual_plataforma',
    modulo: 'franquias', campo: 'percentual_plataforma',
    titulo: 'Percentual da Plataforma (%)',
    descricao: 'Percentual retido sobre cada corrida para cobrir custos de infraestrutura, gateway de pagamento e manutenção do app.',
    exemplo: '2,5% por corrida',
    impacto: 'Diferente do Royalty — é calculado por transação, não sobre o faturamento consolidado do mês.',
    boasPraticas: 'Mantenha o percentual visível no repasse ao motorista para evitar contestações sobre valores líquidos recebidos.',
  },
  {
    codigo: 'franquias.modelo_operacional',
    modulo: 'franquias', campo: 'modelo_operacional',
    titulo: 'Modelo Operacional',
    descricao: 'Define como os motoristas são cobrados pela franquia: percentual por corrida, diária fixa (DAILY_FEE) ou híbrido (percentual + diária).',
    exemplo: 'Híbrido: 15% por corrida + R$ 20,00/dia',
    impacto: 'Muda diretamente como o Financeiro calcula repasses e como a Central de Cobrança gera as diárias.',
    boasPraticas: 'Escolha o modelo alinhado ao perfil da frota — diária fixa tende a funcionar melhor em cidades com alta demanda constante.',
  },

  // ── Categorias ───────────────────────────────────────────────────────────
  {
    codigo: 'categorias.preco_base',
    modulo: 'categorias', campo: 'preco_base',
    titulo: 'Preço Base',
    descricao: 'Valor fixo cobrado no início de toda corrida dessa categoria, antes de somar distância e tempo (bandeirada).',
    exemplo: 'R$ 5,00',
    impacto: 'Afeta diretamente corridas curtas — um preço base alto pode tornar a categoria pouco competitiva para trajetos pequenos.',
    boasPraticas: 'Compare com o preço base de categorias concorrentes na mesma região antes de ajustar.',
  },
  {
    codigo: 'categorias.preco_por_km',
    modulo: 'categorias', campo: 'preco_por_km',
    titulo: 'Preço por Quilômetro',
    descricao: 'Valor cobrado por quilômetro percorrido durante a corrida, somado ao preço base e ao preço por minuto.',
    exemplo: 'R$ 1,50',
    impacto: 'Valores elevados aumentam o valor final de corridas longas mais que proporcionalmente às curtas.',
    boasPraticas: 'Utilize valores compatíveis com o custo de combustível/manutenção da sua região.',
  },
  {
    codigo: 'categorias.preco_por_minuto',
    modulo: 'categorias', campo: 'preco_por_minuto',
    titulo: 'Preço por Minuto',
    descricao: 'Valor cobrado por minuto de duração da corrida (rodando ou parado no trânsito), somado ao preço base e por KM.',
    exemplo: 'R$ 0,35',
    impacto: 'Pesa mais em cidades com trânsito lento — corridas curtas em distância mas longas em tempo ficam mais caras.',
    boasPraticas: 'Em cidades com trânsito intenso, considere um preço por minuto um pouco mais alto que o padrão para compensar o tempo ocioso do motorista.',
  },
  {
    codigo: 'categorias.valor_minimo_corrida',
    modulo: 'categorias', campo: 'valor_minimo_corrida',
    titulo: 'Valor Mínimo da Corrida',
    descricao: 'Valor mínimo garantido para qualquer corrida dessa categoria, mesmo que o cálculo por distância/tempo resulte em valor menor.',
    exemplo: 'R$ 8,00',
    impacto: 'Protege o motorista em corridas muito curtas, que de outra forma poderiam não cobrir o custo mínimo do deslocamento.',
    boasPraticas: 'Defina o valor mínimo considerando o preço base mais um trajeto curto típico (ex.: 1–2 km).',
  },

  // ── Motoristas, Passageiros, Veículos, Corridas (2º pacote do rollout) ────
  // "Carteira" (Passageiros) e "Aceitação" (Corridas) ficaram de fora — sem
  // equivalente real na UI hoje (Passageiros não tem carteira digital própria
  // no módulo; Corridas Tempo Real não tem taxa de aceitação, só existe em
  // Analytics, fora do escopo deste pacote).
  {
    codigo: 'motoristas.documentos_obrigatorios',
    modulo: 'motoristas', subpagina: 'documentos-obrigatorios',
    titulo: 'Documentos Obrigatórios',
    descricao: 'Lista de documentos que o motorista precisa enviar e ter aprovados para operar na plataforma (CNH, CRLV, antecedentes etc.).',
    exemplo: 'CNH categoria B ou superior, dentro da validade',
    impacto: 'Um documento marcado como obrigatório bloqueia a aprovação do motorista até ser enviado e validado.',
    boasPraticas: 'Exija só o que a legislação local realmente pede — documentos demais aumentam a desistência no cadastro.',
  },
  {
    codigo: 'motoristas.aprovacoes',
    modulo: 'motoristas', subpagina: 'aprovacoes',
    titulo: 'Aprovações',
    descricao: 'Central de análise documental — onde a equipe da franquia aprova ou reprova o cadastro e os documentos enviados pelo motorista.',
    exemplo: 'Motorista PENDENTE → documentos em análise → ATIVO ou reprovado com motivo',
    impacto: 'Enquanto não aprovado, o motorista não aparece disponível para receber corridas.',
    boasPraticas: 'Sempre registre o motivo da reprovação — é isso que aparece pro motorista corrigir e reenviar.',
  },
  {
    codigo: 'motoristas.bloqueios_suspensoes',
    modulo: 'motoristas', subpagina: 'bloqueios-suspensoes',
    titulo: 'Bloqueios e Suspensões',
    descricao: 'Central disciplinar — registra bloqueios (permanentes) e suspensões (temporárias) aplicadas a um motorista, com o motivo de cada ação.',
    exemplo: 'Suspensão de 7 dias por reincidência de cancelamentos',
    impacto: 'Um motorista bloqueado ou suspenso não recebe novas solicitações de corrida enquanto a ação estiver ativa.',
    boasPraticas: 'Prefira suspensão a bloqueio para primeiras ocorrências — bloqueio é mais difícil de reverter operacionalmente.',
  },
  {
    codigo: 'motoristas.status',
    modulo: 'motoristas', campo: 'status',
    titulo: 'Status',
    descricao: 'Situação atual do motorista na plataforma: Ativo (pode receber corridas), Inativo (cadastro pausado) ou Pendente (aguardando aprovação).',
    exemplo: 'Ativo',
    impacto: 'Só motoristas com status Ativo entram no matching de novas corridas.',
    boasPraticas: 'Use Inativo para pausas temporárias por escolha do motorista — reserve Bloqueios/Suspensões para questões disciplinares.',
  },
  {
    codigo: 'passageiros.status',
    modulo: 'passageiros', campo: 'status',
    titulo: 'Status',
    descricao: 'Situação atual do passageiro na plataforma: Ativo, Inativo ou Pendente.',
    exemplo: 'Ativo',
    impacto: 'Passageiros fora do status Ativo podem ter restrições para solicitar novas corridas, dependendo da configuração da franquia.',
    boasPraticas: 'Verifique o histórico de bloqueios/suspensões antes de reativar manualmente um passageiro.',
  },
  {
    codigo: 'passageiros.aprovacoes',
    modulo: 'passageiros', subpagina: 'aprovacoes',
    titulo: 'Aprovações',
    descricao: 'Central de validação dos novos cadastros de passageiros antes de liberarem o uso completo do app.',
    exemplo: 'Cadastro novo → validação de telefone/e-mail → liberado',
    impacto: 'Enquanto pendente, o passageiro pode ter funcionalidades limitadas (ex.: solicitar corrida) até a validação.',
    boasPraticas: 'Ative a validação de telefone por padrão — reduz cadastros falsos sem gerar tanto atrito quanto documento.',
  },
  {
    codigo: 'veiculos.categorias_permitidas',
    modulo: 'veiculos', campo: 'categorias_permitidas',
    titulo: 'Categorias Permitidas',
    descricao: 'Categorias de serviço (Econômico, Executivo, SUV, Táxi, Moto) que este veículo específico está habilitado a operar.',
    exemplo: 'Econômico + Executivo',
    impacto: 'O veículo só é oferecido para corridas das categorias marcadas aqui — mesmo que o motorista esteja habilitado em mais categorias.',
    boasPraticas: 'Confirme que o veículo atende fisicamente aos requisitos da categoria (ex.: ar-condicionado para Executivo) antes de habilitar.',
  },
  {
    codigo: 'veiculos.ano',
    modulo: 'veiculos', campo: 'ano',
    titulo: 'Ano Fabricação / Ano Modelo',
    descricao: 'Ano Fabricação é o ano em que o veículo foi efetivamente fabricado; Ano Modelo é o ano de referência comercial (pode ser o ano seguinte à fabricação).',
    exemplo: 'Fabricação 2023 / Modelo 2024',
    impacto: 'Muitas franquias usam a idade do veículo (baseada no Ano Fabricação) como critério de elegibilidade por categoria.',
    boasPraticas: 'Preencha os dois campos exatamente como aparecem no CRLV — divergência aqui costuma travar validação de documentação depois.',
  },
  {
    codigo: 'veiculos.documentacao',
    modulo: 'veiculos', subpagina: 'configuracoes', campo: 'documentacao',
    titulo: 'Documentação',
    descricao: 'Regras de controle de vencimento de documentos do veículo (CRLV, seguro etc.) configuradas para a franquia.',
    exemplo: 'Alertar 30 dias antes do vencimento do CRLV',
    impacto: 'Com o controle de vencimento ativo, veículos com documentação vencida podem ser bloqueados automaticamente de operar.',
    boasPraticas: 'Configure o alerta com antecedência suficiente para o motorista conseguir regularizar sem ficar parado.',
  },
  {
    codigo: 'veiculos.status',
    modulo: 'veiculos', campo: 'status',
    titulo: 'Status',
    descricao: 'Situação atual do veículo na plataforma: Ativo (pode operar), Inativo, Suspenso ou Bloqueado.',
    exemplo: 'Ativo',
    impacto: 'Só veículos com status Ativo aparecem disponíveis para vínculo em novas corridas.',
    boasPraticas: 'Use os botões de Ativar/Suspender/Bloquear na tela do veículo em vez de editar o status diretamente — eles registram o motivo da mudança.',
  },
  {
    codigo: 'corridas.distancia',
    modulo: 'corridas-tempo-real', campo: 'distancia',
    titulo: 'Distância',
    descricao: 'Distância total percorrida durante a corrida, calculada a partir do trajeto real registrado pelo app do motorista.',
    exemplo: '8,4 km',
    impacto: 'É um dos componentes usados no cálculo do valor final da corrida (junto com o Preço por KM da categoria).',
    boasPraticas: 'Divergências grandes entre distância estimada e distância real geralmente indicam desvio de rota ou GPS instável — vale investigar em Ocorrências.',
  },
  {
    codigo: 'corridas.tempo',
    modulo: 'corridas-tempo-real', campo: 'duracao',
    titulo: 'Duração',
    descricao: 'Tempo total da corrida, do início ao fim, usado junto com o Preço por Minuto da categoria para compor o valor final.',
    exemplo: '23 min',
    impacto: 'Em cidades com trânsito intenso, a duração pode pesar mais no valor final do que a distância percorrida.',
    boasPraticas: 'Compare com o Tempo Médio de Viagem do Dashboard para identificar corridas fora do padrão.',
  },
  {
    codigo: 'corridas.canceladas',
    modulo: 'corridas-tempo-real', campo: 'canceladas',
    titulo: 'Canceladas',
    descricao: 'Quantidade de corridas canceladas no período — tanto pelo passageiro quanto pelo motorista, antes da finalização.',
    exemplo: '12 corridas canceladas hoje',
    impacto: 'Um volume alto de cancelamentos pode indicar tempo de espera excessivo, problema de matching ou má experiência do motorista/passageiro.',
    boasPraticas: 'Use a aba Canceladas para auditar o motivo de cada cancelamento antes de tomar ação disciplinar com o motorista.',
  },

  // ── Financeiro, Pagamentos, Controladoria (3º pacote do rollout) ──────────
  // Contabilidade não entrou neste pacote: nenhum dos 4 campos pedidos no
  // prompt (Regime Tributário, ISS, PIS, COFINS) existe de verdade no módulo
  // Contabilidade hoje — "Regime Tributário" existe, mas em Controladoria
  // (pages/configuracoes), não em Contabilidade; ISS/PIS/COFINS não existem
  // em lugar nenhum do frontend. "Split" (Pagamentos) também ficou de fora
  // pelo mesmo motivo — só existe em Serviços Personalizados, outro módulo.
  {
    codigo: 'financeiro.receita_bruta',
    modulo: 'financeiro', campo: 'receita_bruta',
    titulo: 'Receita Bruta',
    descricao: 'Soma de todo o valor cobrado nas corridas finalizadas do período, antes de descontar repasses a motoristas e taxas.',
    exemplo: 'R$ 182.400,00',
    impacto: 'Não representa o lucro real da operação — para isso, veja Receita Líquida, que já desconta o repasse aos motoristas.',
    boasPraticas: 'Use sempre junto com Receita Líquida para entender a margem real, não só o volume bruto movimentado.',
  },
  {
    codigo: 'financeiro.receita_liquida',
    modulo: 'financeiro', campo: 'receita_liquida',
    titulo: 'Receita Líquida',
    descricao: 'Receita Bruta menos o valor repassado aos motoristas — é o que efetivamente fica com a franquia/Matriz antes de outras despesas.',
    exemplo: 'R$ 27.360,00 (15% de comissão sobre R$ 182.400,00 de bruto)',
    impacto: 'É a base mais próxima do lucro operacional antes de despesas administrativas — acompanhe a tendência mês a mês.',
    boasPraticas: 'Compare a Receita Líquida com o Resultado Operacional da Controladoria para conferir se as despesas fixas estão sob controle.',
  },
  {
    codigo: 'financeiro.saldo_atual',
    modulo: 'financeiro', campo: 'saldo_atual',
    titulo: 'Saldo Atual',
    descricao: 'Saldo disponível em carteira (wallet) no momento — soma de todas as entradas menos saídas já processadas.',
    exemplo: 'R$ 8.540,00',
    impacto: 'É o valor real disponível para saque/repasse agora, diferente do Saldo Projetado, que inclui recebíveis futuros.',
    boasPraticas: 'Não confunda com Receita Líquida — o saldo pode ser menor se houver repasses pendentes de processamento.',
  },
  {
    codigo: 'financeiro.comissoes',
    modulo: 'financeiro', subpagina: 'comissoes',
    titulo: 'Comissões',
    descricao: 'Percentual retido sobre cada corrida como receita da franquia/plataforma — calculado automaticamente a cada corrida finalizada.',
    exemplo: '15% sobre o valor da corrida',
    impacto: 'O percentual de comissão é o principal driver da Receita Líquida — pequenas mudanças afetam o resultado de forma proporcional ao volume de corridas.',
    boasPraticas: 'Ajustes no percentual de comissão devem ser comunicados aos motoristas com antecedência — impacta diretamente o repasse que eles recebem.',
  },
  {
    codigo: 'pagamentos.pix',
    modulo: 'pagamentos', subpagina: 'pix',
    titulo: 'PIX',
    descricao: 'Pagamentos recebidos via PIX — método instantâneo, geralmente com confirmação em segundos pelo gateway.',
    exemplo: '342 PIX processados hoje',
    impacto: 'PIX costuma ter a menor taxa de falha entre os métodos de pagamento — quedas nesse indicador merecem investigação no gateway.',
    boasPraticas: 'Monitore PIX Pendentes regularmente — um PIX parado por muito tempo geralmente indica problema de integração com o gateway, não do passageiro.',
  },
  {
    codigo: 'pagamentos.cartoes',
    modulo: 'pagamentos', subpagina: 'cartoes',
    titulo: 'Cartões',
    descricao: 'Pagamentos recebidos via cartão de crédito ou débito, processados pelo gateway configurado na franquia.',
    exemplo: 'R$ 12.480,00 processados em cartão hoje',
    impacto: 'Cartão de crédito costuma ter prazo de compensação maior que PIX — isso afeta o Saldo Atual disponível para repasse.',
    boasPraticas: 'Acompanhe a taxa de recusa por bandeira — recusas recorrentes de uma bandeira específica podem indicar problema de configuração no gateway.',
  },
  {
    codigo: 'pagamentos.gateway',
    modulo: 'pagamentos', campo: 'gateway',
    titulo: 'Gateway',
    descricao: 'Provedor externo responsável por processar o pagamento (ex.: Asaas, Mercado Pago, Stripe) — configurado por franquia no Wizard de Integrações.',
    exemplo: 'Asaas',
    impacto: 'Cada gateway tem taxas e prazos de repasse próprios — a escolha afeta diretamente o custo por transação da franquia.',
    boasPraticas: 'Teste a conectividade do gateway em Plataforma & Integrações antes de trocar de provedor em produção.',
  },
  {
    codigo: 'controladoria.dre',
    modulo: 'controladoria', subpagina: 'dre',
    titulo: 'DRE Gerencial',
    descricao: 'Demonstrativo de Resultado do Exercício — visão consolidada de receitas, despesas e lucro, atualizada automaticamente a partir dos dados operacionais.',
    exemplo: 'Receita Bruta → (–) Despesas → Lucro Operacional → (–) Impostos → Lucro Líquido',
    impacto: 'É o relatório-base para decisões estratégicas — qualquer divergência aqui geralmente vem de lançamento de despesa incorreto ou receita não conciliada.',
    boasPraticas: 'Compare o DRE mês a mês, não só o valor absoluto — tendências revelam problemas antes que apareçam no caixa.',
  },
  {
    codigo: 'controladoria.ebitda',
    modulo: 'controladoria', campo: 'ebitda',
    titulo: 'EBITDA',
    descricao: 'Lucro antes de juros, impostos, depreciação e amortização — mede a geração de caixa operacional da rede, sem efeitos financeiros/contábeis.',
    exemplo: 'R$ 45.200,00',
    impacto: 'É o indicador mais usado para comparar a saúde operacional entre franquias de tamanhos diferentes, já que ignora estrutura de capital.',
    boasPraticas: 'Use EBITDA para comparar franquias entre si; use Lucro Líquido para saber quanto realmente sobra no caixa.',
  },
  {
    codigo: 'controladoria.margem_liquida',
    modulo: 'controladoria', campo: 'margem_liquida',
    titulo: 'Margem Líquida',
    descricao: 'Percentual do Lucro Líquido em relação à Receita Bruta — mostra quanto de cada real faturado vira lucro de fato.',
    exemplo: '18,5%',
    impacto: 'Margem em queda com receita estável geralmente indica aumento de despesas fixas ou repasses acima do planejado.',
    boasPraticas: 'Compare a margem líquida da franquia com a média da rede — desvios grandes merecem uma revisão de custos operacionais.',
  },
  {
    codigo: 'controladoria.resultado_operacional',
    modulo: 'controladoria', campo: 'resultado_operacional',
    titulo: 'Resultado Operacional',
    descricao: 'Lucro gerado pela operação principal do negócio, antes de impostos e resultados financeiros não-operacionais (também chamado de Lucro Operacional na DRE).',
    exemplo: 'R$ 38.900,00',
    impacto: 'É o indicador mais direto da saúde do negócio "puro" — isolado de efeitos financeiros como juros de empréstimos ou investimentos.',
    boasPraticas: 'Resultado Operacional negativo por 2+ meses seguidos é sinal de alerta que merece revisão de estrutura de custos, não só de receita.',
  },
  {
    codigo: 'controladoria.regime_tributario',
    modulo: 'controladoria', subpagina: 'configuracoes', campo: 'regime_tributario',
    titulo: 'Regime Tributário',
    descricao: 'Define a base de cálculo fiscal aplicada à rede (Simples Nacional, Lucro Presumido ou Lucro Real) — usada nos cálculos automáticos de impostos da DRE.',
    exemplo: 'Simples Nacional',
    impacto: 'O regime tributário afeta diretamente a Alíquota Padrão usada no cálculo de impostos — trocar o regime sem ajustar a alíquota distorce o DRE.',
    boasPraticas: 'Alterações de regime tributário devem ser validadas com o contador da franquia antes de aplicadas aqui — o impacto fiscal é real, não só de relatório.',
  },

  // ── Analytics, IA & Insights, Recursos Humanos (4º pacote do rollout) ────
  // Segurança (seguranca-risco) ficou de fora deste pacote: os 4 campos
  // pedidos no prompt (MFA, Whitelist, Logs, Permissões) descrevem
  // segurança de conta/usuário do sistema, mas o módulo seguranca-risco do
  // TechDriver é sobre risco operacional de corrida (ocorrências, fraude,
  // bloqueios, botão de pânico) — um domínio completamente diferente.
  // Nenhum dos 4 rótulos existe ali; os equivalentes reais (MFA, Permissões)
  // ficam em usuarios-administrativos, módulo fora do escopo deste rollout.
  // "CAC"/"LTV" (Analytics) e "Temperatura" (IA & Insights) também ficaram
  // de fora — não existem em lugar nenhum do frontend hoje. "Churn" também
  // foi deixado de fora: o campo mais próximo, "Taxa de Cancelamento", é um
  // conceito diferente (cancelamento de corrida, não perda de cliente).
  {
    codigo: 'analytics.conversoes',
    modulo: 'analytics', subpagina: 'marketing', campo: 'conversoes',
    titulo: 'Conversões',
    descricao: 'Quantidade de campanhas de marketing que resultaram em ação efetiva do usuário (ex.: primeiro uso de cupom, cadastro concluído a partir de uma campanha).',
    exemplo: '284 conversões no mês',
    impacto: 'É o indicador mais direto de retorno de uma campanha — compare com o custo da campanha para estimar o ROI.',
    boasPraticas: 'Acompanhe conversões por campanha individualmente, não só o total agregado — campanhas ruins escondidas em meio a boas distorcem a leitura.',
  },
  {
    codigo: 'analytics.ticket_medio',
    modulo: 'analytics', campo: 'ticket_medio',
    titulo: 'Ticket Médio',
    descricao: 'Valor médio das corridas no período analisado (Receita ÷ número de corridas), disponível nas visões Executiva e de Passageiros.',
    exemplo: 'R$ 23,80',
    impacto: 'Quedas no ticket médio junto com aumento de corridas geralmente indicam promoções agressivas ou mudança no mix de categorias usadas.',
    boasPraticas: 'Compare o ticket médio entre segmentos (categoria, região, horário) para identificar onde o valor está sendo puxado para baixo.',
  },
  {
    codigo: 'ia_insights.modelo_utilizado',
    modulo: 'ia-insights', subpagina: 'configuracoes', campo: 'modelo_utilizado',
    titulo: 'Modelo Utilizado',
    descricao: 'Modelo de IA atualmente em uso para gerar os insights da rede — configurado (somente leitura aqui) em Franquias → Cadastro → Integrações.',
    exemplo: 'gpt-5.5',
    impacto: 'Trocar o modelo pode mudar a qualidade e o custo dos insights gerados — modelos maiores tendem a ser mais precisos e mais caros por token.',
    boasPraticas: 'Para alterar o modelo, edite em Franquias → Cadastro → Integrações — esta tela é só leitura por design, para evitar configuração duplicada.',
  },
  {
    codigo: 'ia_insights.modelo',
    modulo: 'franquias', subpagina: 'cadastro', campo: 'ia_modelo',
    titulo: 'Modelo (Integração de IA)',
    descricao: 'Identificador do modelo de IA usado pela franquia para gerar insights automáticos (ex.: análise de risco, precificação dinâmica).',
    exemplo: 'gpt-5.5, claude-opus, gemini-pro',
    impacto: 'Este é o campo-fonte: o que aparece em IA & Insights → Configurações → Modelo Utilizado vem diretamente daqui.',
    boasPraticas: 'Use exatamente o identificador de modelo esperado pelo provedor escolhido (ex.: nome exato da API da OpenAI/Anthropic/Google) — nomes incorretos falham silenciosamente na primeira chamada.',
  },
  {
    codigo: 'ia_insights.limite_tokens',
    modulo: 'franquias', subpagina: 'cadastro', campo: 'ia_limite_mensal',
    titulo: 'Limite Mensal (Tokens)',
    descricao: 'Quantidade máxima de tokens de IA que a franquia pode consumir por mês antes de as análises automáticas pararem de rodar.',
    exemplo: '1.000.000 tokens/mês',
    impacto: 'Ao atingir o limite, novos insights/análises de IA param de ser gerados até o próximo ciclo mensal ou aumento manual do limite.',
    boasPraticas: 'Dimensione o limite considerando o volume de corridas da franquia — operações maiores geram mais eventos para a IA analisar.',
  },
  {
    codigo: 'recursos_humanos.cargo',
    modulo: 'recursos-humanos', subpagina: 'funcionarios', campo: 'cargo',
    titulo: 'Cargo',
    descricao: 'Título do cargo do colaborador dentro da franquia — campo livre, opcional, complementar à Função (que já define permissões e hierarquia).',
    exemplo: 'Analista de Operações Sênior',
    impacto: 'É apenas informativo/organizacional — não afeta permissões de acesso ao sistema, isso é controlado pela Função e pelo Perfil de Acesso.',
    boasPraticas: 'Use um padrão de nomenclatura consistente entre colaboradores da mesma área para facilitar relatórios e organogramas.',
  },
  {
    codigo: 'recursos_humanos.perfil_acesso',
    modulo: 'recursos-humanos', subpagina: 'funcionarios', campo: 'perfil_acesso',
    titulo: 'Perfil de Acesso',
    descricao: 'Define o nível de acesso do colaborador ao sistema quando "Possui acesso ao sistema" está ativado — controla quais módulos e ações ele pode ver/executar.',
    exemplo: 'Gerente Operacional',
    impacto: 'Ativar acesso ao sistema cria automaticamente um usuário para o colaborador, com as permissões do perfil selecionado.',
    boasPraticas: 'Escolha o perfil com o menor nível de acesso necessário para a função do colaborador — mais fácil de expandir depois do que revogar acesso já concedido.',
  },
  {
    codigo: 'recursos_humanos.permissoes',
    modulo: 'recursos-humanos', subpagina: 'permissoes',
    titulo: 'Permissões',
    descricao: 'Central de controle granular de acesso — permite editar quais módulos e ações cada funcionário ou função pode acessar no sistema.',
    exemplo: 'Função "Suporte N1" → acesso só a Central de Atendimento e Central de Suporte',
    impacto: 'Alterar permissões de uma Função afeta todos os funcionários vinculados a ela — para um caso individual, edite o funcionário diretamente.',
    boasPraticas: 'Prefira conceder permissões por Função em vez de por funcionário individual — mais fácil de auditar e manter consistente ao longo do tempo.',
  },

  // ── Jurídico & Contratos, Marketing & Promoções, Marketplace (5º pacote) ─
  // "Taxas" (Marketplace) ficou de fora — não existe em nenhum lugar do
  // módulo; o mecanismo real de cobrança lá é "Comissões"/"Comissão (%)",
  // já coberto. Em Jurídico & Contratos, "Contrato" e "Licença" só existem
  // como plural ("Contratos"/"Licenças") em título de tela — não há card
  // isolado no singular.
  {
    codigo: 'juridico_contratos.contratos',
    modulo: 'juridico-contratos', subpagina: 'contratos',
    titulo: 'Contratos',
    descricao: 'Cadastro de contratos entre a Matriz e franquias/parceiros/prestadores — a única sub-tela do módulo com backend real (as demais são protótipo).',
    exemplo: 'Contrato de Franquia, vigência 24 meses, renovação automática',
    impacto: 'Contratos vencidos ou próximos do vencimento aparecem em Pendências Jurídicas — acompanhe para não deixar renovações passarem batido.',
    boasPraticas: 'Sempre anexe o arquivo do contrato assinado — o campo "Arquivo do Contrato" fica vinculado ao registro para consulta futura.',
  },
  {
    codigo: 'juridico_contratos.licencas',
    modulo: 'juridico-contratos', subpagina: 'licencas-autorizacoes',
    titulo: 'Licenças',
    descricao: 'Licenças e alvarás necessários para a operação legal da franquia em cada cidade (ex.: alvará de transporte, licença municipal).',
    exemplo: 'Alvará de Transporte Municipal — São Paulo/SP',
    impacto: 'Licenças vencidas podem impedir legalmente a operação da franquia na cidade — acompanhe junto com Pendências Jurídicas.',
    boasPraticas: 'Cadastre a Data de Validade assim que a licença for emitida — é o campo que alimenta os alertas de vencimento.',
  },
  {
    codigo: 'juridico_contratos.validade',
    modulo: 'juridico-contratos', campo: 'validade',
    titulo: 'Validade',
    descricao: 'Data limite até quando a licença, autorização ou assinatura permanece válida — depois dela, o documento passa a status vencido.',
    exemplo: '31/12/2026',
    impacto: 'Documentos vencidos aparecem automaticamente em Pendências Jurídicas e nos StatTiles de "Vencendo"/"Vencidos" do Dashboard.',
    boasPraticas: 'Cadastre a validade assim que o documento for emitido, não só quando for renovar — é isso que permite alertas com antecedência.',
  },
  {
    codigo: 'marketing_promocoes.campanhas',
    modulo: 'cupons', subpagina: 'campanhas',
    titulo: 'Campanhas',
    descricao: 'Campanhas de marketing com período, público-alvo e regras próprias — podem combinar cupons, cashback ou outros incentivos.',
    exemplo: 'Campanha "Verão 2026" — 15% de desconto em corridas de praia, válida até 31/03',
    impacto: 'Campanhas ativas consomem orçamento de marketing e afetam diretamente o indicador de Conversões em Analytics.',
    boasPraticas: 'Defina sempre uma data de encerramento — campanhas sem prazo tendem a ser esquecidas ativas, consumindo orçamento sem necessidade.',
  },
  {
    codigo: 'marketing_promocoes.cashback',
    modulo: 'cupons', subpagina: 'cashback',
    titulo: 'Cashback',
    descricao: 'Regras de devolução de parte do valor da corrida como crédito para o passageiro usar em corridas futuras.',
    exemplo: '5% de cashback em corridas acima de R$ 20,00',
    impacto: 'Cashback gerado é passivo financeiro da franquia — cresce o saldo de crédito dos passageiros até ser efetivamente utilizado.',
    boasPraticas: 'Monitore Cashback Gerado vs. Cashback Utilizado — uma diferença muito grande pode indicar que o valor oferecido não está sendo atrativo o suficiente.',
  },
  {
    codigo: 'marketing_promocoes.cupons',
    modulo: 'cupons', subpagina: 'cupons',
    titulo: 'Cupons',
    descricao: 'Códigos promocionais que o passageiro aplica manualmente na corrida para obter desconto — diferente de Cashback, que é automático.',
    exemplo: 'BEMVINDO10 — 10% de desconto na primeira corrida',
    impacto: 'Cupons expirados continuam visíveis no histórico, mas não podem mais ser aplicados — acompanhe Cupons Expirados para limpar campanhas encerradas.',
    boasPraticas: 'Use códigos curtos e memoráveis para cupons de campanhas amplas (redes sociais, rádio); use códigos únicos gerados pelo sistema para indicações/parcerias.',
  },
  {
    codigo: 'marketplace.comissoes',
    modulo: 'marketplace', subpagina: 'comissoes',
    titulo: 'Comissões',
    descricao: 'Percentual retido pela plataforma sobre vendas de produtos/serviços de parceiros do Marketplace — é o mecanismo de monetização do módulo.',
    exemplo: '12% sobre cada venda de produto de parceiro',
    impacto: 'Comissões Pendentes represam receita ainda não reconhecida — acompanhe para não deixar valores parados sem cobrança.',
    boasPraticas: 'Revise o percentual de comissão por categoria de parceiro — nem todo produto/serviço tem a mesma margem para sustentar a mesma taxa.',
  },
  {
    codigo: 'marketplace.parceiros',
    modulo: 'marketplace', subpagina: 'parceiros',
    titulo: 'Parceiros',
    descricao: 'Empresas e prestadores cadastrados no Marketplace para vender produtos, serviços, cursos ou benefícios aos motoristas e passageiros da rede.',
    exemplo: 'Oficina Mecânica Parceira — categoria Manutenção Veicular',
    impacto: 'Parceiros inativos deixam de aparecer no catálogo do app, mas o histórico de comissões e pedidos anteriores é mantido.',
    boasPraticas: 'Valide a documentação do parceiro antes de ativá-lo — ele passa a representar a marca TechDriver para motoristas/passageiros.',
  },

  // ── Centrais + Plataforma & Integrações (6º e último pacote do rollout) ──
  // Central de Atendimento ficou de fora por completo: os 3 campos pedidos
  // (Fila, Prioridade, SLA) não existem em lugar nenhum do módulo — o mais
  // próximo é "Tempo Máximo de Aceitação (min)", conceito diferente de SLA
  // formal. "Canal" (Central de Comunicação) também ficou de fora — só
  // existe dentro de um subtitle, não como campo. "SMS"/"WhatsApp"/"E-mail"
  // (Central de Notificações) não existem — o módulo é 100% Push (FCM/
  // OneSignal), sem outros canais implementados. "SMTP" (Plataforma &
  // Integrações) também não existe em lugar nenhum do frontend.
  {
    codigo: 'central_comunicacao.tipo',
    modulo: 'central-comunicacao', subpagina: 'historico', campo: 'tipo',
    titulo: 'Tipo',
    descricao: 'Classifica cada item do histórico de comunicação: Texto, Imagem, Arquivo ou mensagem de Sistema (gerada automaticamente).',
    exemplo: 'Imagem',
    impacto: 'Usado para filtrar rapidamente o histórico quando se procura, por exemplo, apenas arquivos compartilhados entre franquias.',
    boasPraticas: 'Combine o filtro de Tipo com o de Período para auditorias específicas, em vez de rolar o histórico completo manualmente.',
  },
  {
    codigo: 'central_comunicacao.prioridade',
    modulo: 'central-comunicacao', subpagina: 'configuracoes', campo: 'alertas_prioritarios',
    titulo: 'Alertas Prioritários',
    descricao: 'Quando ativado, mensagens marcadas como prioritárias disparam notificação imediata, ignorando o agrupamento normal de notificações.',
    exemplo: 'Ativado',
    impacto: 'Uso excessivo de prioridade "estoura" a atenção do destinatário — reserve para comunicados realmente urgentes.',
    boasPraticas: 'Desative se a equipe reclamar de excesso de notificações — geralmente indica que o recurso está sendo usado para mensagens não urgentes.',
  },
  {
    codigo: 'central_notificacoes.push',
    modulo: 'central-notificacoes', subpagina: 'configuracoes',
    titulo: 'Push Notifications',
    descricao: 'Canal de notificações do módulo — hoje exclusivamente push (via FCM ou OneSignal), enviado diretamente para o app do motorista/passageiro.',
    exemplo: 'Firebase Cloud Messaging (FCM)',
    impacto: 'Sem o provedor configurado corretamente aqui, nenhuma notificação da Central chega aos dispositivos, mesmo que a campanha seja criada com sucesso.',
    boasPraticas: 'Teste o envio para um dispositivo próprio antes de disparar uma campanha para toda a base — erro de configuração só aparece na prática.',
  },
  {
    codigo: 'plataforma_integracoes.google_maps',
    modulo: 'plataforma-integracoes', subpagina: 'google-maps',
    titulo: 'Google Maps',
    descricao: 'Chave de API global do Google Maps, usada por todos os mapas do Painel Master (rastreamento, cercas geográficas, mapa de calor etc.).',
    exemplo: 'AIzaSy...',
    impacto: 'Sem uma chave válida, nenhum mapa do sistema carrega — telas com mapa aparecem em branco ou com erro.',
    boasPraticas: 'Restrinja a chave por domínio/IP no Console do Google Cloud — uma chave sem restrição pode ser usada por terceiros se vazar.',
  },
  {
    codigo: 'plataforma_integracoes.gateways',
    modulo: 'plataforma-integracoes', subpagina: 'gateways',
    titulo: 'Gateways de Pagamento',
    descricao: 'Provedores de pagamento cadastrados para processar transações da plataforma (ex.: Asaas, Mercado Pago, Stripe) — suporta múltiplos gateways simultaneamente.',
    exemplo: 'Asaas — Public Key + Secret Key configuradas',
    impacto: 'Um gateway mal configurado falha silenciosamente nos pagamentos até alguém testar a conectividade — use o teste real disponível na tela.',
    boasPraticas: 'Nunca compartilhe a Secret Key fora desta tela — ela dá acesso total à conta do gateway, incluindo saques.',
  },
  {
    codigo: 'plataforma_integracoes.webhook',
    modulo: 'plataforma-integracoes', campo: 'webhook',
    titulo: 'Webhook',
    descricao: 'URL que o provedor externo (gateway de pagamento ou WhatsApp) chama automaticamente para notificar eventos em tempo real (ex.: pagamento confirmado, mensagem recebida).',
    exemplo: 'https://api.techdriver.com.br/webhooks/asaas',
    impacto: 'Sem o webhook configurado corretamente, o sistema só saberia do evento na próxima consulta manual — atrasando confirmações de pagamento/mensagens.',
    boasPraticas: 'Use sempre HTTPS — a maioria dos provedores recusa registrar um webhook em URL não segura.',
  },
  {
    codigo: 'plataforma_integracoes.ia',
    modulo: 'plataforma-integracoes', subpagina: 'ia',
    titulo: 'Inteligência Artificial',
    descricao: 'Cadastro dos provedores de IA (OpenAI, Anthropic, Google Gemini, DeepSeek etc.) usados pela plataforma para gerar insights, análise de risco e precificação dinâmica.',
    exemplo: 'OpenAI — modelo gpt-5.5',
    impacto: 'É esta integração que alimenta o módulo IA & Insights e o campo "Modelo" usado por cada franquia — sem provedor configurado, nenhuma análise automática roda.',
    boasPraticas: 'Cadastre mais de um provedor quando possível — permite trocar rapidamente se um deles tiver instabilidade ou mudança de preço.',
  },
  {
    codigo: 'plataforma_integracoes.whatsapp',
    modulo: 'plataforma-integracoes', subpagina: 'whatsapp',
    titulo: 'WhatsApp',
    descricao: 'Canal oficial de comunicação da plataforma com motoristas e passageiros — suporta integração por API Oficial (Evolution API, Z-API, Meta Cloud API) ou pareamento por QR Code.',
    exemplo: 'API Oficial — Evolution API, número +55 11 99999-9999',
    impacto: 'Sem essa integração ativa, mensagens automáticas (confirmação de corrida, cobrança, alertas) não chegam ao WhatsApp do usuário.',
    boasPraticas: 'Prefira API Oficial a QR Code em produção — o pareamento por QR Code é mais sujeito a desconexão e não escala para alto volume de mensagens.',
  },
];
