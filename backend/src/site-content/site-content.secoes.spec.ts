import { readFileSync } from 'fs';
import { join } from 'path';
import { SECOES, secaoPorChave } from './site-content.secoes';
import { ICONES, PAGINAS, SecaoSchema, validarConteudo } from './site-content.schema';
import { padraoDoSite } from './site-content.padrao';

const SITE = join(__dirname, '..', '..', '..', 'site');
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const secao = (chave: string) => secaoPorChave(chave) as SecaoSchema;

describe('Site Institucional — definição das seções', () => {
  it('toda seção tem chave única e página conhecida', () => {
    const chaves = SECOES.map((s) => s.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
    const paginas = new Set(PAGINAS.map((p) => p.id));
    for (const s of SECOES) expect(paginas.has(s.pagina)).toBe(true);
  });

  it.each(SECOES.map((s) => [s.chave, s] as const))('o conteúdo padrão de %s passa na própria validação', (_chave, s) => {
    const r = validarConteudo(s, s.padrao);
    if ('erros' in r) throw new Error(r.erros.join('\n'));
    expect(r.valor).toEqual(s.padrao);
  });

  it('site/content/padrao.json está sincronizado com as seções (rode `npm run site:padrao`)', () => {
    const arquivo = JSON.parse(readFileSync(join(SITE, 'content', 'padrao.json'), 'utf8'));
    expect(arquivo).toEqual(padraoDoSite());
  });

  it('o site sabe desenhar todos os ícones oferecidos no Painel (site/content/icones.tsx)', () => {
    const fonte = readFileSync(join(SITE, 'content', 'icones.tsx'), 'utf8');
    const faltando = ICONES.filter((nome) => !new RegExp(`\\b${nome}\\b`).test(fonte));
    expect(faltando).toEqual([]);
  });
});

describe('Site Institucional — validação do conteúdo', () => {
  it('recusa campo desconhecido e campo ausente', () => {
    const v = clone(secao('global.lojas').padrao) as Record<string, unknown>;
    v.extra = 'x';
    delete v.appStore;
    const r = validarConteudo(secao('global.lojas'), v);
    expect(r.ok).toBe(false);
    if ('erros' in r) {
      expect(r.erros.join(' ')).toContain('campo desconhecido "extra"');
      expect(r.erros.join(' ')).toContain('App Store: campo ausente');
    }
  });

  it.each([
    ['javascript:alert(1)'],
    ['http://inseguro.com'],
    ['//evil.com'],
    ['data:text/html,<script>'],
    ['/pagina-que-nao-existe'],
  ])('recusa link perigoso ou desconhecido: %s', (link) => {
    const v = clone(secao('global.lojas').padrao) as Record<string, unknown>;
    v.googlePlay = link;
    expect(validarConteudo(secao('global.lojas'), v).ok).toBe(false);
  });

  it.each([['https://play.google.com/store/apps/details?id=x'], ['mailto:a@b.com'], ['tel:+5517988063384'], ['/franquias'], ['']])(
    'aceita link válido: %s', (link) => {
      const v = clone(secao('global.lojas').padrao) as Record<string, unknown>;
      v.googlePlay = link;
      expect(validarConteudo(secao('global.lojas'), v).ok).toBe(true);
    });

  it.each([['data:image/png;base64,AAAA'], ['javascript:x'], ['/assets/../../etc/passwd'], ['/api/v1/public/site-media/nao-uuid']])(
    'recusa imagem fora das origens permitidas: %s', (img) => {
      const v = clone(secao('inicio.sobre').padrao) as Record<string, unknown>;
      v.imagem = img;
      expect(validarConteudo(secao('inicio.sobre'), v).ok).toBe(false);
    });

  it('aceita imagem da biblioteca de mídia', () => {
    const v = clone(secao('inicio.sobre').padrao) as Record<string, unknown>;
    v.imagem = '/api/v1/public/site-media/123e4567-e89b-12d3-a456-426614174000';
    expect(validarConteudo(secao('inicio.sobre'), v).ok).toBe(true);
  });

  it('recusa ícone fora do catálogo, texto acima do limite e lista com itens demais', () => {
    const s = secao('inicio.sobre');
    const v = clone(s.padrao) as any;
    v.destaques[0].icone = 'Skull';
    v.titulo = 'x'.repeat(201);
    v.destaques = [...v.destaques, ...v.destaques];
    const r = validarConteudo(s, v);
    expect(r.ok).toBe(false);
    if ('erros' in r) {
      const tudo = r.erros.join(' | ');
      expect(tudo).toContain('ícone desconhecido');
      expect(tudo).toContain('no máximo 200 caracteres');
      expect(tudo).toContain('no máximo 3 itens');
    }
  });

  it('recusa texto obrigatório vazio e aceita opcional vazio', () => {
    const s = secao('global.contato');
    const v = clone(s.padrao) as any;
    v.whatsapp = '';
    expect(validarConteudo(s, v).ok).toBe(true);
    v.email = '   ';
    expect(validarConteudo(s, v).ok).toBe(false);
  });

  it('`_visivel` só é aceito em seção ocultável e precisa ser booleano', () => {
    const ocultavel = secao('inicio.sobre');
    expect(validarConteudo(ocultavel, { ...clone(ocultavel.padrao), _visivel: false }).ok).toBe(true);
    expect(validarConteudo(ocultavel, { ...clone(ocultavel.padrao), _visivel: 'nao' }).ok).toBe(false);
    const fixa = secao('inicio.carrossel');
    expect(validarConteudo(fixa, { ...clone(fixa.padrao), _visivel: false }).ok).toBe(false);
  });

  it('recusa opção fora da lista (tema do FAQ)', () => {
    const s = secao('motorista.faq');
    const v = clone(s.padrao) as any;
    v.perguntas[0].categoria = 'outro';
    expect(validarConteudo(s, v).ok).toBe(false);
  });

  it('normaliza espaços nas pontas dos textos', () => {
    const s = secao('global.contato');
    const r = validarConteudo(s, { ...clone(s.padrao), email: '  contato@techdriver.com.br  ' });
    expect('valor' in r && r.valor.email).toBe('contato@techdriver.com.br');
  });
});
