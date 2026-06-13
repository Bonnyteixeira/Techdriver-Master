import { Controller, Get, Put, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { WebsiteContentService } from './website-content.service';
import { UpsertContentDto } from './dto/upsert-content.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Website CMS')
@Controller('website-content')
export class WebsiteContentController {
  constructor(private readonly service: WebsiteContentService) {}

  /* ── Públicos — o site institucional pode consumir ── */

  @Get()
  @ApiOperation({ summary: 'Listar todo o conteúdo do site (público)' })
  async findAll() {
    const data = await this.service.findAll();
    return { success: true, data };
  }

  @Get(':section')
  @ApiOperation({ summary: 'Buscar conteúdo de uma seção (público)' })
  async findOne(@Param('section') section: string) {
    const data = await this.service.findOne(section);
    return { success: true, data };
  }

  /* ── Protegidos — apenas MASTER_ADMIN ── */

  @Put(':section')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.MASTER_ADMIN)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Criar ou atualizar conteúdo de uma seção (MASTER_ADMIN)' })
  async upsert(@Param('section') section: string, @Body() dto: UpsertContentDto) {
    const data = await this.service.upsert(section, dto.content);
    return { success: true, message: 'Conteúdo salvo com sucesso', data };
  }

  @Delete(':section')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.MASTER_ADMIN)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Remover conteúdo de uma seção (MASTER_ADMIN)' })
  async remove(@Param('section') section: string) {
    await this.service.remove(section);
    return { success: true, message: `Seção "${section}" removida` };
  }
}
