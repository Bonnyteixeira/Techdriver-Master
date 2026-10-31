import { Body, Controller, Delete, Get, Param, ParseEnumPipe, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES } from '../roles/roles.enum';
import { SiteContentService, Autor } from './site-content.service';
import { SiteMediaService } from './site-media.service';
import { SiteLeadsService } from './site-leads.service';
import { AtualizarSiteLeadDto, EnviarMidiaDto, PublicarDto, SalvarRascunhoDto } from './dto/site-content.dto';
import { SiteLeadStatus, SiteLeadTipo } from './entities/site-lead.entity';

// Painel Master › Site Institucional. Exclusivo da Matriz (MASTER_ROLES): o
// site é um só para a rede; franquia não edita (mesma régua de app_versions).
@ApiTags('Site Institucional — Admin')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...MASTER_ROLES)
@Controller('site-content')
export class SiteContentController {
  constructor(
    private readonly conteudo: SiteContentService,
    private readonly midia: SiteMediaService,
    private readonly leads: SiteLeadsService,
  ) {}

  /* ─── Conteúdo ────────────────────────────────────────────────────────── */

  @Get('schema')
  @ApiOperation({ summary: 'Páginas, seções, campos e padrões — o Painel monta os formulários a partir disto' })
  schema() {
    return { success: true, data: this.conteudo.schema() };
  }

  @Get()
  @ApiOperation({ summary: 'Estado de todas as seções (conteúdo em edição, publicado, se há rascunho)' })
  async listar() {
    return { success: true, data: await this.conteudo.listar() };
  }

  @Put('secoes/:chave')
  @ApiOperation({ summary: 'Salva o rascunho de uma seção (não muda o site até publicar)' })
  async salvar(@Param('chave') chave: string, @Body() dto: SalvarRascunhoDto, @CurrentUser() user: Autor) {
    return { success: true, data: await this.conteudo.salvarRascunho(chave, dto.conteudo, user) };
  }

  @Delete('secoes/:chave/rascunho')
  @ApiOperation({ summary: 'Descarta o rascunho de uma seção' })
  async descartar(@Param('chave') chave: string) {
    await this.conteudo.descartarRascunho(chave);
    return { success: true, message: 'Rascunho descartado.' };
  }

  @Post('publicar')
  @ApiOperation({ summary: 'Publica os rascunhos (todos ou os informados) e grava uma nova versão' })
  async publicar(@Body() dto: PublicarDto, @CurrentUser() user: Autor) {
    const versao = await this.conteudo.publicar(dto.chaves, user);
    return {
      success: true,
      data: versao ? { id: versao.id, numero: versao.numero, chaves: versao.chaves } : null,
      message: versao ? `Versão ${versao.numero} publicada.` : 'Nada para publicar.',
    };
  }

  @Get('versoes')
  async versoes() {
    return { success: true, data: await this.conteudo.listarVersoes() };
  }

  @Post('versoes/:id/restaurar')
  @ApiOperation({ summary: 'Traz uma versão de volta como rascunho (publicar depois)' })
  async restaurar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: Autor) {
    return { success: true, data: await this.conteudo.restaurarVersao(id, user) };
  }

  /* ─── Biblioteca de Mídia ─────────────────────────────────────────────── */

  @Get('midia')
  async listarMidia() {
    return { success: true, data: await this.midia.listar() };
  }

  @Post('midia')
  @ApiOperation({ summary: 'Envia uma imagem (JPG/PNG/WEBP até 5 MB)' })
  async enviarMidia(@Body() dto: EnviarMidiaDto, @CurrentUser() user: Autor) {
    return { success: true, data: await this.midia.enviar(dto.dataUrl, dto.nome, user.email) };
  }

  @Delete('midia/:id')
  @ApiOperation({ summary: 'Apaga uma imagem (recusado se alguma seção ainda usa)' })
  async removerMidia(@Param('id', ParseUUIDPipe) id: string) {
    await this.midia.remover(id);
    return { success: true, message: 'Imagem apagada.' };
  }

  /* ─── Leads ───────────────────────────────────────────────────────────── */

  @Get('leads')
  @ApiQuery({ name: 'tipo', required: false, enum: SiteLeadTipo })
  @ApiQuery({ name: 'status', required: false, enum: SiteLeadStatus })
  async listarLeads(
    @Query('tipo', new ParseEnumPipe(SiteLeadTipo, { optional: true })) tipo?: SiteLeadTipo,
    @Query('status', new ParseEnumPipe(SiteLeadStatus, { optional: true })) status?: SiteLeadStatus,
  ) {
    return { success: true, data: await this.leads.listar({ tipo, status }) };
  }

  @Get('leads/resumo')
  async resumoLeads() {
    return { success: true, data: await this.leads.resumo() };
  }

  @Patch('leads/:id')
  async atualizarLead(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AtualizarSiteLeadDto, @CurrentUser() user: Autor) {
    return { success: true, data: await this.leads.atualizar(id, dto, user.sub) };
  }

  @Delete('leads/:id')
  @ApiOperation({ summary: 'Exclui o lead definitivamente (pedido do titular — LGPD)' })
  async removerLead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: Autor) {
    await this.leads.remover(id, user.sub);
    return { success: true, message: 'Lead excluído.' };
  }
}
