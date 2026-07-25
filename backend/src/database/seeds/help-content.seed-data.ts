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
];
