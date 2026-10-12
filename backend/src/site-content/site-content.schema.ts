// ─────────────────────────────────────────────────────────────────────────────
//  Site Institucional — linguagem de definição das seções editáveis.
//
//  Cada seção do site é declarada UMA vez (site-content.secoes.ts) com os
//  campos que o Painel Master pode editar e o conteúdo padrão (o texto que o
//  site já tinha). Desta mesma declaração saem:
//    • os formulários do Painel (GET /site-content/schema — o Painel monta a
//      tela a partir dela, sem uma tela escrita à mão por seção);
//    • a validação de toda gravação (validarConteudo, abaixo);
//    • o conteúdo público (padrão mesclado com o publicado);
//    • site/content/padrao.json, o fallback do site quando a API não responde
//      (gerado por `npm run site:padrao`; o teste do schema falha se divergir).
// ─────────────────────────────────────────────────────────────────────────────

export type TipoCampo =
  | 'texto'       // linha única
  | 'textoLongo'  // parágrafo
  | 'numero'
  | 'booleano'
  | 'imagem'      // /assets/... (imagem embutida no site) ou mídia enviada pelo Painel
  | 'link'        // página do site, âncora, https://, mailto: ou tel: — vazio = item some do site
  | 'icone'       // nome de um ícone do catálogo ICONES
  | 'opcao'       // um dos valores de `opcoes`
  | 'lista';      // itens repetidos, cada um com `campos`

export interface CampoSchema {
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  ajuda?: string;
  /** Tamanho máximo (texto/textoLongo). Padrão: 200 / 2000. */
  max?: number;
  /** Só `lista`: campos de cada item. */
  campos?: CampoSchema[];
  /** Só `lista`: nome de um item, no singular ("Slide", "Pergunta"). */
  itemRotulo?: string;
  minItens?: number;
  maxItens?: number;
  /** Campo que pode ficar vazio. Padrão: texto/textoLongo obrigatórios; link/imagem opcionais. */
  opcional?: boolean;
  /** Só `opcao`: valores aceitos. */
  opcoes?: { valor: string; rotulo: string }[];
}

export type PaginaId =
  | 'global' | 'inicio' | 'franquias' | 'white-label' | 'solucoes'
  | 'sistema' | 'funcionalidades' | 'motorista' | 'contato';

export interface SecaoSchema {
  chave: string;
  pagina: PaginaId;
  nome: string;
  descricao?: string;
  /** A seção pode ser ocultada do site pelo Painel (campo `_visivel`). */
  ocultavel?: boolean;
  campos: CampoSchema[];
  padrao: Record<string, unknown>;
}

export const PAGINAS: { id: PaginaId; nome: string; rota: string | null }[] = [
  { id: 'global', nome: 'Todas as páginas', rota: null },
  { id: 'inicio', nome: 'Início', rota: '/' },
  { id: 'franquias', nome: 'Franquias', rota: '/franquias' },
  { id: 'white-label', nome: 'White-Label', rota: '/white-label' },
  { id: 'solucoes', nome: 'Soluções', rota: '/solucoes' },
  { id: 'sistema', nome: 'Sistema', rota: '/sistema' },
  { id: 'funcionalidades', nome: 'Funcionalidades', rota: '/funcionalidades' },
  { id: 'motorista', nome: 'Motorista', rota: '/motorista' },
  { id: 'contato', nome: 'Contato', rota: '/contato' },
];

/** Destinos internos oferecidos no seletor de link do Painel. */
export const LINKS_INTERNOS: { valor: string; rotulo: string }[] = [
  ...PAGINAS.filter((p) => p.rota).map((p) => ({ valor: p.rota as string, rotulo: `Página: ${p.nome}` })),
  { valor: '#contato', rotulo: 'Formulário de contato da página' },
  { valor: '#franchise-form', rotulo: 'Formulário de franquia (página Franquias)' },
];

// Ícones que o site sabe desenhar (site/content/icones.tsx tem o mesmo mapa —
// o teste do schema garante que os dois batem). Nome = componente lucide-react.
export const ICONES = [
  'Activity', 'AlertTriangle', 'Award', 'BarChart3', 'Bell', 'Briefcase', 'Building2', 'Calendar', 'Car',
  'Check', 'CheckCircle', 'CheckCircle2', 'Clock', 'Cpu', 'CreditCard', 'DollarSign', 'FileCheck',
  'FileSignature', 'FileSpreadsheet', 'FileText', 'Fuel', 'Gift', 'Globe', 'Globe2', 'GraduationCap',
  'Handshake', 'Headphones', 'HeartHandshake', 'History', 'KeyRound', 'Layers', 'LayoutDashboard',
  'LifeBuoy', 'LineChart', 'Lock', 'Mail', 'Map', 'MapPin', 'MapPinned', 'Megaphone', 'MessageCircle',
  'MessageSquare', 'Monitor', 'Navigation', 'Palette', 'Percent', 'Phone', 'PhoneCall', 'PieChart', 'Rocket',
  'Route', 'Scale', 'Server', 'Settings', 'Shield', 'ShieldCheck', 'SlidersHorizontal', 'Smartphone',
  'Sparkles', 'Star', 'Store', 'Target', 'Ticket', 'Timer', 'TrendingUp', 'Truck', 'User', 'UserCheck',
  'Users', 'Wallet', 'Wrench', 'Zap',
] as const;

const MAX_PADRAO: Record<TipoCampo, number> = {
  texto: 200, textoLongo: 2000, numero: 0, booleano: 0, imagem: 300, link: 300, icone: 40, opcao: 0, lista: 0,
};
const MAX_ITENS_PADRAO = 24;
/** Teto do JSON de uma seção — impede usar o conteúdo como depósito de dados. */
export const MAX_BYTES_SECAO = 100_000;

const RE_IMAGEM_ASSET = /^\/assets\/[a-z0-9/_.-]+\.(jpe?g|png|webp|svg)$/i;
const RE_IMAGEM_MIDIA = /^\/api\/v1\/public\/site-media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_LINK_EXTERNO = /^https:\/\/[^\s<>"'`]+$/i;
const RE_MAILTO = /^mailto:[^\s<>"'`@]+@[^\s<>"'`]+$/i;
const RE_TEL = /^tel:\+?[0-9]{8,15}$/;

/** Imagem embutida no site, enviada pela Biblioteca de Mídia, ou endereço https:// (ex.: banco de imagens). */
export function imagemValida(v: string): boolean {
  return RE_IMAGEM_ASSET.test(v) || RE_IMAGEM_MIDIA.test(v) || RE_LINK_EXTERNO.test(v);
}

export function linkValido(v: string): boolean {
  if (LINKS_INTERNOS.some((l) => l.valor === v)) return true;
  return RE_LINK_EXTERNO.test(v) || RE_MAILTO.test(v) || RE_TEL.test(v);
}

export type ResultadoValidacao = { ok: true; valor: Record<string, unknown> } | { ok: false; erros: string[] };

function validarCampo(campo: CampoSchema, valor: unknown, caminho: string, erros: string[]): unknown {
  const rotulo = `${caminho}${campo.rotulo}`;
  const opcional = campo.opcional ?? (campo.tipo === 'link' || campo.tipo === 'imagem');

  switch (campo.tipo) {
    case 'texto':
    case 'textoLongo': {
      if (typeof valor !== 'string') { erros.push(`${rotulo}: deve ser texto.`); return undefined; }
      const v = valor.trim();
      const max = campo.max ?? MAX_PADRAO[campo.tipo];
      if (!v && !opcional) erros.push(`${rotulo}: não pode ficar vazio.`);
      if (v.length > max) erros.push(`${rotulo}: no máximo ${max} caracteres (tem ${v.length}).`);
      return v;
    }
    case 'numero':
      if (typeof valor !== 'number' || !Number.isFinite(valor)) { erros.push(`${rotulo}: deve ser um número.`); return undefined; }
      return valor;
    case 'booleano':
      if (typeof valor !== 'boolean') { erros.push(`${rotulo}: deve ser sim/não.`); return undefined; }
      return valor;
    case 'imagem': {
      if (typeof valor !== 'string') { erros.push(`${rotulo}: imagem inválida.`); return undefined; }
      const v = valor.trim();
      if (!v) { if (!opcional) erros.push(`${rotulo}: escolha uma imagem.`); return v; }
      if (!imagemValida(v)) erros.push(`${rotulo}: use uma imagem da Biblioteca de Mídia ou um endereço https://.`);
      return v;
    }
    case 'link': {
      if (typeof valor !== 'string') { erros.push(`${rotulo}: link inválido.`); return undefined; }
      const v = valor.trim();
      if (!v) { if (!opcional) erros.push(`${rotulo}: informe o destino.`); return v; }
      if (!linkValido(v)) erros.push(`${rotulo}: use uma página do site ou um endereço começando por https://, mailto: ou tel:.`);
      return v;
    }
    case 'icone':
      if (typeof valor !== 'string' || !(ICONES as readonly string[]).includes(valor)) {
        erros.push(`${rotulo}: ícone desconhecido.`);
        return undefined;
      }
      return valor;
    case 'opcao':
      if (typeof valor !== 'string' || !(campo.opcoes ?? []).some((o) => o.valor === valor)) {
        erros.push(`${rotulo}: escolha uma das opções.`);
        return undefined;
      }
      return valor;
    case 'lista': {
      if (!Array.isArray(valor)) { erros.push(`${rotulo}: deve ser uma lista.`); return undefined; }
      const max = campo.maxItens ?? MAX_ITENS_PADRAO;
      if (valor.length > max) erros.push(`${rotulo}: no máximo ${max} itens.`);
      if (valor.length < (campo.minItens ?? 0)) erros.push(`${rotulo}: pelo menos ${campo.minItens} ${campo.minItens === 1 ? 'item' : 'itens'}.`);
      return valor.slice(0, max).map((item, i) =>
        validarObjeto(campo.campos ?? [], item, `${rotulo} › ${campo.itemRotulo ?? 'Item'} ${i + 1} › `, erros, false));
    }
  }
}

function validarObjeto(campos: CampoSchema[], valor: unknown, caminho: string, erros: string[], ocultavel: boolean): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    erros.push(`${caminho || 'Conteúdo'}: formato inválido.`);
    return {};
  }
  const entrada = valor as Record<string, unknown>;
  const conhecidas = new Set(campos.map((c) => c.chave));
  if (ocultavel) conhecidas.add('_visivel');
  for (const k of Object.keys(entrada)) {
    if (!conhecidas.has(k)) erros.push(`${caminho}campo desconhecido "${k}".`);
  }
  const saida: Record<string, unknown> = {};
  for (const campo of campos) {
    if (!(campo.chave in entrada)) { erros.push(`${caminho}${campo.rotulo}: campo ausente.`); continue; }
    saida[campo.chave] = validarCampo(campo, entrada[campo.chave], caminho, erros);
  }
  if (ocultavel && '_visivel' in entrada) {
    if (typeof entrada._visivel !== 'boolean') erros.push(`${caminho}Visível no site: deve ser sim/não.`);
    else saida._visivel = entrada._visivel;
  }
  return saida;
}

/** Valida e normaliza (trim) o conteúdo de uma seção. Nunca confia no que veio do cliente. */
export function validarConteudo(secao: SecaoSchema, valor: unknown): ResultadoValidacao {
  const erros: string[] = [];
  const normalizado = validarObjeto(secao.campos, valor, '', erros, !!secao.ocultavel);
  if (Buffer.byteLength(JSON.stringify(normalizado), 'utf8') > MAX_BYTES_SECAO) {
    erros.push(`Conteúdo grande demais para uma seção (máx. ${MAX_BYTES_SECAO / 1000} KB).`);
  }
  return erros.length ? { ok: false, erros } : { ok: true, valor: normalizado };
}
