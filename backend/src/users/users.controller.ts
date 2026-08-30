import { BadRequestException, Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { LanguagesService } from '../languages/languages.service';
import { UpdateMyLanguageDto } from '../languages/dto/language.dto';
import { UpdateMyThemeDto } from './dto/update-my-theme.dto';
import { UpdateMyNotificationPreferencesDto } from './dto/update-my-notification-preferences.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Users')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly languagesService: LanguagesService,
  ) {}

  // Self-service — qualquer papel autenticado pode trocar o próprio idioma
  // (Central de Idiomas, app mobile). Sem @Roles: nada restringe além de
  // estar logado. Precisa vir antes de qualquer rota ':id' de um único
  // segmento, mas como é 'me/language' (dois segmentos) não colide com
  // @Patch(':id') abaixo de qualquer forma — mesmo raciocínio já documentado
  // em outros controllers deste projeto.
  @Patch('me/language')
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Define o idioma de interface do usuário logado' })
  async updateMyLanguage(@CurrentUser('sub') userId: string, @Body() dto: UpdateMyLanguageDto) {
    const ativos = await this.languagesService.listActive();
    if (!ativos.some((l) => l.codigo === dto.language)) {
      throw new BadRequestException(`Idioma "${dto.language}" não está disponível na plataforma.`);
    }
    const data = await this.usersService.updatePreferredLanguage(userId, dto.language);
    return { success: true, message: 'Idioma atualizado', data };
  }

  // Self-service — qualquer papel autenticado pode trocar o próprio tema
  // (Central de Aparência, app mobile). Mesmo raciocínio de rota do endpoint
  // acima: 'me/theme' tem dois segmentos, não colide com @Patch(':id').
  @Patch('me/theme')
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Define o tema visual do app do usuário logado' })
  async updateMyTheme(@CurrentUser('sub') userId: string, @Body() dto: UpdateMyThemeDto) {
    const data = await this.usersService.updatePreferredTheme(userId, dto.theme);
    return { success: true, message: 'Tema atualizado', data };
  }

  // Self-service — Central de Som de Notificação (app mobile). Mesmo
  // raciocínio de rota das duas acima: 'me/notification-preferences' não
  // colide com @Patch(':id').
  @Patch('me/notification-preferences')
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Define som, volume e vibração dos alertas do usuário logado' })
  async updateMyNotificationPreferences(@CurrentUser('sub') userId: string, @Body() dto: UpdateMyNotificationPreferencesDto) {
    const data = await this.usersService.updateNotificationPreferences(userId, dto);
    return { success: true, message: 'Preferências de notificação atualizadas', data };
  }

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Listar usuários' })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('role') role?: Role,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.usersService.findAll(tenantId, role, +page, +limit);
    return { success: true, ...result };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
  @ApiOperation({ summary: 'Buscar usuário por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.usersService.findOne(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Criar usuário' })
  async create(@Body() dto: CreateUserDto, @CurrentUser() ator: { sub?: string; role?: Role; tenantId?: string | null }, @Ip() ip?: string) {
    const data = await this.usersService.create(dto, { ...ator, ip });
    return { success: true, message: 'Usuário criado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar usuário' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() ator: { sub?: string; role?: Role; tenantId?: string | null }, @Ip() ip?: string) {
    const data = await this.usersService.update(id, dto, { ...ator, ip });
    return { success: true, message: 'Usuário atualizado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Remover usuário (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() ator: { sub?: string; role?: Role; tenantId?: string | null }, @Ip() ip?: string) {
    await this.usersService.softDelete(id, { ...ator, ip });
    return { success: true, message: 'Usuário removido com sucesso' };
  }
}
