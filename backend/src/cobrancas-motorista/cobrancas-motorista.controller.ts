import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { CobrancasMotoristaService } from './cobrancas-motorista.service';
import { erroDeGatewayParaHttp } from '../payment-providers/cobranca-gateway.service';
import { TrocarModalidadeDto } from './dto/trocar-modalidade.dto';

// Mensalidade (parcelas) e diária do PRÓPRIO motorista — self-service, sempre
// resolvido pelo `sub` do JWT dentro do service (nunca por id de motorista
// vindo do cliente). RLS: o contexto da requisição é o tenant do JWT e as
// tabelas de cobrança do motorista têm posse DRIVER.
@ApiTags('Motoristas — Mensalidade e Diária')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me')
export class CobrancasMotoristaController {
  constructor(private readonly svc: CobrancasMotoristaService) {}

  @Get('plano')
  @ApiOperation({ summary: 'MEN-11 — modalidades da franquia, a atual e a assinatura vigente — GET /motoristas/me/plano' })
  async plano(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.meuPlano(user.sub);
    return { success: true, data };
  }

  @Patch('plano')
  @ApiOperation({ summary: 'MEN-11 — trocar a própria modalidade (meio/parcelas validados no plano) — PATCH /motoristas/me/plano' })
  async trocarPlano(@CurrentUser() user: { sub: string }, @Body() dto: TrocarModalidadeDto) {
    const data = await this.svc.trocarModalidade(user.sub, dto.planId, dto.meio, dto.parcelas);
    return { success: true, data };
  }

  @Get('mensalidade/parcelas')
  @ApiOperation({ summary: 'MEN-10 — parcelas da mensalidade com status, vencimento, linha digitável e link — GET /motoristas/me/mensalidade/parcelas' })
  async parcelas(@CurrentUser() user: { sub: string }) {
    const motorista = await this.svc.motoristaDoUsuario(user.sub);
    const data = await this.svc.parcelasDoMotorista(motorista.id, motorista.tenantId);
    return { success: true, data };
  }

  @Post('mensalidade/parcelas/:id/cobranca')
  @ApiOperation({ summary: 'MEN-05 — gera (ou reabre) o boleto/Pix de uma parcela — POST /motoristas/me/mensalidade/parcelas/:id/cobranca' })
  async gerarCobrancaParcela(@CurrentUser() user: { sub: string }, @Param('id', ParseUUIDPipe) id: string) {
    try {
      const data = await this.svc.gerarCobrancaParcelaDoMotorista(user.sub, id);
      return { success: true, data };
    } catch (err) {
      throw erroDeGatewayParaHttp(err);
    }
  }

  @Get('diaria')
  @ApiOperation({ summary: 'DIA-01 — diária de hoje (fuso da franquia): valor, status e Pix vivo — GET /motoristas/me/diaria' })
  async diaria(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.diariaDeHoje(user.sub);
    return { success: true, data };
  }

  @Post('diaria/pix')
  @ApiOperation({ summary: 'DIA-01 — gera (ou devolve o vivo) o Pix da diária de hoje pelo roteador — POST /motoristas/me/diaria/pix' })
  async gerarPixDiaria(@CurrentUser() user: { sub: string }) {
    try {
      const data = await this.svc.gerarPixDiaria(user.sub);
      return { success: true, data };
    } catch (err) {
      throw erroDeGatewayParaHttp(err);
    }
  }
}
