import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SiteContentService } from './site-content.service';
import { SiteContent } from './entities/site-content.entity';
import { secaoPorChave } from './site-content.secoes';

// Banco em memória com a mesma semântica que o serviço usa do TypeORM.
function montar(linhasIniciais: Partial<SiteContent>[] = []) {
  let linhas = linhasIniciais.map((l) => ({ ...l })) as SiteContent[];
  const versoes: any[] = [];
  const repo = {
    find: jest.fn(async () => linhas.map((l) => ({ ...l }))),
    findOne: jest.fn(async ({ where: { chave } }) => { const l = linhas.find((x) => x.chave === chave); return l ? { ...l } : null; }),
    create: jest.fn((v) => v),
    save: jest.fn(async (v: any) => {
      const lista = Array.isArray(v) ? v : [v];
      for (const item of lista) {
        const i = linhas.findIndex((x) => x.chave === item.chave);
        if (i >= 0) linhas[i] = { ...linhas[i], ...item }; else linhas.push({ ...item });
      }
      return v;
    }),
    update: jest.fn(async ({ chave }, patch) => { linhas = linhas.map((l) => (l.chave === chave ? { ...l, ...patch } : l)); }),
    createQueryBuilder: jest.fn(() => ({ setLock: () => ({ getMany: async () => linhas.map((l) => ({ ...l })) }) })),
  };
  const versoesRepo = {
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => { const salvo = { ...v, id: `v${versoes.length + 1}`, numero: versoes.length + 1 }; versoes.push(salvo); return salvo; }),
    find: jest.fn(async () => versoes),
    findOne: jest.fn(async ({ where: { id } }) => versoes.find((v) => v.id === id) ?? null),
  };
  const dataSource = {
    transaction: jest.fn(async (fn) => fn({ getRepository: (e: unknown) => (e === SiteContent ? repo : versoesRepo) })),
  };
  const company = {
    resolveSocialLinks: jest.fn(async () => [{ rede: 'INSTAGRAM', url: 'https://instagram.com/techdriver' }]),
    resolveProfile: jest.fn(async () => null),
  };
  const audit = { log: jest.fn(async () => undefined) };
  const svc = new SiteContentService(repo as any, versoesRepo as any, dataSource as any, company as any, audit as any);
  return { svc, linhas: () => linhas, versoes, audit, company };
}

const padrao = (chave: string) => JSON.parse(JSON.stringify(secaoPorChave(chave)!.padrao));
const autor = { sub: 'u1', email: 'master@techdriver.com.br' };

describe('SiteContentService', () => {
  it('rascunho inválido é recusado com a lista de erros', async () => {
    const { svc } = montar();
    await expect(svc.salvarRascunho('global.lojas', { googlePlay: 'javascript:x', appStore: '' }, autor))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('seção inexistente → 404', async () => {
    const { svc } = montar();
    await expect(svc.salvarRascunho('nao.existe', {}, autor)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('salvar NÃO muda o que o site público recebe; publicar muda', async () => {
    const { svc } = montar();
    const novo = { ...padrao('global.contato'), telefone: '(11) 4000-0000' };
    const estado = await svc.salvarRascunho('global.contato', novo, autor);
    expect(estado.temRascunho).toBe(true);
    expect(estado.conteudo.telefone).toBe('(11) 4000-0000');

    let publico = await svc.conteudoPublico();
    expect(publico.conteudo['global.contato'].telefone).toBe('(17) 98806-3384');

    const versao = await svc.publicar(undefined, autor);
    expect(versao?.numero).toBe(1);
    expect(versao?.chaves).toEqual(['global.contato']);
    publico = await svc.conteudoPublico();
    expect(publico.conteudo['global.contato'].telefone).toBe('(11) 4000-0000');
  });

  it('rascunho igual ao que está no ar não fica pendente', async () => {
    const { svc } = montar();
    const estado = await svc.salvarRascunho('global.lojas', padrao('global.lojas'), autor);
    expect(estado.temRascunho).toBe(false);
  });

  it('publicar sem rascunhos não cria versão vazia nem audita', async () => {
    const { svc, versoes, audit } = montar();
    expect(await svc.publicar(undefined, autor)).toBeNull();
    expect(versoes).toHaveLength(0);
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('publicar só as chaves pedidas deixa os outros rascunhos pendentes', async () => {
    const { svc, linhas } = montar();
    await svc.salvarRascunho('global.contato', { ...padrao('global.contato'), telefone: '(11) 1' }, autor);
    await svc.salvarRascunho('global.lojas', { ...padrao('global.lojas'), appStore: 'https://apps.apple.com/br/app/x' }, autor);
    await svc.publicar(['global.lojas'], autor);
    expect(linhas().find((l) => l.chave === 'global.contato')?.rascunho).not.toBeNull();
    expect(linhas().find((l) => l.chave === 'global.lojas')?.rascunho).toBeNull();
  });

  it('a versão guarda a foto completa de tudo que está no ar, não só o que mudou', async () => {
    const { svc } = montar();
    await svc.salvarRascunho('global.contato', { ...padrao('global.contato'), telefone: '(11) 1' }, autor);
    await svc.publicar(undefined, autor);
    await svc.salvarRascunho('global.lojas', { ...padrao('global.lojas'), appStore: 'https://apps.apple.com/br/app/x' }, autor);
    const v2 = await svc.publicar(undefined, autor);
    expect(Object.keys(v2!.conteudo).sort()).toEqual(['global.contato', 'global.lojas']);
    expect(v2!.chaves).toEqual(['global.lojas']);
  });

  it('publicar seção inexistente é recusado', async () => {
    const { svc } = montar();
    await expect(svc.publicar(['x.y'], autor)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('restaurar traz a versão como RASCUNHO (o site só muda ao publicar)', async () => {
    const { svc } = montar();
    await svc.salvarRascunho('global.contato', { ...padrao('global.contato'), telefone: '(11) 1' }, autor);
    const v1 = await svc.publicar(undefined, autor);
    await svc.salvarRascunho('global.contato', { ...padrao('global.contato'), telefone: '(11) 2' }, autor);
    await svc.publicar(undefined, autor);

    const r = await svc.restaurarVersao(v1!.id, autor);
    expect(r.secoesAlteradas).toEqual(['global.contato']);
    expect((await svc.conteudoPublico()).conteudo['global.contato'].telefone).toBe('(11) 2');
    const estado = (await svc.listar()).find((e) => e.chave === 'global.contato')!;
    expect(estado.temRascunho).toBe(true);
    expect(estado.conteudo.telefone).toBe('(11) 1');
  });

  it('conteúdo público traz todas as seções (padrão quando nunca editada) e as redes da Matriz', async () => {
    const { svc, company } = montar();
    const p = await svc.conteudoPublico();
    expect(p.conteudo['inicio.carrossel']).toEqual(padrao('inicio.carrossel'));
    expect(p.redesSociais).toEqual([{ rede: 'INSTAGRAM', url: 'https://instagram.com/techdriver' }]);
    expect(company.resolveSocialLinks).toHaveBeenCalledWith(null);
  });

  it('conteúdo publicado antigo ganha campo novo do schema pelo padrão', async () => {
    const { svc } = montar([{ chave: 'global.contato', publicado: { telefone: '(11) 9' }, rascunho: null }]);
    const c = (await svc.conteudoPublico()).conteudo['global.contato'];
    expect(c.telefone).toBe('(11) 9');
    expect(c.email).toBe('diretoria@techdriver.com.br');
  });
});
