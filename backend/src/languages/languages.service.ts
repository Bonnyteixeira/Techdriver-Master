import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppLanguage } from './entities/app-language.entity';
import { CreateLanguageDto, UpdateLanguageDto } from './dto/language.dto';

@Injectable()
export class LanguagesService {
  constructor(
    @InjectRepository(AppLanguage) private readonly repo: Repository<AppLanguage>,
  ) {}

  async listAll(): Promise<AppLanguage[]> {
    return this.repo.find({ order: { ordem: 'ASC' } });
  }

  // BR-LANG-006/007: única fonte que o app mobile consulta — idiomas
  // inativos somem da lista de seleção sem precisar de update no app.
  async listActive(): Promise<AppLanguage[]> {
    return this.repo.find({ where: { ativo: true }, order: { ordem: 'ASC' } });
  }

  async getDefault(): Promise<AppLanguage | null> {
    return (await this.repo.findOne({ where: { padrao: true } }))
      ?? (await this.repo.findOne({ where: { ativo: true }, order: { ordem: 'ASC' } }));
  }

  async create(dto: CreateLanguageDto): Promise<AppLanguage> {
    const existente = await this.repo.findOne({ where: { codigo: dto.codigo } });
    if (existente) throw new BadRequestException(`Já existe um idioma com o código "${dto.codigo}".`);
    try {
      return await this.repo.save(this.repo.create({ ...dto, ativo: true }));
    } catch (err) {
      // Mesma classe de achado do update() de padrão: checagem
      // check-then-act — 2 cadastros concorrentes do mesmo código passavam os
      // dois pela checagem acima antes de qualquer um salvar. A unique
      // constraint real (app_languages_codigo_key) já impedia a duplicata,
      // mas sem este catch o perdedor da corrida recebia um 500 genérico em
      // vez do mesmo 400 de negócio que o outro caminho já dá.
      if ((err as { code?: string })?.code === '23505') {
        throw new BadRequestException(`Já existe um idioma com o código "${dto.codigo}".`);
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateLanguageDto): Promise<AppLanguage> {
    const atual = await this.repo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Idioma não encontrado');
    // Só um idioma "padrão" por vez — vira o fallback de BR-LANG-009. As duas
    // escritas (zera os outros + seta este) precisam ser atômicas: ver
    // applyDefaultChangeAtomic.
    if (dto.padrao) {
      await this.applyDefaultChangeAtomic(id, dto);
    } else {
      await this.repo.update(id, dto);
    }
    return this.repo.findOne({ where: { id } }) as Promise<AppLanguage>;
  }

  // Achado real de concorrência (Auditoria Enterprise Platinum): "zera todos
  // os padrao=true" + "seta este" como 2 UPDATEs separados deixava 2 trocas
  // de padrão simultâneas terminarem com 2 linhas padrao=true. O índice único
  // parcial ux_app_languages_single_default (migration
  // AddAppLanguagesSingleDefaultIndex) é a garantia de verdade do invariante
  // — mas rodar as 2 escritas numa transação com retry-otimista em 23505
  // (1ª versão deste fix) ainda deixava rajadas reais (8 trocas concorrentes)
  // esgotarem as tentativas e devolverem 500: todas as retries de uma rajada
  // disparam quase juntas e voltam a colidir entre si. Advisory lock serializa
  // de verdade a operação (só uma transação por vez muda o idioma padrão,
  // as outras esperam a vez em vez de colidir e tentar de novo) — reproduzido
  // ao vivo: 8 PATCH concorrentes, 8x 200, exatamente 1 idioma padrão.
  private async applyDefaultChangeAtomic(id: string, dto: UpdateLanguageDto): Promise<void> {
    await this.repo.manager.transaction(async (mgr) => {
      await mgr.query("SELECT pg_advisory_xact_lock(hashtext('app_languages_default')::bigint)");
      await mgr.update(AppLanguage, { padrao: true }, { padrao: false });
      await mgr.update(AppLanguage, id, dto);
    });
  }

  async remove(id: string): Promise<void> {
    const atual = await this.repo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Idioma não encontrado');
    if (atual.padrao) throw new BadRequestException('Não é possível remover o idioma padrão da plataforma — defina outro como padrão antes.');
    await this.repo.delete(id);
  }
}
