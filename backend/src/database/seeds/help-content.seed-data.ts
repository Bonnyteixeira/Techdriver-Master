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
];
