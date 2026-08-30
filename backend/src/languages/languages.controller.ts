import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { LanguagesService } from './languages.service';
import { CreateLanguageDto, UpdateLanguageDto } from './dto/language.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { Role } from '../roles/roles.enum';

// Catálogo de idiomas da plataforma — não é tenant-scoped (é decisão de
// produto da Matriz, não de franquia individual), diferente do resto do
// sistema. Ver comentário completo em entities/app-language.entity.ts.
@ApiTags('Idiomas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('languages')
export class LanguagesController {
  constructor(private readonly svc: LanguagesService) {}

  // Qualquer usuário autenticado (qualquer papel) — é a lista de seleção
  // consumida pelo app mobile, não uma tela administrativa.
  @Get('active')
  @AllowAnyAuthenticated() // lista de seleção consumida pelo app mobile (ver comentário acima)
  @ApiOperation({ summary: 'Idiomas ativos disponíveis para o usuário escolher' })
  async listActive() {
    const data = await this.svc.listActive();
    return { success: true, data };
  }

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Todos os idiomas cadastrados (inclusive inativos) — administração' })
  async listAll() {
    const data = await this.svc.listAll();
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Cadastrar novo idioma na plataforma' })
  async create(@Body() dto: CreateLanguageDto) {
    const data = await this.svc.create(dto);
    return { success: true, message: 'Idioma cadastrado', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Editar/ativar/desativar/definir como padrão um idioma' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLanguageDto) {
    const data = await this.svc.update(id, dto);
    return { success: true, message: 'Idioma atualizado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Remover idioma da plataforma' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.svc.remove(id);
    return { success: true, message: 'Idioma removido' };
  }
}
