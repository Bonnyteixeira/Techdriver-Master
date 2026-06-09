import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Setting)
    private readonly settingsRepository: Repository<Setting>,
  ) {}

  async findAll(tenantId: string): Promise<Record<string, string>> {
    const rows = await this.settingsRepository.find({ where: { tenantId } });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async upsertMany(tenantId: string, updates: Record<string, string>): Promise<Record<string, string>> {
    for (const [key, value] of Object.entries(updates)) {
      const existing = await this.settingsRepository.findOne({ where: { tenantId, key } });
      if (existing) {
        await this.settingsRepository.update(existing.id, { value });
      } else {
        await this.settingsRepository.save(this.settingsRepository.create({ tenantId, key, value }));
      }
    }
    return this.findAll(tenantId);
  }
}
