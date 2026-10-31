import { Body, Controller, Delete, Get, Put, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserAvatarService } from './user-avatar.service';
import { EnviarAvatarDto } from './dto/enviar-avatar.dto';

// Foto de perfil do usuário logado — self-service, qualquer papel autenticado
// (mesmo raciocínio de PATCH /users/me/theme). Controller à parte de
// UsersController: 'me/avatar' tem dois segmentos e não colide com ':id'.
// A imagem NÃO é pública: o painel busca com o Bearer e exibe como blob.
@ApiTags('Users')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users/me/avatar')
export class UserAvatarController {
  constructor(private readonly avatarService: UserAvatarService) {}

  @Get()
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Foto de perfil do usuário logado (bytes da imagem)' })
  async ver(@CurrentUser('sub') userId: string, @Res() res: Response) {
    const arquivo = await this.avatarService.arquivo(userId);
    // Privada e trocável: o painel fura o cache por ?v=<avatarAtualizadoEm>.
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (arquivo.redirect) return res.redirect(302, arquivo.redirect);
    res.type(arquivo.mime).send(arquivo.buffer);
  }

  @Put()
  @AllowAnyAuthenticated()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Envia/troca a foto de perfil do usuário logado' })
  async enviar(@CurrentUser('sub') userId: string, @Body() dto: EnviarAvatarDto) {
    const data = await this.avatarService.definir(userId, dto.dataUrl, dto.nome);
    return { success: true, message: 'Foto de perfil atualizada', data };
  }

  @Delete()
  @AllowAnyAuthenticated()
  @ApiOperation({ summary: 'Remove a foto de perfil do usuário logado' })
  async remover(@CurrentUser('sub') userId: string) {
    const data = await this.avatarService.remover(userId);
    return { success: true, message: 'Foto de perfil removida', data };
  }
}
