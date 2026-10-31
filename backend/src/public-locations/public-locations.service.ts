import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';

// Slug fixo do tenant Matriz criado em database/seeds/run-seeds.ts.
const HOLDING_SLUG = 'techdriver-holding';

export interface FranchiseLocation {
  pais: string;
  estado: string;
  cidade: string;
  tenantId: string;
  tenantName: string;
}

@Injectable()
export class PublicLocationsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // Única fonte da tela de Localização (onboarding do app): nenhuma lista de
  // país/estado/cidade fixa em lugar nenhum — tudo deriva de franquias
  // realmente ATIVO. A tabela `cities` (backend/src/cities) tem semântica mais
  // rica (status por cidade, independente do tenant) mas está vazia — nenhum
  // fluxo do Master a popula hoje; `Tenant.city/state/country` é a fonte real
  // e populada (preenchida pelo wizard de implantação de franquia).
  async listActiveLocations(): Promise<FranchiseLocation[]> {
    const tenants = await this.dataSource.getRepository(Tenant).find({
      where: { status: TenantStatus.ATIVO },
      order: { createdAt: 'ASC' },
    });

    // Duas franquias ATIVO na mesma cidade/estado/país é uma situação de dados
    // que não deveria existir operacionalmente, mas pode acontecer em bases
    // reais (migração, teste, erro de cadastro) — resolve determinística e
    // silenciosamente pra franquia mais antiga daquela cidade, mesmo critério
    // já usado em DriverRegistrationService.getDefaultTenant().
    const byLocation = new Map<string, FranchiseLocation>();
    for (const t of tenants) {
      // A Holding é a Matriz (tenant criado pelo seed, ATIVO e com o endereço
      // da sede em city/state) — não é uma cidade de operação. Sem isto o app
      // oferecia "São Paulo" como cidade franqueada sem franquia nenhuma lá.
      if (t.slug === HOLDING_SLUG) continue;
      if (!t.city?.trim() || !t.state?.trim()) continue;
      // country tem default 'BR' na entidade, mas linhas antigas/importadas
      // podem ter NULL — normaliza aqui pra não gerar uma chave "null|SP|..."
      // nem um `pais: null` que quebraria o agrupamento por país no app.
      const pais = t.country?.trim() || 'BR';
      const key = `${pais}|${t.state}|${t.city}`.toLowerCase();
      if (!byLocation.has(key)) {
        byLocation.set(key, { pais, estado: t.state, cidade: t.city, tenantId: t.id, tenantName: t.name });
      }
    }

    return Array.from(byLocation.values()).sort((a, b) => a.estado.localeCompare(b.estado) || a.cidade.localeCompare(b.cidade));
  }
}
