import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { HelpContentService } from './help-content.service';
import { CreateHelpContentDto } from './dto/create-help-content.dto';
import { UpdateHelpContentDto } from './dto/update-help-content.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { HelpContentStatus } from './entities/help-content.entity';

// TGHS — TechDriver Global Help System. Leitura liberada a qualquer usuário
// autenticado (franquias só visualizam); escrita restrita à Matriz
// (MASTER_ADMIN/SUPER_ADMIN) — regra de negócio explícita do TGHS: nenhuma
// franquia pode criar/editar/(des)ativar conteúdo de ajuda.
@ApiTags('Help Content (TGHS)')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('help-content')
export class HelpContentController {
  constructor(private readonly svc: HelpContentService) {}

  @Get()
  @AllowAnyAuthenticated() // TGHS: leitura liberada a qualquer autenticado (ver comentário da classe)
  @ApiOperation({ summary: 'Listar/pesquisar conteúdos de ajuda' })
  @ApiQuery({ name: 'modulo', required: false })
  @ApiQuery({ name: 'subpagina', required: false })
  @ApiQuery({ name: 'campo', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async findAll(
    @Query('modulo') modulo?: string,
    @Query('subpagina') subpagina?: string,
    @Query('campo') campo?: string,
    @Query('status') status?: HelpContentStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const data = await this.svc.findAll({
      modulo,
      subpagina,
      campo,
      status,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
    return { success: true, data };
  }

  @Get(':id')
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Buscar conteúdo de ajuda por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.findOne(id);
    return { success: true, data };
  }

  @Get(':id/versions')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Histórico de versões (usuário, data, conteúdo anterior/novo)' })
  async versions(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.findVersions(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Cadastrar conteúdo de ajuda (somente Matriz)' })
  async create(@Body() dto: CreateHelpContentDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.create(dto, userId);
    return { success: true, message: 'Conteúdo de ajuda criado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Editar conteúdo de ajuda (somente Matriz) — versiona a alteração' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHelpContentDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.update(id, dto, userId);
    return { success: true, message: 'Conteúdo de ajuda atualizado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Reativar conteúdo de ajuda (somente Matriz)' })
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.setStatus(id, 'ATIVO', userId);
    return { success: true, message: 'Conteúdo reativado', data };
  }

  @Patch(':id/deactivate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Desativar conteúdo de ajuda — exclusão é sempre lógica, nunca física (somente Matriz)' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.setStatus(id, 'INATIVO', userId);
    return { success: true, message: 'Conteúdo desativado', data };
  }
}
