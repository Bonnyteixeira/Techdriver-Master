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
    return this.repo.save(this.repo.create({ ...dto, ativo: true }));
  }

  async update(id: string, dto: UpdateLanguageDto): Promise<AppLanguage> {
    const atual = await this.repo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Idioma não encontrado');
    // Só um idioma "padrão" por vez — vira o fallback de BR-LANG-009.
    if (dto.padrao) await this.repo.update({ padrao: true }, { padrao: false });
    await this.repo.update(id, dto);
    return this.repo.findOne({ where: { id } }) as Promise<AppLanguage>;
  }

  async remove(id: string): Promise<void> {
    const atual = await this.repo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Idioma não encontrado');
    if (atual.padrao) throw new BadRequestException('Não é possível remover o idioma padrão da plataforma — defina outro como padrão antes.');
    await this.repo.delete(id);
  }
}
