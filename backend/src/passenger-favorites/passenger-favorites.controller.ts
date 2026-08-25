import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PassengerFavoritesService } from './passenger-favorites.service';
import { CreateFavoritePlaceDto } from './dto/create-favorite-place.dto';
import { UpdateFavoritePlaceDto } from './dto/update-favorite-place.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Casa/Trabalho/Favoritos na tela de Solicitar Corrida — self-service,
// mesmo prefixo `passengers/me` já usado por payment-methods/profile.
@ApiTags('Passageiros — Favoritos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me/favorite-places')
export class PassengerFavoritesController {
  constructor(private readonly svc: PassengerFavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar os próprios favoritos — GET /passengers/me/favorite-places' })
  async list(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.list(user.sub);
    return { success: true, data };
  }

  @Post()
  @ApiOperation({ summary: 'Cadastrar/atualizar um favorito — POST /passengers/me/favorite-places' })
  async create(@CurrentUser() user: { sub: string }, @Body() dto: CreateFavoritePlaceDto) {
    const data = await this.svc.create(user.sub, dto);
    return { success: true, data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar um favorito — PATCH /passengers/me/favorite-places/:id' })
  async update(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFavoritePlaceDto) {
    const data = await this.svc.update(user.sub, id, dto);
    return { success: true, data };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir um favorito — DELETE /passengers/me/favorite-places/:id' })
  async remove(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.remove(user.sub, id);
    return { success: true };
  }

  @Patch(':id/usar')
  @ApiOperation({ summary: 'Registra o uso do favorito (incrementa contador e marca última utilização) — PATCH /passengers/me/favorite-places/:id/usar' })
  async usar(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.registrarUso(user.sub, id);
    return { success: true, data };
  }
}
