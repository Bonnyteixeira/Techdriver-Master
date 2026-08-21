import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SecurityService } from './security.service';
import { TriggerPanicDto, UpdatePanicLocationDto, CreateOccurrenceSelfDto, EmergencyContactDto, UpdateEmergencyContactDto } from './dto/sos-driver.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Central SOS — app motorista. Tudo self-service, resolvido pelo JWT
// (SecurityService.resolveMotorista) — nunca aceita tenantId/motoristaId do
// corpo da requisição, ao contrário da rota administrativa em
// security.controller.ts (Simular Acionamento, usada pela Central Operacional).
@ApiTags('Central SOS — App Motorista')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me')
export class SecurityDriverController {
  constructor(private readonly svc: SecurityService) {}

  @Post('panic')
  @ApiOperation({ summary: 'Aciona o SOS — captura localização, vincula corrida ativa e notifica a Central em tempo real' })
  async triggerPanic(@Body() dto: TriggerPanicDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.triggerPanicSelf(userId, dto.lat, dto.lng, dto.observacoes);
    return { success: true, message: 'SOS acionado. A Central Operacional foi notificada.', data };
  }

  @Patch('panic/:id/location')
  @ApiOperation({ summary: 'Atualiza a localização de um SOS ativo (chamado em loop enquanto durar a emergência)' })
  async updateLocation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePanicLocationDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updatePanicLocation(userId, id, dto.lat, dto.lng);
    return { success: true, data };
  }

  @Get('panic/active')
  @ApiOperation({ summary: 'SOS ativo/reconhecido do motorista logado, se houver' })
  async active(@CurrentUser('sub') userId: string) {
    const data = await this.svc.myActivePanic(userId);
    return { success: true, data };
  }

  @Get('panic/history')
  @ApiOperation({ summary: 'Histórico de acionamentos SOS do motorista logado' })
  async history(@CurrentUser('sub') userId: string) {
    const data = await this.svc.myPanicHistory(userId);
    return { success: true, data };
  }

  @Get('sos-config')
  @ApiOperation({ summary: 'Telefone/WhatsApp da Central e limite de contatos de emergência (definidos no Painel Master)' })
  async sosConfig(@CurrentUser('sub') userId: string) {
    const data = await this.svc.getSosConfigForDriver(userId);
    return { success: true, data };
  }

  @Get('occurrences')
  @ApiOperation({ summary: 'Ocorrências registradas pelo motorista logado' })
  async myOccurrences(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listMyOccurrences(userId);
    return { success: true, data };
  }

  @Post('occurrences')
  @ApiOperation({ summary: 'Registra uma ocorrência — vincula automaticamente a corrida ativa, se houver' })
  async createOccurrence(@Body() dto: CreateOccurrenceSelfDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createOccurrenceSelf(userId, {
      tipo: dto.tipo,
      descricao: dto.descricao,
      lat: dto.lat,
      lng: dto.lng,
      anexos: { fotos: dto.fotos ?? [], audios: dto.audios ?? [], videos: dto.videos ?? [] },
    });
    return { success: true, message: `Ocorrência ${data.numero} registrada`, data };
  }

  @Get('emergency-contacts')
  @ApiOperation({ summary: 'Contatos de emergência do motorista logado' })
  async listContacts(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listContacts(userId);
    return { success: true, data };
  }

  @Post('emergency-contacts')
  @ApiOperation({ summary: 'Cadastra um contato de emergência — respeita o limite definido pelo Painel Master' })
  async createContact(@Body() dto: EmergencyContactDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createContact(userId, dto);
    return { success: true, message: 'Contato adicionado', data };
  }

  @Patch('emergency-contacts/:id')
  @ApiOperation({ summary: 'Edita um contato de emergência próprio' })
  async updateContact(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmergencyContactDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.updateContact(userId, id, dto);
    return { success: true, message: 'Contato atualizado', data };
  }

  @Delete('emergency-contacts/:id')
  @ApiOperation({ summary: 'Remove um contato de emergência próprio' })
  async removeContact(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    await this.svc.removeContact(userId, id);
    return { success: true, message: 'Contato removido' };
  }

  @Get('security-tips')
  @ApiOperation({ summary: 'Central de Segurança educativa — conteúdo do Painel Master' })
  async securityTips(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listTipsForDriver(userId);
    return { success: true, data };
  }
}
