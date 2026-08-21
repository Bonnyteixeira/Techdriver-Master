import { Controller, Get, Post, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SupportService } from './support.service';
import { CreateComplaintDto, AddComplaintMessageDto } from './dto/create-complaint.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// "Fazer uma Reclamação" — app motorista. Self-service sobre o motor de
// tickets já existente (support_tickets) — ver support.service.ts pra
// documentação completa da reutilização. Nunca aceita tenantId/motoristaId
// do corpo da requisição, sempre resolvido pelo JWT.
@ApiTags('Reclamações — App Motorista')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me')
export class SupportDriverController {
  constructor(private readonly svc: SupportService) {}

  @Get('complaint-categories')
  @ApiOperation({ summary: 'Categorias de reclamação disponíveis (rede + próprio tenant)' })
  async categories(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listComplaintCategoriesForDriver(userId);
    return { success: true, data };
  }

  @Get('complaints')
  @ApiOperation({ summary: 'Minhas reclamações' })
  async myComplaints(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listMyComplaints(userId);
    return { success: true, data };
  }

  @Post('complaints')
  @ApiOperation({ summary: 'Registrar uma reclamação — gera protocolo único e notifica a Central' })
  async create(@Body() dto: CreateComplaintDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createComplaintSelf(userId, dto);
    return { success: true, message: `Reclamação registrada — protocolo ${data.protocolo}`, data };
  }

  @Get('complaints/:id')
  @ApiOperation({ summary: 'Detalhe da reclamação — inclui timeline de mensagens (nunca internas)' })
  async detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.getMyComplaint(userId, id);
    return { success: true, data };
  }

  @Post('complaints/:id/messages')
  @ApiOperation({ summary: 'Complementar informações — só enquanto a reclamação não está encerrada' })
  async addMessage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddComplaintMessageDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.addMyComplaintMessage(userId, id, dto);
    return { success: true, data };
  }
}
