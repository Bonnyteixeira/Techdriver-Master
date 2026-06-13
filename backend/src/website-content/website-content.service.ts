import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebsiteContent } from './website-content.entity';

@Injectable()
export class WebsiteContentService {
  constructor(
    @InjectRepository(WebsiteContent)
    private readonly repo: Repository<WebsiteContent>,
  ) {}

  findAll(): Promise<WebsiteContent[]> {
    return this.repo.find({ order: { section: 'ASC' } });
  }

  async findOne(section: string): Promise<WebsiteContent> {
    const record = await this.repo.findOne({ where: { section } });
    if (!record) throw new NotFoundException(`Seção "${section}" não encontrada`);
    return record;
  }

  async upsert(section: string, content: Record<string, any>): Promise<WebsiteContent> {
    const existing = await this.repo.findOne({ where: { section } });
    if (existing) {
      existing.content = content;
      return this.repo.save(existing);
    }
    return this.repo.save(this.repo.create({ section, content }));
  }

  async remove(section: string): Promise<void> {
    const record = await this.findOne(section);
    await this.repo.remove(record);
  }
}
