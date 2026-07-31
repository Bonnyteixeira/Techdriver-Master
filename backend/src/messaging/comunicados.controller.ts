import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ComunicadosService } from './comunicados.service';
import { CreateComunicadoDto } from './dto/comunicado.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES } from '../roles/roles.enum';

// Sem @RequireModule de propósito — "Comunicação" não é um módulo do wizard
// de franquia; controle de acesso real fica no @UseGuards(JwtAuthGuard,
// RolesGuard) padrão (qualquer usuário autenticado do tenant já pode ver/
// publicar comunicados internos, mesmo espírito do chat real do módulo).
@ApiTags('Central de Comunicação — Comunicados')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('comunicados')
export class ComunicadosController {
  constructor(private readonly svc: ComunicadosService) {}

  @Get()
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }) {
    const data = await this.svc.list(user.tenantId ?? null);
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'rede', required: false, description: 'true para publicar como comunicado de rede (só Matriz)' })
  async create(@Body() dto: CreateComunicadoDto, @CurrentUser() user: { role: string; tenantId?: string | null; sub?: string }, @Query('rede') rede?: string) {
    // Só Matriz pode publicar comunicado de rede (tenantId nulo) — franquia
    // sempre publica no próprio tenant, mesmo se tentar forçar `rede=true`.
    const tenantId = rede === 'true' && ADMIN_ROLES.includes(user.role as any) ? null : (user.tenantId ?? null);
    const data = await this.svc.create(tenantId, dto, user);
    return { success: true, message: 'Comunicado publicado', data };
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { sub?: string }) {
    await this.svc.remove(id, user);
    return { success: true, message: 'Comunicado removido' };
  }
}
