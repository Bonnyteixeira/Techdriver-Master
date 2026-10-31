import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { SiteContentService } from './site-content.service';
import { SiteMediaService } from './site-media.service';
import { SiteLeadsService } from './site-leads.service';
import { CriarSiteLeadDto } from './dto/criar-site-lead.dto';

// Controller PÚBLICO (sem guards) — consumido pelo site institucional, que é
// aberto a qualquer visitante. Só expõe conteúdo PUBLICADO (nunca rascunho),
// as redes/contatos da Matriz e as imagens da biblioteca; e recebe os
// formulários, com limite por IP.
@ApiTags('Site Institucional — Público')
@Controller('public')
@ContextoRlsDaRota('rede', 'conteúdo público do site institucional da Matriz')
export class SiteContentPublicController {
  constructor(
    private readonly conteudo: SiteContentService,
    private readonly midia: SiteMediaService,
    private readonly leads: SiteLeadsService,
  ) {}

  @Get('site-content')
  @ApiOperation({ summary: 'Conteúdo publicado de todas as seções + redes sociais e contatos da Matriz' })
  async conteudoPublico() {
    return { success: true, data: await this.conteudo.conteudoPublico() };
  }

  @Get('site-media/:id')
  @ApiOperation({ summary: 'Imagem da biblioteca de mídia do site (cache longo: o id é imutável)' })
  async imagem(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const arquivo = await this.midia.arquivo(id);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (arquivo.redirect) return res.redirect(302, arquivo.redirect);
    res.type(arquivo.mime).send(arquivo.buffer);
  }

  @Post('site-leads')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Recebe o envio dos formulários de contato e de franquia do site' })
  async receberLead(@Body() dto: CriarSiteLeadDto) {
    await this.leads.receber(dto);
    return { success: true, message: 'Recebemos seu contato. Em breve falaremos com você.' };
  }
}
