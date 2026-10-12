import { CampoSchema, SecaoSchema } from './site-content.schema';

// ─────────────────────────────────────────────────────────────────────────────
//  Seções editáveis do site institucional (site/) e o conteúdo padrão de cada
//  uma — o texto que o site tinha fixo no código antes do módulo existir.
//
//  Mudou algo aqui? Rode `npm run site:padrao` (regera site/content/padrao.json,
//  o fallback do site) — o teste site-content.secoes.spec.ts falha se esquecer.
//
//  Fica FORA daqui, de propósito: cores/gradientes/animações (design, não
//  conteúdo), rótulos dos campos dos formulários e as telas ilustrativas
//  (mockups com valores de exemplo do painel e da carteira do motorista).
// ─────────────────────────────────────────────────────────────────────────────

/* ─── Atalhos de declaração ─────────────────────────────────────────────── */

const texto = (chave: string, rotulo: string, extra: Partial<CampoSchema> = {}): CampoSchema => ({ chave, rotulo, tipo: 'texto', ...extra });
const paragrafo = (chave: string, rotulo: string, extra: Partial<CampoSchema> = {}): CampoSchema => ({ chave, rotulo, tipo: 'textoLongo', ...extra });
const imagem = (chave = 'imagem', rotulo = 'Imagem'): CampoSchema => ({ chave, rotulo, tipo: 'imagem', opcional: false });
const link = (chave: string, rotulo: string, extra: Partial<CampoSchema> = {}): CampoSchema => ({ chave, rotulo, tipo: 'link', ...extra });
const icone = (): CampoSchema => ({ chave: 'icone', rotulo: 'Ícone', tipo: 'icone' });
const lista = (chave: string, rotulo: string, itemRotulo: string, campos: CampoSchema[], extra: Partial<CampoSchema> = {}): CampoSchema =>
  ({ chave, rotulo, tipo: 'lista', itemRotulo, campos, minItens: 1, ...extra });

/** Título em duas partes: a segunda aparece em destaque (gradiente). */
const cabecalho = (comSubtitulo = true): CampoSchema[] => [
  texto('titulo', 'Título'),
  texto('destaque', 'Título — parte em destaque', { ajuda: 'Aparece logo depois do título, com o efeito de cor.' }),
  ...(comSubtitulo ? [paragrafo('subtitulo', 'Subtítulo', { max: 600 })] : []),
];

const cardsIconeTituloDescricao = (chave: string, rotulo: string, itemRotulo: string, extra: Partial<CampoSchema> = {}) =>
  lista(chave, rotulo, itemRotulo, [icone(), texto('titulo', 'Título', { max: 80 }), paragrafo('descricao', 'Descrição', { max: 300 })], extra);

const destaquesHero = (maxItens = 3) =>
  lista('destaques', 'Destaques', 'Destaque', [icone(), texto('valor', 'Valor', { max: 40 }), texto('rotulo', 'Legenda', { max: 80 })], { maxItens });

const itensTexto = (chave: string, rotulo: string, maxItens = 8) =>
  lista(chave, rotulo, 'Item', [texto('texto', 'Texto', { max: 120 })], { maxItens });

const SEO = (pagina: SecaoSchema['pagina'], nomePagina: string, titulo: string, descricao: string): SecaoSchema => ({
  chave: `seo.${pagina}`,
  pagina,
  nome: 'SEO — Google e redes sociais',
  descricao: `Título da aba do navegador e texto que aparece no Google ao buscar a página ${nomePagina}.`,
  campos: [texto('titulo', 'Título da página', { max: 70 }), paragrafo('descricao', 'Descrição para o Google', { max: 160 })],
  padrao: { titulo, descricao },
});

const BENEFICIOS_CONTATO = [
  { icone: 'Sparkles', texto: 'Consultoria gratuita e personalizada' },
  { icone: 'LayoutDashboard', texto: 'Demonstração do painel administrativo' },
  { icone: 'FileSpreadsheet', texto: 'Planilha de viabilidade econômica' },
];

const camposFormularioContato: CampoSchema[] = [
  ...cabecalho(false),
  paragrafo('introducao', 'Texto ao lado do formulário', { max: 500 }),
  lista('beneficios', 'Benefícios', 'Benefício', [icone(), texto('texto', 'Texto', { max: 80 })], { maxItens: 4 }),
  texto('botao', 'Texto do botão de envio', { max: 60 }),
  texto('aviso', 'Aviso de privacidade', { max: 120 }),
  texto('sucessoTitulo', 'Título após o envio', { max: 60 }),
];

/* ─── Seções ────────────────────────────────────────────────────────────── */

export const SECOES: SecaoSchema[] = [
  /* ═══ Global ═══ */
  {
    chave: 'global.menu',
    pagina: 'global',
    nome: 'Menu do topo',
    descricao: 'Itens do menu e o botão de acesso ao painel. Item sem link não aparece.',
    campos: [
      lista('itens', 'Itens do menu', 'Item', [texto('rotulo', 'Texto', { max: 30 }), link('link', 'Leva para', { opcional: false })], { maxItens: 8 }),
      texto('botaoCliente', 'Texto do botão de acesso ao painel', { max: 30 }),
    ],
    padrao: {
      itens: [
        { rotulo: 'Início', link: '/' },
        { rotulo: 'Franquias', link: '/franquias' },
        { rotulo: 'White-Label', link: '/white-label' },
        { rotulo: 'Soluções', link: '/solucoes' },
        { rotulo: 'Motorista', link: '/motorista' },
        { rotulo: 'Contato', link: '/contato' },
      ],
      botaoCliente: 'Área do Cliente',
    },
  },
  {
    chave: 'global.contato',
    pagina: 'global',
    nome: 'Contatos da empresa',
    descricao: 'Usados no rodapé, na página Contato e no FAQ do motorista.',
    campos: [
      texto('telefone', 'Telefone', { max: 30, ajuda: 'Como deve aparecer, ex.: (17) 98806-3384.' }),
      texto('whatsapp', 'WhatsApp de atendimento', { max: 30, opcional: true, ajuda: 'Com DDD. Vazio = não mostra.' }),
      texto('email', 'E-mail', { max: 120 }),
      texto('endereco', 'Cidade / endereço exibido', { max: 120 }),
    ],
    padrao: { telefone: '(17) 98806-3384', whatsapp: '', email: 'diretoria@techdriver.com.br', endereco: 'Catanduva - SP' },
  },
  {
    chave: 'global.lojas',
    pagina: 'global',
    nome: 'Links dos aplicativos',
    descricao: 'Botões de download da página Motorista. Link vazio = o botão não aparece.',
    campos: [link('googlePlay', 'Google Play'), link('appStore', 'App Store')],
    padrao: { googlePlay: '', appStore: '' },
  },
  {
    chave: 'global.rodape',
    pagina: 'global',
    nome: 'Rodapé',
    descricao: 'As redes sociais do rodapé vêm da aba Redes Sociais. Link vazio = o item não aparece.',
    campos: [
      paragrafo('textoMarca', 'Texto da marca', { max: 300 }),
      lista('colunas', 'Colunas de links', 'Coluna', [
        texto('titulo', 'Título da coluna', { max: 30 }),
        lista('links', 'Links', 'Link', [texto('rotulo', 'Texto', { max: 40 }), link('link', 'Leva para')], { maxItens: 8, minItens: 0 }),
      ], { maxItens: 3, minItens: 0 }),
      texto('direitos', 'Texto de direitos', { max: 120, ajuda: 'O ano atual é colocado antes automaticamente.' }),
      texto('assinatura', 'Assinatura do desenvolvedor', { max: 60, opcional: true, ajuda: 'Vazio = não mostra.' }),
    ],
    padrao: {
      textoMarca: 'Transformando a mobilidade urbana através de tecnologia de ponta. Unidades próprias, franquias e sistemas White-Label.',
      colunas: [
        {
          titulo: 'Soluções',
          links: [
            { rotulo: 'Franquias', link: '/franquias' },
            { rotulo: 'White-Label', link: '/white-label' },
            { rotulo: 'Para Empresas', link: '' },
            { rotulo: 'Gestão de Frotas', link: '' },
          ],
        },
        {
          titulo: 'Suporte',
          links: [
            { rotulo: 'Central de Ajuda', link: '' },
            { rotulo: 'Portal do Motorista', link: '/motorista' },
            { rotulo: 'Política de Privacidade', link: '' },
            { rotulo: 'Termos de Uso', link: '' },
          ],
        },
      ],
      direitos: 'TechDriver — Todos os direitos reservados.',
      assinatura: 'Bonny Teixeira',
    },
  },
  {
    chave: 'contato.investidor',
    pagina: 'global',
    nome: 'Formulário de contato (comercial)',
    descricao: 'O mesmo bloco aparece no fim das páginas Início, White-Label, Soluções, Sistema e Funcionalidades. Os envios chegam na aba Leads.',
    campos: camposFormularioContato,
    padrao: {
      titulo: 'Pronto para transformar a mobilidade na',
      destaque: 'sua cidade?',
      introducao: 'Preencha o formulário e um de nossos consultores especializados entrará em contato para apresentar a solução ideal para o seu perfil de investimento.',
      beneficios: BENEFICIOS_CONTATO,
      botao: 'Solicitar Consultoria Personalizada',
      aviso: 'Seus dados estão seguros. Respeitamos a LGPD.',
      sucessoTitulo: 'Solicitação Recebida!',
    },
  },
  {
    chave: 'compartilhado.recursos',
    pagina: 'global',
    nome: 'Recursos da plataforma',
    descricao: 'O mesmo bloco de cards aparece nas páginas Início, White-Label e Soluções.',
    campos: [
      ...cabecalho(false),
      cardsIconeTituloDescricao('recursos', 'Recursos', 'Recurso', { maxItens: 12 }),
      texto('botao', 'Texto do botão', { max: 60 }),
      link('botaoLink', 'Botão leva para', { opcional: false }),
    ],
    padrao: {
      titulo: 'Tecnologia construída para',
      destaque: 'performance e escala.',
      recursos: [
        { icone: 'Server', titulo: 'Infraestrutura Escalável', descricao: 'Servidores em nuvem de alta performance preparados para suportar milhões de requisições simultâneas.' },
        { icone: 'Lock', titulo: 'Segurança & LGPD', descricao: 'Criptografia de ponta a ponta e total conformidade com as leis de proteção de dados vigentes.' },
        { icone: 'PhoneCall', titulo: 'Suporte Especializado', descricao: 'Time de especialistas disponível 24 horas por dia para resolver qualquer incidente crítico.' },
        { icone: 'BarChart3', titulo: 'Business Intelligence', descricao: 'Dashboards analíticos completos para você acompanhar cada centavo da sua operação em tempo real.' },
        { icone: 'Globe2', titulo: 'Geolocalização Precisa', descricao: 'Integração premium com Google Maps Platform garantindo rotas otimizadas e precificação exata.' },
        { icone: 'Rocket', titulo: 'Lançamento Rápido', descricao: 'Coloque sua operação na rua em tempo recorde com nosso processo de setup otimizado.' },
      ],
      botao: 'Ver todas as funcionalidades',
      botaoLink: '/funcionalidades',
    },
  },

  /* ═══ Início ═══ */
  {
    chave: 'inicio.carrossel',
    pagina: 'inicio',
    nome: 'Carrossel (abertura)',
    campos: [
      lista('slides', 'Slides', 'Slide', [imagem(), texto('titulo', 'Título', { max: 90 }), paragrafo('subtitulo', 'Subtítulo', { max: 220 })], { maxItens: 8 }),
      texto('botao', 'Texto do botão', { max: 40 }),
      link('botaoLink', 'Botão leva para', { opcional: false }),
    ],
    padrao: {
      slides: [
        { imagem: '/assets/carrossel/slide-1.jpg', titulo: 'A Nova Era da Mobilidade Urbana', subtitulo: 'Tecnologia de ponta e gestão inteligente para transformar o transporte na sua cidade.' },
        { imagem: '/assets/carrossel/slide-2.jpg', titulo: 'Sistema White-Label Completo', subtitulo: 'Sua marca, nossa tecnologia. Apps Android, iOS e Painel Administrativo prontos para operar.' },
        { imagem: '/assets/carrossel/slide-3.jpg', titulo: 'Seja Dono de uma Franquia', subtitulo: 'Baixo investimento inicial e alta rentabilidade com suporte total da matriz TechDriver.' },
        { imagem: '/assets/carrossel/slide-4.jpg', titulo: 'Mobilidade para Toda a Família', subtitulo: 'Viagens seguras e confortáveis para quem você ama, a poucos toques de distância.' },
      ],
      botao: 'Quero ser Franqueado',
      botaoLink: '/franquias',
    },
  },
  {
    chave: 'inicio.sobre',
    pagina: 'inicio',
    nome: 'Sobre a TechDriver',
    ocultavel: true,
    campos: [
      ...cabecalho(false),
      paragrafo('texto', 'Texto', { max: 800 }),
      lista('destaques', 'Destaques', 'Destaque', [icone(), texto('titulo', 'Título', { max: 40 }), texto('texto', 'Texto', { max: 60 })], { maxItens: 3 }),
      texto('botao', 'Texto do botão', { max: 40 }),
      link('botaoLink', 'Botão leva para', { opcional: false }),
      imagem(),
    ],
    padrao: {
      titulo: 'Liderando a revolução da',
      destaque: 'mobilidade inteligente.',
      texto: 'Somos uma empresa de tecnologia especializada em mobilidade urbana por aplicativo. Conduzimos uma rede de franqueados em expansão e desenvolvemos a tecnologia que move dezenas de aplicativos de transporte em todo o Brasil, com o nosso sistema White-Label.',
      destaques: [
        { icone: 'ShieldCheck', titulo: 'Suporte 24/7', texto: 'Atendimento humanizado' },
        { icone: 'Cpu', titulo: 'Tecnologia Multi-tenant', texto: 'Escalabilidade garantida' },
        { icone: 'Globe', titulo: 'Expansão Nacional', texto: 'Presente em 12 estados' },
      ],
      botao: 'Conheça Nosso Sistema',
      botaoLink: '/sistema',
      imagem: '/assets/sobre/motorista-app.jpg',
    },
  },
  {
    chave: 'inicio.modelos',
    pagina: 'inicio',
    nome: 'Modelos de negócio',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('modelos', 'Modelos', 'Modelo', [
        icone(),
        texto('etiqueta', 'Etiqueta', { max: 30 }),
        texto('titulo', 'Título', { max: 60 }),
        paragrafo('descricao', 'Descrição', { max: 300 }),
        lista('itens', 'Itens', 'Item', [icone(), texto('texto', 'Texto', { max: 80 })], { maxItens: 5 }),
        texto('botao', 'Texto do botão', { max: 40 }),
        link('link', 'Botão leva para', { opcional: false }),
      ], { maxItens: 3 }),
    ],
    padrao: {
      titulo: 'Nossos',
      destaque: 'Modelos de Negócio',
      subtitulo: 'Escolha como você quer entrar no mercado de mobilidade. Seja um parceiro franqueado ou crie sua própria marca com nossa tecnologia.',
      modelos: [
        {
          icone: 'Store', etiqueta: 'Empreenda', titulo: 'Franquias TechDriver',
          descricao: 'O modelo ideal para quem quer empreender com uma marca já consolidada e suporte total.',
          itens: [
            { icone: 'TrendingUp', texto: 'Alta rentabilidade comprovada' },
            { icone: 'Map', texto: 'Exclusividade de território' },
            { icone: 'Layers', texto: 'Marketing nacional incluso' },
          ],
          botao: 'Quero Minha Franquia', link: '/franquias',
        },
        {
          icone: 'Smartphone', etiqueta: 'Sua marca', titulo: 'Plataforma White-Label',
          descricao: 'Tecnologia completa para você lançar o SEU aplicativo de transporte com a SUA marca.',
          itens: [
            { icone: 'Zap', texto: 'Apps Motorista e Passageiro (Android/iOS)' },
            { icone: 'Layers', texto: 'Painel Administrativo Completo' },
            { icone: 'TrendingUp', texto: 'Faturamento 100% seu' },
          ],
          botao: 'Contratar White-Label', link: '/white-label',
        },
        {
          icone: 'Building2', etiqueta: 'Operação direta', titulo: 'Unidades Próprias',
          descricao: 'Cidades operadas diretamente pela TechDriver, com gestão da matriz e padrão de qualidade garantido.',
          itens: [
            { icone: 'MapPin', texto: 'Presença local nas principais cidades' },
            { icone: 'ShieldCheck', texto: 'Gestão e qualidade da matriz' },
            { icone: 'Headphones', texto: 'Atendimento próximo a motoristas e passageiros' },
          ],
          botao: 'Seja Motorista Parceiro', link: '/motorista',
        },
      ],
    },
  },
  {
    chave: 'inicio.presenca',
    pagina: 'inicio',
    nome: 'Presença (cidades)',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('colunas', 'Colunas', 'Coluna', [
        texto('titulo', 'Título', { max: 40 }),
        texto('status', 'Situação', { max: 40 }),
        paragrafo('descricao', 'Texto (opcional)', { max: 300, opcional: true }),
        lista('cidades', 'Cidades', 'Cidade', [
          texto('nome', 'Cidade', { max: 60 }),
          texto('uf', 'UF', { max: 2 }),
          texto('etiqueta', 'Etiqueta (opcional)', { max: 20, opcional: true }),
        ], { maxItens: 20, minItens: 0 }),
        texto('rodape', 'Rodapé (opcional)', { max: 60, opcional: true }),
      ], { minItens: 3, maxItens: 3, ajuda: 'As três colunas têm cores fixas: verde, âmbar e azul.' }),
    ],
    padrao: {
      titulo: 'Expansão',
      destaque: 'Acelerada',
      subtitulo: 'Estamos pintando o mapa do Brasil de azul. Veja onde a TechDriver já é realidade e onde estaremos em breve.',
      colunas: [
        {
          titulo: 'Em Operação', status: 'Funcionamento Pleno', descricao: '', rodape: '',
          cidades: [
            { nome: 'Catanduva', uf: 'SP', etiqueta: 'Matriz' },
            { nome: 'São José do Rio Preto', uf: 'SP', etiqueta: '' },
            { nome: 'Ribeirão Preto', uf: 'SP', etiqueta: '' },
            { nome: 'Uberlândia', uf: 'MG', etiqueta: '' },
            { nome: 'Londrina', uf: 'PR', etiqueta: '' },
            { nome: 'Maringá', uf: 'PR', etiqueta: '' },
          ],
        },
        {
          titulo: 'Próximas Inaugurações', status: 'Fase de Setup', descricao: '', rodape: 'Previsão: Próximos 60 dias',
          cidades: [
            { nome: 'Campinas', uf: 'SP', etiqueta: '' },
            { nome: 'Sorocaba', uf: 'SP', etiqueta: '' },
            { nome: 'Goiânia', uf: 'GO', etiqueta: '' },
            { nome: 'Florianópolis', uf: 'SC', etiqueta: '' },
            { nome: 'Balneário Camboriú', uf: 'SC', etiqueta: '' },
          ],
        },
        {
          titulo: 'Alta Demanda', status: 'Negociações em Curso',
          descricao: 'Territórios com alto volume de interessados. Se você é de uma dessas regiões, corra para garantir a exclusividade.',
          rodape: '',
          cidades: [
            { nome: 'Belo Horizonte', uf: 'MG', etiqueta: '' },
            { nome: 'Curitiba', uf: 'PR', etiqueta: '' },
            { nome: 'Salvador', uf: 'BA', etiqueta: '' },
            { nome: 'Recife', uf: 'PE', etiqueta: '' },
            { nome: 'Vitória', uf: 'ES', etiqueta: '' },
            { nome: 'Porto Alegre', uf: 'RS', etiqueta: '' },
          ],
        },
      ],
    },
  },
  {
    chave: 'inicio.depoimentos',
    pagina: 'inicio',
    nome: 'Números e depoimentos',
    ocultavel: true,
    campos: [
      lista('numeros', 'Números', 'Número', [
        icone(),
        { chave: 'valor', rotulo: 'Valor', tipo: 'numero' },
        { chave: 'casasDecimais', rotulo: 'Casas decimais', tipo: 'numero', ajuda: '0 para inteiro, 1 para 1,5 etc.' },
        texto('prefixo', 'Antes do número', { max: 4, opcional: true, ajuda: 'Ex.: +' }),
        texto('sufixo', 'Depois do número', { max: 4, opcional: true, ajuda: 'Ex.: k, M, %' }),
        texto('rotulo', 'Legenda', { max: 30 }),
      ], { maxItens: 4 }),
      ...cabecalho(),
      lista('depoimentos', 'Depoimentos', 'Depoimento', [
        texto('nome', 'Nome', { max: 60 }),
        texto('cargo', 'Cargo / cidade', { max: 80 }),
        paragrafo('texto', 'Depoimento', { max: 400 }),
        imagem('foto', 'Foto'),
        texto('etiqueta', 'Etiqueta', { max: 20 }),
      ], { maxItens: 6 }),
    ],
    padrao: {
      numeros: [
        { icone: 'Car', valor: 10, casasDecimais: 0, prefixo: '+', sufixo: 'k', rotulo: 'Motoristas' },
        { icone: 'Route', valor: 1.5, casasDecimais: 1, prefixo: '+', sufixo: 'M', rotulo: 'Corridas Realizadas' },
        { icone: 'MapPinned', valor: 12, casasDecimais: 0, prefixo: '', sufixo: '', rotulo: 'Estados' },
        { icone: 'HeartHandshake', valor: 98, casasDecimais: 0, prefixo: '', sufixo: '%', rotulo: 'Satisfação' },
      ],
      titulo: 'Quem usa,',
      destaque: 'recomenda.',
      subtitulo: 'Franqueados e empresas que já transformaram a mobilidade nas suas cidades com a TechDriver.',
      depoimentos: [
        {
          nome: 'Ricardo Mendes', cargo: 'Franqueado - São Paulo/SP', etiqueta: 'Franquia',
          texto: 'A migração para a TechDriver foi o ponto de virada do meu negócio. O suporte é incrível e a tecnologia não trava, mesmo nos horários de pico.',
          foto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=1974&auto=format&fit=crop',
        },
        {
          nome: 'Amanda Souza', cargo: 'CEO da UrbanMove (White-Label)', etiqueta: 'White-Label',
          texto: 'Contratei o White-Label e em 20 dias meu app estava nas lojas. Hoje tenho 500 motoristas rodando com minha marca própria.',
          foto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=1974&auto=format&fit=crop',
        },
      ],
    },
  },

  /* ═══ Franquias ═══ */
  {
    chave: 'franquias.hero',
    pagina: 'franquias',
    nome: 'Abertura',
    campos: [imagem(), ...cabecalho(false), paragrafo('texto', 'Texto', { max: 400 }), texto('botao', 'Texto do botão', { max: 40 }), destaquesHero()],
    padrao: {
      imagem: '/assets/franquias/hero.jpg',
      titulo: 'Seja dono da sua própria operação de',
      destaque: 'mobilidade urbana',
      texto: 'Entre para o mercado que movimenta bilhões. Tenha sua franquia TechDriver com tecnologia de ponta, suporte total e alta lucratividade.',
      botao: 'Quero Abrir Minha Franquia',
      destaques: [
        { icone: 'TrendingUp', valor: '25% a 35%', rotulo: 'Margem líquida' },
        { icone: 'Zap', valor: '6 a 12 meses', rotulo: 'Payback estimado' },
        { icone: 'Map', valor: 'Exclusivo', rotulo: 'Território em contrato' },
      ],
    },
  },
  {
    chave: 'franquias.vantagens',
    pagina: 'franquias',
    nome: 'Vantagens',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('itens', 'Vantagens', 'Vantagem', { maxItens: 9 })],
    padrao: {
      titulo: 'Vantagens',
      destaque: 'Exclusivas',
      subtitulo: 'Por que a TechDriver é a melhor escolha de investimento.',
      itens: [
        { icone: 'DollarSign', titulo: 'Baixo Investimento', descricao: 'Modelo asset-light sem necessidade de ponto comercial físico.' },
        { icone: 'TrendingUp', titulo: 'Alta Lucratividade', descricao: 'Margens de lucro líquida entre 25% e 35% sobre o faturamento.' },
        { icone: 'Zap', titulo: 'Retorno Rápido', descricao: 'Payback estimado entre 6 a 12 meses de operação.' },
        { icone: 'Smartphone', titulo: '100% Digital', descricao: 'Gestão completa pelo computador ou celular, de onde estiver.' },
        { icone: 'Map', titulo: 'Exclusividade', descricao: 'Território exclusivo garantido em contrato para sua proteção.' },
        { icone: 'ShieldCheck', titulo: 'Modelo Escalável', descricao: 'Cresça sua frota sem aumentar seus custos fixos proporcionalmente.' },
      ],
    },
  },
  {
    chave: 'franquias.incluso',
    pagina: 'franquias',
    nome: 'O que está incluso',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('itens', 'Itens', 'Item', { maxItens: 12 })],
    padrao: {
      titulo: 'O Que Está',
      destaque: 'Incluso',
      subtitulo: 'Entregamos a estrutura completa para o seu sucesso.',
      itens: [
        { icone: 'Smartphone', titulo: 'Apps Android & iOS', descricao: 'Aplicativos nativos para motoristas e passageiros.' },
        { icone: 'LayoutDashboard', titulo: 'Painel Administrativo', descricao: 'Controle total da operação em tempo real.' },
        { icone: 'PieChart', titulo: 'Gestão Financeira', descricao: 'Split de pagamentos e relatórios automáticos.' },
        { icone: 'Megaphone', titulo: 'Marketing Nacional', descricao: 'Artes, campanhas e estratégias de tráfego.' },
        { icone: 'Scale', titulo: 'Suporte Jurídico', descricao: 'Modelos de contratos e adequação à LGPD.' },
        { icone: 'GraduationCap', titulo: 'Universidade TechDriver', descricao: 'Treinamento completo para você e sua equipe.' },
      ],
    },
  },
  {
    chave: 'franquias.jornada',
    pagina: 'franquias',
    nome: 'Jornada do franqueado',
    ocultavel: true,
    campos: [...cabecalho(false), cardsIconeTituloDescricao('etapas', 'Etapas', 'Etapa', { maxItens: 6 })],
    padrao: {
      titulo: 'Jornada do',
      destaque: 'Franqueado',
      etapas: [
        { icone: 'MapPinned', titulo: 'Análise de Território', descricao: 'Estudo de viabilidade e potencial da região.' },
        { icone: 'FileSignature', titulo: 'Assinatura do Contrato', descricao: 'Formalização e pagamento da taxa de franquia.' },
        { icone: 'GraduationCap', titulo: 'Treinamento & Setup', descricao: 'Imersão na Universidade TechDriver e configuração dos apps.' },
        { icone: 'Rocket', titulo: 'Lançamento Oficial', descricao: 'Início das operações e campanhas de marketing.' },
      ],
    },
  },
  {
    chave: 'franquias.formulario',
    pagina: 'franquias',
    nome: 'Formulário de franquia',
    descricao: 'Os envios chegam na aba Leads como "Franquia".',
    campos: [
      ...cabecalho(),
      texto('botao', 'Texto do botão de envio', { max: 60 }),
      texto('aviso', 'Aviso de privacidade', { max: 120 }),
      texto('sucessoTitulo', 'Título após o envio', { max: 60 }),
    ],
    padrao: {
      titulo: 'Candidate-se',
      destaque: 'Agora',
      subtitulo: 'Preencha o formulário para receber a apresentação comercial detalhada.',
      botao: 'Enviar Solicitação de Franquia',
      aviso: 'Seus dados estão seguros. Respeitamos a LGPD.',
      sucessoTitulo: 'Solicitação Recebida!',
    },
  },
  {
    chave: 'franquias.chamada',
    pagina: 'franquias',
    nome: 'Chamada final',
    ocultavel: true,
    campos: [...cabecalho(false), paragrafo('texto', 'Texto', { max: 300 }), texto('botao', 'Texto do botão', { max: 60 })],
    padrao: {
      titulo: 'Sua cidade precisa de uma',
      destaque: 'nova mobilidade.',
      texto: 'Não perca a chance de ser o pioneiro na sua região. Verifique a disponibilidade de território hoje mesmo.',
      botao: 'Verificar Disponibilidade na Minha Cidade',
    },
  },

  /* ═══ White-Label ═══ */
  {
    chave: 'white-label.hero',
    pagina: 'white-label',
    nome: 'Abertura',
    campos: [imagem(), ...cabecalho(false), paragrafo('texto', 'Texto', { max: 400 }), texto('botao', 'Texto do botão', { max: 40 }), destaquesHero()],
    padrao: {
      imagem: '/assets/white-label/hero.jpg',
      titulo: 'Sua marca, nossa',
      destaque: 'tecnologia.',
      texto: 'Lance seu aplicativo de transporte em menos de 30 dias com a plataforma mais robusta do mercado.',
      botao: 'Contratar White-Label',
      destaques: [
        { icone: 'Smartphone', valor: 'Android & iOS', rotulo: 'Apps Motorista e Passageiro' },
        { icone: 'LayoutDashboard', valor: 'Painel Completo', rotulo: 'Gestão administrativa' },
        { icone: 'TrendingUp', valor: '100% seu', rotulo: 'Faturamento da operação' },
      ],
    },
  },
  {
    chave: 'white-label.como-funciona',
    pagina: 'white-label',
    nome: 'Como funciona',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('passos', 'Passos', 'Passo', { maxItens: 4 })],
    padrao: {
      titulo: 'Como funciona o',
      destaque: 'White-Label?',
      subtitulo: 'Uma operação completa com a sua marca, sustentada pela tecnologia TechDriver.',
      passos: [
        { icone: 'KeyRound', titulo: 'Licenciamento', descricao: 'Nós licenciamos a tecnologia TechDriver para você.' },
        { icone: 'Palette', titulo: 'Sua identidade', descricao: 'Personalizamos os aplicativos (Passageiro e Motorista) com sua logomarca, suas cores e suas regras de negócio.' },
        { icone: 'SlidersHorizontal', titulo: 'Sua gestão', descricao: 'Você define as tarifas e gerencia os motoristas.' },
        { icone: 'Wallet', titulo: 'Seu lucro', descricao: 'Fica com 100% do lucro da operação, pagando apenas uma mensalidade fixa ou variável pelo uso da tecnologia.' },
      ],
    },
  },
  {
    chave: 'white-label.pacote',
    pagina: 'white-label',
    nome: 'Pacote com a sua marca',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('pilares', 'Pilares', 'Pilar', [icone(), texto('titulo', 'Título', { max: 60 }), paragrafo('descricao', 'Descrição', { max: 300 }), itensTexto('itens', 'Itens', 6)], { maxItens: 3 }),
      texto('splitTitulo', 'Título do bloco de pagamentos', { max: 80 }),
      paragrafo('splitTexto', 'Texto do bloco de pagamentos', { max: 500 }),
      itensTexto('pagamentos', 'Formas de pagamento', 8),
    ],
    padrao: {
      titulo: 'Tudo com a',
      destaque: 'sua marca.',
      subtitulo: 'Aplicativos e painel personalizados com a sua identidade, todos sincronizados em tempo real.',
      pilares: [
        {
          icone: 'Smartphone', titulo: 'App Passageiro',
          descricao: 'Interface limpa, chamadas rápidas, múltiplas paradas, carteira digital e segurança com compartilhamento de rota.',
          itens: [{ texto: 'UX/UI Premium' }, { texto: 'Cupons & Cashback' }, { texto: 'Pagamento In-App' }],
        },
        {
          icone: 'Car', titulo: 'App Motorista',
          descricao: 'Ferramenta de trabalho robusta. Mapa de calor, gestão de ganhos, botão de pânico e chat integrado.',
          itens: [{ texto: 'Tarifa Dinâmica' }, { texto: 'Destino Definido' }, { texto: 'Taxa Zero (Configurável)' }],
        },
        {
          icone: 'LayoutDashboard', titulo: 'Painel Master',
          descricao: 'O cérebro da operação. Controle financeiro, gestão de frota, configuração de tarifas e suporte em tempo real.',
          itens: [{ texto: 'Business Intelligence' }, { texto: 'Controle de Acessos' }, { texto: 'Auditoria Completa' }],
        },
      ],
      splitTitulo: 'Split de Pagamento Automático',
      splitTexto: 'Nossa tecnologia financeira separa automaticamente o valor da corrida. A taxa da plataforma vai para sua conta e o valor do motorista vai direto para a conta dele, sem intermediários e sem bitributação.',
      pagamentos: [{ texto: 'PIX Automático' }, { texto: 'Gateway Integrado' }, { texto: 'Cartão de Crédito' }, { texto: 'Pré-pago (Wallet)' }],
    },
  },

  /* ═══ Soluções ═══ */
  {
    chave: 'solucoes.hero',
    pagina: 'solucoes',
    nome: 'Abertura',
    campos: [imagem(), ...cabecalho(false), paragrafo('texto', 'Texto', { max: 400 }), texto('botao', 'Texto do botão', { max: 40 }), destaquesHero()],
    padrao: {
      imagem: '/assets/solucoes/hero.jpg',
      titulo: 'Nossas',
      destaque: 'Soluções',
      texto: 'Conheça a arquitetura tecnológica que processa milhões de requisições e mantém milhares de motoristas conectados simultaneamente.',
      botao: 'Falar com um Especialista',
      destaques: [
        { icone: 'Server', valor: 'Milhões', rotulo: 'de requisições processadas' },
        { icone: 'Users', valor: 'Milhares', rotulo: 'de motoristas conectados' },
        { icone: 'Activity', valor: 'Tempo real', rotulo: 'em toda a operação' },
      ],
    },
  },
  {
    chave: 'solucoes.dashboards',
    pagina: 'solucoes',
    nome: 'Dashboards inteligentes',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      texto('rotuloPainel', 'Nome na janela do painel ilustrativo', { max: 40 }),
      cardsIconeTituloDescricao('cards', 'Cards', 'Card', { minItens: 3, maxItens: 3, ajuda: 'Cada card tem uma ilustração fixa: mapa de calor, gráfico de barras e cupom.' }),
    ],
    padrao: {
      titulo: 'Dashboards',
      destaque: 'Inteligentes',
      subtitulo: 'Tenha controle total da sua operação. Saiba quais áreas da cidade têm mais demanda, horários de pico, faturamento em tempo real e performance individual de cada motorista.',
      rotuloPainel: 'Painel TechDriver',
      cards: [
        { icone: 'Map', titulo: 'Mapa de calor em tempo real', descricao: 'Veja quais áreas da cidade têm mais demanda e em quais horários de pico.' },
        { icone: 'PieChart', titulo: 'Relatórios financeiros detalhados', descricao: 'Faturamento em tempo real e performance individual de cada motorista.' },
        { icone: 'Ticket', titulo: 'Gestão de cupons e promoções', descricao: 'Crie campanhas para atrair e fidelizar passageiros.' },
      ],
    },
  },

  /* ═══ Sistema ═══ */
  {
    chave: 'sistema.hero',
    pagina: 'sistema',
    nome: 'Abertura',
    campos: [
      ...cabecalho(false),
      paragrafo('texto', 'Texto', { max: 500 }),
      texto('botaoPrincipal', 'Botão principal (rola até o formulário)', { max: 40 }),
      texto('botaoSecundario', 'Botão secundário', { max: 40 }),
      link('botaoSecundarioLink', 'Botão secundário leva para', { opcional: false }),
      imagem(),
      texto('indicadorRotulo', 'Indicador sobre a imagem — nome', { max: 20 }),
      texto('indicadorValor', 'Indicador sobre a imagem — valor', { max: 20 }),
    ],
    padrao: {
      titulo: 'O ecossistema completo para',
      destaque: 'gestão de transporte',
      texto: 'Esqueça sistemas travados. A TechDriver oferece uma suíte tecnológica de alta performance, composta por Apps Nativos, Painel Administrativo em Nuvem e Algoritmos de Dispatch Inteligente.',
      botaoPrincipal: 'Agendar Demonstração',
      botaoSecundario: 'Ver Modelos de Negócio',
      botaoSecundarioLink: '/franquias',
      imagem: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?q=80&w=2070&auto=format&fit=crop',
      indicadorRotulo: 'Uptime',
      indicadorValor: '99.98%',
    },
  },
  {
    chave: 'sistema.pilares',
    pagina: 'sistema',
    nome: 'Três pilares',
    ocultavel: true,
    campos: [
      texto('titulo', 'Título', { max: 80 }),
      paragrafo('subtitulo', 'Subtítulo', { max: 300 }),
      lista('pilares', 'Pilares', 'Pilar', [icone(), texto('titulo', 'Título', { max: 60 }), paragrafo('descricao', 'Descrição', { max: 300 }), itensTexto('itens', 'Itens', 6)], { minItens: 3, maxItens: 3 }),
    ],
    padrao: {
      titulo: 'Poder Total na Palma da Mão',
      subtitulo: 'Nossa solução é dividida em três pilares fundamentais, todos sincronizados em tempo real.',
      pilares: [
        {
          icone: 'Smartphone', titulo: 'Super App Usuário',
          descricao: 'Interface limpa, chamadas rápidas, múltiplas paradas, carteira digital e segurança com compartilhamento de rota.',
          itens: [{ texto: 'UX/UI Premium' }, { texto: 'Cupons & Cashback' }, { texto: 'Pagamento In-App' }],
        },
        {
          icone: 'Map', titulo: 'App Motorista',
          descricao: 'Ferramenta de trabalho robusta. Mapa de calor, gestão de ganhos, botão de pânico e chat integrado.',
          itens: [{ texto: 'Tarifa Dinâmica' }, { texto: 'Destino Definido' }, { texto: 'Taxa Zero (Configurável)' }],
        },
        {
          icone: 'Monitor', titulo: 'Painel Master',
          descricao: 'O cérebro da operação. Controle financeiro, gestão de frota, configuração de tarifas e suporte em tempo real.',
          itens: [{ texto: 'Business Intelligence' }, { texto: 'Controle de Acessos' }, { texto: 'Auditoria Completa' }],
        },
      ],
    },
  },
  {
    chave: 'sistema.detalhes',
    pagina: 'sistema',
    nome: 'Blocos de detalhe',
    descricao: 'Blocos de texto com imagem, alternando o lado da imagem.',
    ocultavel: true,
    campos: [
      lista('blocos', 'Blocos', 'Bloco', [
        icone(),
        texto('titulo', 'Título', { max: 80 }),
        paragrafo('texto', 'Texto', { max: 600 }),
        itensTexto('itens', 'Itens (opcional)', 8),
        texto('botao', 'Botão (opcional — rola até o formulário)', { max: 40, opcional: true }),
        imagem(),
      ].map((c) => (c.chave === 'itens' ? { ...c, minItens: 0 } : c)), { maxItens: 4 }),
    ],
    padrao: {
      blocos: [
        {
          icone: 'CreditCard', titulo: 'Split de Pagamento Automático',
          texto: 'Nossa tecnologia financeira separa automaticamente o valor da corrida. A taxa da plataforma vai para sua conta e o valor do motorista vai direto para a conta dele, sem intermediários e sem bitributação.',
          itens: [{ texto: 'PIX Automático' }, { texto: 'Gateway Integrado' }, { texto: 'Cartão de Crédito' }, { texto: 'Pré-pago (Wallet)' }],
          botao: '',
          imagem: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?q=80&w=1470&auto=format&fit=crop',
        },
        {
          icone: 'Globe', titulo: 'Google Maps Platform Enterprise',
          texto: 'Não arrisque com mapas gratuitos. Utilizamos a API Enterprise do Google Maps para garantir precisão milimétrica no cálculo de rotas, tempo de chegada e precificação da corrida.',
          itens: [],
          botao: 'Ver Especificações Técnicas',
          imagem: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?q=80&w=1474&auto=format&fit=crop',
        },
      ],
    },
  },
  {
    chave: 'sistema.infraestrutura',
    pagina: 'sistema',
    nome: 'Especificações de infraestrutura',
    ocultavel: true,
    campos: [
      texto('titulo', 'Título', { max: 80 }),
      lista('itens', 'Itens', 'Item', [texto('valor', 'Destaque', { max: 20 }), texto('rotulo', 'Legenda', { max: 40 })], { maxItens: 8 }),
    ],
    padrao: {
      titulo: 'Especificações de Infraestrutura',
      itens: [
        { valor: 'AWS', rotulo: 'Cloud Computing' },
        { valor: 'Node.js', rotulo: 'Backend Scalable' },
        { valor: 'React', rotulo: 'Frontend Web' },
        { valor: 'Flutter', rotulo: 'Apps Híbridos' },
      ],
    },
  },

  /* ═══ Funcionalidades ═══ */
  {
    chave: 'funcionalidades.hero',
    pagina: 'funcionalidades',
    nome: 'Abertura',
    campos: [...cabecalho(false), paragrafo('texto', 'Texto', { max: 400 })],
    padrao: {
      titulo: 'Tudo o que você precisa para',
      destaque: 'dominar o mercado',
      texto: 'Uma lista exaustiva das ferramentas que colocam a TechDriver anos-luz à frente dos sistemas tradicionais de transporte.',
    },
  },
  {
    chave: 'funcionalidades.abas',
    pagina: 'funcionalidades',
    nome: 'Funcionalidades por aplicativo',
    campos: [
      texto('abaPassageiro', 'Nome da aba 1', { max: 30 }),
      cardsIconeTituloDescricao('passageiro', 'Funcionalidades da aba 1', 'Funcionalidade', { maxItens: 16 }),
      texto('abaMotorista', 'Nome da aba 2', { max: 30 }),
      cardsIconeTituloDescricao('motorista', 'Funcionalidades da aba 2', 'Funcionalidade', { maxItens: 16 }),
      texto('abaGestor', 'Nome da aba 3', { max: 30 }),
      cardsIconeTituloDescricao('gestor', 'Funcionalidades da aba 3', 'Funcionalidade', { maxItens: 16 }),
    ],
    padrao: {
      abaPassageiro: 'App Passageiro',
      passageiro: [
        { icone: 'Map', titulo: 'Rastreamento em Tempo Real', descricao: 'Acompanhe o deslocamento do motorista no mapa desde o aceite até o destino final.' },
        { icone: 'CreditCard', titulo: 'Múltiplos Pagamentos', descricao: 'Suporte a Cartão de Crédito (In-App), Dinheiro, PIX, Voucher Corporativo e Saldo na Carteira.' },
        { icone: 'Shield', titulo: 'Compartilhar Viagem', descricao: 'Botão de segurança para enviar o link da rota em tempo real para contatos de confiança.' },
        { icone: 'MessageSquare', titulo: 'Chat Integrado', descricao: 'Comunicação segura com o motorista sem expor o número de telefone real (máscara de chamada opcional).' },
        { icone: 'Navigation', titulo: 'Múltiplas Paradas', descricao: 'Adicione pontos de parada intermediários antes de chegar ao destino final.' },
        { icone: 'Star', titulo: 'Sistema de Avaliação', descricao: 'Classifique a experiência e o motorista para manter a qualidade da plataforma.' },
        { icone: 'Zap', titulo: 'Favoritos', descricao: 'Salve endereços frequentes (Casa, Trabalho) para solicitar corridas com um toque.' },
        { icone: 'History', titulo: 'Histórico Detalhado', descricao: 'Acesso a todas as viagens realizadas, recibos e itens esquecidos.' },
      ],
      abaMotorista: 'App Motorista',
      motorista: [
        { icone: 'Zap', titulo: 'Tarifa Dinâmica', descricao: 'Multiplicador de ganhos automático em áreas de alta demanda (configurável).' },
        { icone: 'Map', titulo: 'Mapa de Calor', descricao: 'Visualização em tempo real das zonas com maior solicitação de corridas.' },
        { icone: 'AlertTriangle', titulo: 'Botão de Pânico', descricao: 'Disparo de alerta silencioso para a central e contatos de emergência com geolocalização.' },
        { icone: 'Navigation', titulo: 'Navegação Integrada', descricao: 'Abertura automática de rotas no Waze ou Google Maps com um clique.' },
        { icone: 'CreditCard', titulo: 'Carteira Virtual', descricao: 'Visualização de ganhos do dia, extrato financeiro e solicitação de saque.' },
        { icone: 'Settings', titulo: 'Preferências de Rota', descricao: 'Defina um destino para o qual deseja ir e receba apenas corridas nesse sentido.' },
        { icone: 'Users', titulo: 'Documentação Digital', descricao: 'Upload e validação de CNH e documentos do veículo direto pelo app.' },
        { icone: 'MessageSquare', titulo: 'Chat com Suporte', descricao: 'Canal direto com a central de operações para reportar incidentes.' },
      ],
      abaGestor: 'Painel Gestor',
      gestor: [
        { icone: 'LayoutDashboard', titulo: 'Dashboard Live', descricao: 'Visão de águia da operação: motoristas online, em corrida, faturamento e alertas.' },
        { icone: 'Globe', titulo: 'Cercas Eletrônicas', descricao: 'Desenhe no mapa áreas de atuação permitidas, proibidas ou com tarifas especiais.' },
        { icone: 'Settings', titulo: 'Gestão de Tarifas', descricao: 'Crie regras complexas de preço: Bandeirada, KM rodado, Minuto parado, Hora de pico, etc.' },
        { icone: 'Users', titulo: 'Controle de Usuários', descricao: 'Aprovação de motoristas, gestão de passageiros, bloqueios e validação de documentos.' },
        { icone: 'PieChart', titulo: 'Relatórios Financeiros', descricao: 'DRE completo da operação, split de pagamentos, comissões e contas a pagar.' },
        { icone: 'Bell', titulo: 'Push Notifications', descricao: 'Envie mensagens em massa para base de usuários (Marketing, Avisos, Promoções).' },
        { icone: 'Zap', titulo: 'Gestão de Cupons', descricao: 'Crie códigos promocionais de desconto fixo ou percentual com regras de uso.' },
        { icone: 'Shield', titulo: 'Permissões de Acesso', descricao: 'Crie perfis para seus funcionários com acesso restrito a áreas sensíveis do sistema.' },
      ],
    },
  },
  {
    chave: 'funcionalidades.comparativo',
    pagina: 'funcionalidades',
    nome: 'Comparativo',
    descricao: 'Nas colunas, escreva "sim" para mostrar ✓ e "não" para mostrar ✗; qualquer outro texto aparece como está.',
    ocultavel: true,
    campos: [
      texto('titulo', 'Título', { max: 80 }),
      texto('subtitulo', 'Subtítulo', { max: 120 }),
      texto('colunaRecurso', 'Cabeçalho — recurso', { max: 30 }),
      texto('colunaNos', 'Cabeçalho — coluna TechDriver', { max: 30 }),
      texto('colunaOutros', 'Cabeçalho — 2ª coluna', { max: 30 }),
      texto('colunaProprio', 'Cabeçalho — 3ª coluna', { max: 30 }),
      lista('linhas', 'Linhas', 'Linha', [
        texto('recurso', 'Recurso', { max: 60 }),
        texto('nos', 'TechDriver', { max: 20 }),
        texto('outros', '2ª coluna', { max: 20 }),
        texto('proprio', '3ª coluna', { max: 20 }),
      ], { maxItens: 12 }),
    ],
    padrao: {
      titulo: 'Por que somos superiores?',
      subtitulo: 'Comparativo técnico de mercado',
      colunaRecurso: 'Recurso',
      colunaNos: 'TechDriver',
      colunaOutros: 'Apps de Prateleira',
      colunaProprio: 'Dev. Próprio',
      linhas: [
        { recurso: 'Código Nativo (Alta Performance)', nos: 'sim', outros: 'não', proprio: 'sim' },
        { recurso: 'Suporte 24/7 Humanizado', nos: 'sim', outros: 'não', proprio: 'Custo Alto' },
        { recurso: 'Atualizações Semanais', nos: 'sim', outros: 'não', proprio: 'Custo Alto' },
        { recurso: 'Gateway de Pagamento Integrado', nos: 'sim', outros: 'Taxas Altas', proprio: 'Complexo' },
        { recurso: 'Google Maps Enterprise', nos: 'sim', outros: 'não', proprio: 'Custo Alto' },
        { recurso: 'Tempo de Lançamento', nos: '15 Dias', outros: 'Imediato', proprio: '6-12 Meses' },
      ],
    },
  },
  {
    chave: 'funcionalidades.chamada',
    pagina: 'funcionalidades',
    nome: 'Chamada final',
    ocultavel: true,
    campos: [texto('titulo', 'Título', { max: 80 }), paragrafo('texto', 'Texto', { max: 300 }), texto('botao', 'Texto do botão (rola até o formulário)', { max: 50 })],
    padrao: {
      titulo: 'Não espere a concorrência se atualizar.',
      texto: 'Tenha hoje a tecnologia que vai liderar o mercado de mobilidade amanhã.',
      botao: 'Solicitar Demonstração Completa',
    },
  },

  /* ═══ Motorista ═══ */
  {
    chave: 'motorista.hero',
    pagina: 'motorista',
    nome: 'Abertura',
    campos: [
      imagem(), ...cabecalho(false), paragrafo('texto', 'Texto', { max: 400 }),
      texto('botaoPrincipal', 'Botão principal (rola até o download)', { max: 40 }),
      texto('botaoSecundario', 'Botão secundário (rola até os planos)', { max: 40 }),
      destaquesHero(),
    ],
    padrao: {
      imagem: '/assets/motorista/hero.jpg',
      titulo: 'Dirija com a TechDriver e assuma o',
      destaque: 'controle dos seus ganhos.',
      texto: 'As melhores taxas do mercado, segurança embarcada no aplicativo e suporte humanizado. Aqui você não é apenas um número: é um parceiro de negócio.',
      botaoPrincipal: 'Baixar o App Motorista',
      botaoSecundario: 'Conhecer os planos',
      destaques: [
        { icone: 'Gift', valor: 'Clube de benefícios', rotulo: 'Descontos em postos e oficinas parceiras' },
        { icone: 'ShieldCheck', valor: 'Segurança 24h', rotulo: 'Botão de pânico e monitoramento' },
        { icone: 'Wallet', valor: 'Recebimento rápido', rotulo: 'Transparente e sem surpresas' },
      ],
    },
  },
  {
    chave: 'motorista.ganhos',
    pagina: 'motorista',
    nome: 'Ganhos',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('pontos', 'Pontos', 'Ponto', { maxItens: 5 }), texto('legenda', 'Legenda da ilustração', { max: 60 })],
    padrao: {
      titulo: 'Você escolhe como paga.',
      destaque: 'O valor da corrida fica com você.',
      subtitulo: 'Em vez de uma comissão alta em cada viagem, a TechDriver trabalha com modelos de cobrança pensados para o seu ritmo. Quem roda todo dia paga um valor fixo e fica com 100% do valor de cada corrida.',
      pontos: [
        { icone: 'Percent', titulo: '0% de taxa por corrida', descricao: 'Nos planos Assinatura Mensal e Diária Avulsa, cada corrida é integralmente sua.' },
        { icone: 'CreditCard', titulo: 'Carteira virtual no app', descricao: 'Acompanhe os ganhos do dia, consulte o extrato e solicite o saque quando quiser.' },
        { icone: 'Zap', titulo: 'Tarifa dinâmica e mapa de calor', descricao: 'Saiba onde está a demanda e ganhe mais nos horários de pico.' },
      ],
      legenda: 'Tela ilustrativa do App Motorista',
    },
  },
  {
    chave: 'motorista.passos',
    pagina: 'motorista',
    nome: 'Passo a passo',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('passos', 'Passos', 'Passo', { maxItens: 4 })],
    padrao: {
      titulo: 'Do cadastro à primeira corrida em',
      destaque: 'quatro passos.',
      subtitulo: 'Todo o processo acontece pelo aplicativo, sem filas e sem papelada.',
      passos: [
        { icone: 'Smartphone', titulo: 'Baixe o App Motorista', descricao: 'Instale o aplicativo e crie sua conta com seus dados pessoais.' },
        { icone: 'FileCheck', titulo: 'Envie seus documentos', descricao: 'Faça o upload da CNH e dos documentos do veículo direto pelo app.' },
        { icone: 'UserCheck', titulo: 'Aprovação da central', descricao: 'A operação da sua cidade valida seu cadastro e entra em contato.' },
        { icone: 'Car', titulo: 'Escolha o plano e rode', descricao: 'Veja no app os planos da sua cidade, ative o que combina com você e fique online.' },
      ],
    },
  },
  {
    chave: 'motorista.planos',
    pagina: 'motorista',
    nome: 'Planos',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('planos', 'Planos', 'Plano', [
        icone(),
        texto('titulo', 'Nome do plano', { max: 40 }),
        texto('subtitulo', 'Chamada curta', { max: 30 }),
        paragrafo('descricao', 'Descrição', { max: 300 }),
        itensTexto('itens', 'Itens', 5),
      ], { maxItens: 4 }),
      texto('botao', 'Texto do botão dos cards (rola até o download)', { max: 30 }),
      texto('avisoTitulo', 'Aviso — parte em destaque', { max: 80 }),
      paragrafo('avisoTexto', 'Aviso — texto', { max: 300 }),
    ],
    padrao: {
      titulo: 'Escolha o plano que cabe no',
      destaque: 'seu bolso.',
      subtitulo: 'Cada motorista tem uma estratégia diferente. Por isso, a TechDriver oferece modelos de cobrança para você maximizar seus lucros.',
      planos: [
        {
          icone: 'Calendar', titulo: 'Assinatura Mensal', subtitulo: 'Lucro máximo',
          descricao: 'Pague um valor fixo por mês e fique com 100% do valor de todas as suas corridas.',
          itens: [{ texto: '0% de taxa por corrida' }, { texto: 'Pagamento único mensal' }, { texto: 'Ideal para quem roda em tempo integral' }],
        },
        {
          icone: 'Clock', titulo: 'Diária Avulsa', subtitulo: 'Liberdade total',
          descricao: 'Só vai rodar hoje? Pague a taxa do dia e garanta 100% do lucro nas próximas 24h.',
          itens: [{ texto: 'Sem compromisso mensal' }, { texto: 'Pague só quando usar' }, { texto: '100% do valor das corridas' }],
        },
        {
          icone: 'Percent', titulo: 'Diária Reduzida + %', subtitulo: 'Menor risco',
          descricao: 'Pague um valor simbólico ao iniciar o dia e uma pequena taxa percentual sobre as corridas.',
          itens: [{ texto: 'Baixo custo inicial' }, { texto: 'Taxa percentual justa' }, { texto: 'Ideal para quem está começando' }],
        },
        {
          icone: 'Zap', titulo: 'Modelo Híbrido', subtitulo: 'O melhor dos mundos',
          descricao: 'Uma mensalidade reduzida combinada com taxas menores por corrida realizada.',
          itens: [{ texto: 'Mensalidade baixa' }, { texto: 'Taxas dinâmicas' }, { texto: 'Equilíbrio para perfil misto' }],
        },
      ],
      botao: 'Ver no app',
      avisoTitulo: 'Cada franquia define seus planos e valores.',
      avisoTexto: 'Consulte no App Motorista quais modelos estão disponíveis na sua cidade e as condições de cada um.',
    },
  },
  {
    chave: 'motorista.recursos-app',
    pagina: 'motorista',
    nome: 'Recursos do app',
    ocultavel: true,
    campos: [...cabecalho(), cardsIconeTituloDescricao('recursos', 'Recursos', 'Recurso', { maxItens: 12 })],
    padrao: {
      titulo: 'Uma ferramenta de trabalho',
      destaque: 'à altura do seu dia.',
      subtitulo: 'Mais ganhos, mais segurança e mais praticidade em cada corrida.',
      recursos: [
        { icone: 'Zap', titulo: 'Tarifa Dinâmica', descricao: 'Multiplicador de ganhos automático em áreas de alta demanda.' },
        { icone: 'Map', titulo: 'Mapa de Calor', descricao: 'As zonas com mais pedidos de corrida, em tempo real.' },
        { icone: 'AlertTriangle', titulo: 'Botão de Pânico', descricao: 'Alerta silencioso para a central e seus contatos, com geolocalização.' },
        { icone: 'Navigation', titulo: 'Navegação Integrada', descricao: 'Abra a rota no Waze ou no Google Maps com um toque.' },
        { icone: 'CreditCard', titulo: 'Carteira Virtual', descricao: 'Ganhos do dia, extrato financeiro e solicitação de saque.' },
        { icone: 'Route', titulo: 'Preferência de Rota', descricao: 'Defina um destino e receba só corridas nesse sentido.' },
        { icone: 'FileCheck', titulo: 'Documentação Digital', descricao: 'Envio e validação da CNH e do veículo pelo próprio app.' },
        { icone: 'MessageSquare', titulo: 'Chat com Suporte', descricao: 'Canal direto com a central de operações para qualquer ocorrência.' },
      ],
    },
  },
  {
    chave: 'motorista.seguranca',
    pagina: 'motorista',
    nome: 'Segurança e benefícios',
    ocultavel: true,
    campos: [
      texto('segurancaTitulo', 'Segurança — título', { max: 60 }),
      paragrafo('segurancaTexto', 'Segurança — texto', { max: 300 }),
      lista('segurancaItens', 'Segurança — itens', 'Item', [texto('titulo', 'Título', { max: 40 }), texto('descricao', 'Descrição', { max: 80 })], { maxItens: 6 }),
      texto('beneficiosTitulo', 'Benefícios — título', { max: 60 }),
      paragrafo('beneficiosTexto', 'Benefícios — texto', { max: 300 }),
      lista('parceiros', 'Parceiros', 'Parceiro', [icone(), texto('titulo', 'Título', { max: 40 }), texto('descricao', 'Descrição', { max: 80 })], { maxItens: 5 }),
      texto('outrosTitulo', 'Último item — título', { max: 40 }),
      texto('outrosTexto', 'Último item — texto', { max: 80 }),
    ],
    padrao: {
      segurancaTitulo: 'Você nunca roda sozinho.',
      segurancaTexto: 'Segurança embarcada no aplicativo e uma central que acompanha a operação o tempo todo.',
      segurancaItens: [
        { titulo: 'Botão de pânico', descricao: 'Alerta silencioso com a sua localização.' },
        { titulo: 'Monitoramento 24h', descricao: 'Central acompanhando cada corrida.' },
        { titulo: 'Contatos de emergência', descricao: 'Avisados junto com a central.' },
        { titulo: 'Suporte humanizado', descricao: 'Gente de verdade do outro lado.' },
      ],
      beneficiosTitulo: 'Economia que chega ao seu bolso.',
      beneficiosTexto: 'Condições exclusivas para motoristas parceiros com os estabelecimentos credenciados na sua cidade.',
      parceiros: [
        { icone: 'Fuel', titulo: 'Postos de combustível', descricao: 'Descontos no abastecimento em postos parceiros' },
        { icone: 'Wrench', titulo: 'Oficinas e manutenção', descricao: 'Revisões e serviços com condição especial' },
      ],
      outrosTitulo: 'E outros parceiros',
      outrosTexto: 'Definidos pela operação da sua cidade',
    },
  },
  {
    chave: 'motorista.faq',
    pagina: 'motorista',
    nome: 'Perguntas frequentes',
    descricao: 'O telefone do bloco "Não encontrou sua resposta?" vem de Contatos da empresa.',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('perguntas', 'Perguntas', 'Pergunta', [
        {
          chave: 'categoria', rotulo: 'Tema', tipo: 'opcao',
          opcoes: [
            { valor: 'cadastro', rotulo: 'Cadastro' },
            { valor: 'planos', rotulo: 'Planos e ganhos' },
            { valor: 'dia-a-dia', rotulo: 'No dia a dia' },
            { valor: 'seguranca', rotulo: 'Segurança' },
          ],
        },
        texto('pergunta', 'Pergunta', { max: 150 }),
        paragrafo('resposta', 'Resposta', { max: 800 }),
      ], { maxItens: 30 }),
      texto('suporteTitulo', 'Suporte — título', { max: 60 }),
      texto('suporteTexto', 'Suporte — texto', { max: 160 }),
    ],
    padrao: {
      titulo: 'Tudo o que você precisa saber',
      destaque: 'antes de começar.',
      subtitulo: 'Reunimos as perguntas mais comuns de quem está chegando. Escolha um tema para encontrar sua resposta mais rápido.',
      perguntas: [
        { categoria: 'cadastro', pergunta: 'Como faço meu cadastro?', resposta: 'Todo o cadastro é feito pelo App Motorista: baixe o app na loja do seu celular, preencha seus dados e envie os documentos por lá mesmo, sem filas e sem papelada.' },
        { categoria: 'cadastro', pergunta: 'Quais documentos preciso para me cadastrar?', resposta: 'CNH e documentos do veículo, enviados e validados pelo próprio app. Requisitos específicos, como ano mínimo do veículo e observação EAR na CNH, são definidos pela operação da sua cidade.' },
        { categoria: 'cadastro', pergunta: 'Quanto tempo leva a aprovação?', resposta: 'Depois do envio dos documentos, a central da sua cidade analisa o cadastro e entra em contato com você para concluir a aprovação.' },
        { categoria: 'cadastro', pergunta: 'A TechDriver já opera na minha cidade?', resposta: 'A TechDriver é operada por franqueados locais. Baixe o App Motorista e informe sua cidade no cadastro para ver a operação e os planos disponíveis.' },
        { categoria: 'planos', pergunta: 'Quanto custa cada plano?', resposta: 'Cada franquia define os planos que oferece e os valores de cada um. Depois de baixar o App Motorista, você consulta as condições da sua cidade antes de escolher.' },
        { categoria: 'planos', pergunta: 'Posso trocar de plano depois?', resposta: 'Sim. Você pode mudar o modelo de cobrança conforme a sua rotina, respeitando as regras da franquia da sua cidade.' },
        { categoria: 'planos', pergunta: 'Como recebo o valor das minhas corridas?', resposta: 'Pela Carteira Virtual do app: você acompanha os ganhos do dia, consulta o extrato e solicita o saque quando quiser.' },
        { categoria: 'planos', pergunta: 'Como funciona a tarifa dinâmica?', resposta: 'Em áreas e horários de alta demanda, um multiplicador aumenta automaticamente o valor das corridas. O mapa de calor do app mostra onde a procura está maior.' },
        { categoria: 'dia-a-dia', pergunta: 'Posso usar o Waze ou o Google Maps?', resposta: 'Sim. Ao aceitar uma corrida, o app abre a rota no Waze ou no Google Maps com um toque.' },
        { categoria: 'dia-a-dia', pergunta: 'Posso escolher para onde quero ir?', resposta: 'Com a Preferência de Rota, você define um destino e passa a receber apenas corridas nesse sentido, ideal para voltar para casa rodando.' },
        { categoria: 'dia-a-dia', pergunta: 'Como falo com o suporte durante o trabalho?', resposta: 'Pelo chat do próprio app, direto com a central de operações da sua cidade, para reportar qualquer ocorrência.' },
        { categoria: 'seguranca', pergunta: 'O que acontece se eu estiver em uma situação de risco?', resposta: 'O botão de pânico dispara um alerta silencioso para a central e para seus contatos de emergência, com a sua localização. A operação é monitorada 24 horas.' },
      ],
      suporteTitulo: 'Não encontrou sua resposta?',
      suporteTexto: 'Fale com a nossa equipe ou baixe o app e tire suas dúvidas pelo chat.',
    },
  },
  {
    chave: 'motorista.download',
    pagina: 'motorista',
    nome: 'Baixar o app',
    descricao: 'Os links das lojas ficam em Contato, Menu e Rodapé › Links dos aplicativos.',
    campos: [
      ...cabecalho(false),
      paragrafo('texto', 'Texto', { max: 300 }),
      texto('passosTitulo', 'Título do passo a passo', { max: 60 }),
      lista('passos', 'Passos', 'Passo', [icone(), texto('texto', 'Texto', { max: 100 })], { maxItens: 5 }),
      paragrafo('rodape', 'Texto abaixo dos passos', { max: 200 }),
    ],
    padrao: {
      titulo: 'Pronto para dirigir com',
      destaque: 'mais autonomia?',
      texto: 'Baixe o App Motorista e faça seu cadastro direto pelo celular. É por lá que você conhece os planos e os valores da sua cidade.',
      passosTitulo: 'Como fazer seu cadastro',
      passos: [
        { icone: 'Smartphone', texto: 'Baixe o App Motorista na loja do seu celular' },
        { icone: 'FileCheck', texto: 'Faça seu cadastro e envie os documentos pelo app' },
        { icone: 'Car', texto: 'Veja os planos da sua cidade e comece a rodar' },
      ],
      rodape: 'Depois do envio dos documentos, a central da sua cidade analisa o cadastro e libera seu acesso.',
    },
  },

  /* ═══ Contato ═══ */
  {
    chave: 'contato.hero',
    pagina: 'contato',
    nome: 'Abertura',
    descricao: 'Telefone e e-mail dos cards vêm de Contatos da empresa.',
    campos: [
      ...cabecalho(false),
      paragrafo('texto', 'Texto', { max: 400 }),
      texto('botao', 'Botão principal (rola até o formulário)', { max: 40 }),
      texto('botaoLigar', 'Botão de ligar', { max: 30 }),
      texto('cardFormularioTitulo', 'Card do formulário — título', { max: 30 }),
      texto('cardFormularioTexto', 'Card do formulário — texto', { max: 60 }),
    ],
    padrao: {
      titulo: 'Vamos conversar sobre a',
      destaque: 'mobilidade da sua cidade.',
      texto: 'Franquias, white-label, soluções para empresas ou dúvidas gerais: nossa equipe está pronta para atender você.',
      botao: 'Enviar mensagem',
      botaoLigar: 'Ligar agora',
      cardFormularioTitulo: 'Formulário',
      cardFormularioTexto: 'Respondemos pelo WhatsApp',
    },
  },
  {
    chave: 'contato.assuntos',
    pagina: 'contato',
    nome: 'Como podemos ajudar',
    ocultavel: true,
    campos: [
      ...cabecalho(),
      lista('assuntos', 'Assuntos', 'Assunto', [icone(), texto('titulo', 'Título', { max: 50 }), paragrafo('descricao', 'Descrição', { max: 200 }), link('link', 'Leva para', { opcional: false })], { maxItens: 4 }),
      texto('rotuloLink', 'Texto do link dos cards', { max: 30 }),
    ],
    padrao: {
      titulo: 'Como podemos',
      destaque: 'ajudar você?',
      subtitulo: 'Escolha o assunto e vá direto para as informações certas, ou fale com a nossa equipe pelo formulário abaixo.',
      assuntos: [
        { icone: 'Building2', titulo: 'Quero uma franquia', descricao: 'Tenha sua própria operação de mobilidade urbana com a tecnologia e o suporte da TechDriver.', link: '/franquias' },
        { icone: 'Palette', titulo: 'Aplicativo com minha marca', descricao: 'Lance seu aplicativo de transporte white-label com a plataforma mais robusta do mercado.', link: '/white-label' },
        { icone: 'LayoutDashboard', titulo: 'Soluções para empresas', descricao: 'Conheça a arquitetura tecnológica e os painéis de gestão que sustentam a operação.', link: '/solucoes' },
        { icone: 'Car', titulo: 'Sou motorista', descricao: 'O cadastro de motoristas é feito pelo App Motorista. Veja planos, benefícios e como começar.', link: '/motorista' },
      ],
      rotuloLink: 'Saiba mais',
    },
  },
  {
    chave: 'contato.formulario',
    pagina: 'contato',
    nome: 'Formulário',
    descricao: 'Os envios chegam na aba Leads.',
    campos: camposFormularioContato,
    padrao: {
      titulo: 'Envie sua',
      destaque: 'mensagem.',
      introducao: 'Preencha o formulário e um de nossos consultores entrará em contato pelo WhatsApp para entender sua necessidade e apresentar a solução ideal.',
      beneficios: BENEFICIOS_CONTATO,
      botao: 'Enviar mensagem',
      aviso: 'Seus dados estão seguros. Respeitamos a LGPD.',
      sucessoTitulo: 'Solicitação Recebida!',
    },
  },

  /* ═══ SEO ═══ */
  SEO('inicio', 'Início', 'TechDriver | A Nova Era da Mobilidade Urbana', 'Tecnologia de ponta e gestão inteligente para transformar o transporte na sua cidade: franquias, White-Label e unidades próprias.'),
  SEO('franquias', 'Franquias', 'Franquias | TechDriver', 'Seja dono da sua própria operação de mobilidade urbana com a tecnologia, o suporte e a marca TechDriver.'),
  SEO('white-label', 'White-Label', 'White-Label | TechDriver', 'Lance seu aplicativo de transporte com a sua marca: apps Android e iOS e painel administrativo completo.'),
  SEO('solucoes', 'Soluções', 'Soluções | TechDriver', 'A arquitetura tecnológica e os dashboards inteligentes que sustentam operações de mobilidade urbana.'),
  SEO('sistema', 'Sistema', 'Sistema | TechDriver', 'O ecossistema completo para gestão de transporte: apps nativos, painel em nuvem e dispatch inteligente.'),
  SEO('funcionalidades', 'Funcionalidades', 'Funcionalidades | TechDriver', 'Todas as funcionalidades do App Passageiro, do App Motorista e do Painel Gestor da TechDriver.'),
  SEO('motorista', 'Motorista', 'Seja Motorista | TechDriver', 'Dirija com a TechDriver: planos que deixam o valor da corrida com você, segurança 24h e suporte humanizado.'),
  SEO('contato', 'Contato', 'Contato | TechDriver', 'Fale com a TechDriver sobre franquias, White-Label, soluções para empresas ou dúvidas gerais.'),
];

const PORCHAVE = new Map(SECOES.map((s) => [s.chave, s]));

export function secaoPorChave(chave: string): SecaoSchema | undefined {
  return PORCHAVE.get(chave);
}
