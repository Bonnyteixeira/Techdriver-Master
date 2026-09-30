import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PublicLocationsService } from './public-locations.service';

// Controller PÚBLICO (sem guards) — consumido pela tela de Localização do
// onboarding, antes de qualquer login (passageiro ou motorista).
@ApiTags('Localização Pública (app mobile)')
@Controller('public')
@ContextoRlsDaRota('rede', 'catálogo público das franquias ATIVAS')
export class PublicLocationsController {
  constructor(private readonly svc: PublicLocationsService) {}

  @Get('franchise-locations')
  @ApiOperation({ summary: 'Países/estados/cidades com franquia ATIVO — única fonte da tela de Localização' })
  async franchiseLocations() {
    const data = await this.svc.listActiveLocations();
    return { success: true, data };
  }
}
