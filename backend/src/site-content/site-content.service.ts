import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { SiteContent } from './entities/site-content.entity';
import { SiteContentVersion } from './entities/site-content-version.entity';
import { SECOES, secaoPorChave } from './site-content.secoes';
import { ICONES, LINKS_INTERNOS, PAGINAS, validarConteudo } from './site-content.schema';
import { CompanyService } from '../company/company.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface Autor {
  sub?: string;
  email?: string;
}

export interface EstadoSecao {
  chave: string;
  /** O que o Painel mostra no formulário: rascunho, senão publicado, senão padrão. */
  conteudo: Record<string, unknown>;
  publicado: Record<string, unknown>;
  temRascunho: boolean;
  rascunhoAtualizadoEm: Date | null;
  rascunhoAtualizadoPor: string | null;
  publicadoEm: Date | null;
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

@Injectable()
export class SiteContentService {
  constructor(
    @InjectRepository(SiteContent) private readonly repo: Repository<SiteContent>,
    @InjectRepository(SiteContentVersion) private readonly versoesRepo: Repository<SiteContentVersion>,
    private readonly dataSource: DataSource,
    private readonly company: CompanyService,
    private readonly audit: AuditLogsService,
  ) {}

  /** Publicado mesclado sobre o padrão: um campo novo no schema aparece com o padrão até ser editado. */
  private publicadoOuPadrao(chave: string, publicado: Record<string, unknown> | null | undefined) {
    const secao = secaoPorChave(chave);
    return { ...(secao?.padrao ?? {}), ...(publicado ?? {}) };
  }

  schema() {
    return { paginas: PAGINAS, secoes: SECOES, icones: ICONES, linksInternos: LINKS_INTERNOS };
  }

  async listar(): Promise<EstadoSecao[]> {
    const linhas = await this.repo.find();
    const porChave = new Map(linhas.map((l) => [l.chave, l]));
    return SECOES.map((s) => {
      const l = porChave.get(s.chave);
      const publicado = this.publicadoOuPadrao(s.chave, l?.publicado);
      return {
        chave: s.chave,
        conteudo: l?.rascunho ?? publicado,
        publicado,
        temRascunho: !!l?.rascunho,
        rascunhoAtualizadoEm: l?.rascunhoAtualizadoEm ?? null,
        rascunhoAtualizadoPor: l?.rascunhoAtualizadoPor ?? null,
        publicadoEm: l?.publicadoEm ?? null,
      };
    });
  }

  async salvarRascunho(chave: string, conteudo: unknown, autor: Autor): Promise<EstadoSecao> {
    const secao = secaoPorChave(chave);
    if (!secao) throw new NotFoundException(`Seção "${chave}" não existe.`);
    const r = validarConteudo(secao, conteudo);
    // Lista em `message`: o HttpExceptionFilter devolve a 1ª em `message` e todas em `errors`.
    if ('erros' in r) throw new BadRequestException({ message: r.erros, code: 'SITE_CONTEUDO_INVALIDO' });

    const atual = await this.repo.findOne({ where: { chave } });
    const publicado = this.publicadoOuPadrao(chave, atual?.publicado);
    // Voltou a ficar igual ao que está no ar → não há rascunho (some da lista de pendências).
    const rascunho = igual(r.valor, publicado) ? null : r.valor;
    await this.repo.save(this.repo.create({
      ...(atual ?? { chave }),
      rascunho,
      rascunhoAtualizadoEm: rascunho ? new Date() : null,
      rascunhoAtualizadoPor: rascunho ? (autor.email ?? null) : null,
    }));
    return (await this.listar()).find((e) => e.chave === chave)!;
  }

  async descartarRascunho(chave: string): Promise<void> {
    if (!secaoPorChave(chave)) throw new NotFoundException(`Seção "${chave}" não existe.`);
    await this.repo.update({ chave }, { rascunho: null, rascunhoAtualizadoEm: null, rascunhoAtualizadoPor: null });
  }

  /**
   * Publica os rascunhos (todos, ou só `chaves`) numa transação: trava as
   * linhas, copia rascunho → publicado e grava a foto completa do site como
   * nova versão. Dois "Publicar" simultâneos serializam no FOR UPDATE — um
   * deles encontra os rascunhos já publicados e não gera versão vazia.
   */
  async publicar(chaves: string[] | undefined, autor: Autor): Promise<SiteContentVersion | null> {
    if (chaves) {
      const invalidas = chaves.filter((c) => !secaoPorChave(c));
      if (invalidas.length) throw new BadRequestException(`Seções inexistentes: ${invalidas.join(', ')}.`);
    }
    const versao = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(SiteContent);
      const linhas = await repo.createQueryBuilder('c').setLock('pessimistic_write').getMany();
      const alvo = linhas.filter((l) => l.rascunho && (!chaves || chaves.includes(l.chave)));
      if (!alvo.length) return null;

      const agora = new Date();
      for (const l of alvo) {
        l.publicado = l.rascunho;
        l.rascunho = null;
        l.rascunhoAtualizadoEm = null;
        l.rascunhoAtualizadoPor = null;
        l.publicadoEm = agora;
      }
      await repo.save(alvo);

      const foto: Record<string, Record<string, unknown>> = {};
      for (const l of linhas) if (l.publicado && secaoPorChave(l.chave)) foto[l.chave] = l.publicado;
      const versoes = manager.getRepository(SiteContentVersion);
      return versoes.save(versoes.create({
        conteudo: foto,
        chaves: alvo.map((l) => l.chave).sort(),
        autorId: autor.sub ?? null,
        autorNome: autor.email ?? null,
      }));
    });

    if (versao) {
      void this.audit.log({
        userId: autor.sub, action: 'SITE_PUBLICADO', resource: 'site_content', resourceId: versao.id,
        metadata: { versao: versao.numero, secoes: versao.chaves },
      });
    }
    return versao;
  }

  async listarVersoes(): Promise<Omit<SiteContentVersion, 'conteudo'>[]> {
    return this.versoesRepo.find({
      select: { id: true, numero: true, chaves: true, autorId: true, autorNome: true, createdAt: true },
      order: { numero: 'DESC' },
      take: 100,
    });
  }

  /**
   * Restaurar = trazer a foto da versão de volta como RASCUNHO. Nada vai ao ar
   * sem "Publicar" — dá para revisar a diferença antes. Seção que não existia
   * naquela versão volta ao padrão.
   */
  async restaurarVersao(id: string, autor: Autor): Promise<{ secoesAlteradas: string[] }> {
    const versao = await this.versoesRepo.findOne({ where: { id } });
    if (!versao) throw new NotFoundException('Versão não encontrada.');
    const linhas = await this.repo.find();
    const porChave = new Map(linhas.map((l) => [l.chave, l]));
    const alteradas: string[] = [];
    const agora = new Date();

    for (const secao of SECOES) {
      const alvo = this.publicadoOuPadrao(secao.chave, versao.conteudo[secao.chave]);
      const atual = porChave.get(secao.chave);
      const noAr = this.publicadoOuPadrao(secao.chave, atual?.publicado);
      const rascunho = igual(alvo, noAr) ? null : alvo;
      if (!rascunho && !atual?.rascunho) continue;
      if (rascunho) alteradas.push(secao.chave);
      await this.repo.save(this.repo.create({
        ...(atual ?? { chave: secao.chave }),
        rascunho,
        rascunhoAtualizadoEm: rascunho ? agora : null,
        rascunhoAtualizadoPor: rascunho ? (autor.email ?? null) : null,
      }));
    }
    void this.audit.log({
      userId: autor.sub, action: 'SITE_VERSAO_RESTAURADA', resource: 'site_content_versions', resourceId: id,
      metadata: { versao: versao.numero, secoes: alteradas },
    });
    return { secoesAlteradas: alteradas };
  }

  /** O que o site público recebe: só PUBLICADO (nunca rascunho), mais redes e contatos da Matriz. */
  async conteudoPublico() {
    const linhas = await this.repo.find({ where: { chave: In(SECOES.map((s) => s.chave)) } });
    const porChave = new Map(linhas.map((l) => [l.chave, l.publicado]));
    const conteudo: Record<string, Record<string, unknown>> = {};
    for (const s of SECOES) conteudo[s.chave] = this.publicadoOuPadrao(s.chave, porChave.get(s.chave));

    // Mesma fonte da tela "Sobre" do app (linha da Matriz, tenant NULL):
    // configurou a rede uma vez, aparece no app e no site.
    const [redes, perfil] = await Promise.all([this.company.resolveSocialLinks(null), this.company.resolveProfile(null)]);
    return {
      conteudo,
      redesSociais: redes.map((r) => ({ rede: r.rede, url: r.url })),
      contato: {
        telefone: perfil?.contatoTelefone ?? null,
        whatsapp: perfil?.contatoWhatsapp ?? null,
        email: perfil?.contatoEmail ?? null,
      },
    };
  }
}
