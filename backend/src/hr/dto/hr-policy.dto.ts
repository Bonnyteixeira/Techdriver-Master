import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TEMPO_SESSAO_MAX_MINUTOS, TEMPO_SESSAO_MIN_MINUTOS, TENTATIVAS_LOGIN_MAX, TENTATIVAS_LOGIN_MIN } from '../hr-security-policy.util';

// GATE HR — Configurações real enforcement. Espelha ConfiguracoesRH do
// front (frontend/src/services/recursos-humanos-mock.service.ts) — DTO de
// classe pra fechar mass assignment (nenhum campo administrativo além
// destes 10 é aceito no corpo).
export class UpdateHrPolicyDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() forcarTrocaSenhaPrimeiroAcesso?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autenticacaoDoisFatores?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(TEMPO_SESSAO_MIN_MINUTOS) @Max(TEMPO_SESSAO_MAX_MINUTOS) tempoSessaoMinutos?: number;
  @ApiPropertyOptional({ enum: ['SIMPLES', 'MEDIA', 'FORTE'] }) @IsOptional() @IsIn(['SIMPLES', 'MEDIA', 'FORTE']) politicaSenha?: 'SIMPLES' | 'MEDIA' | 'FORTE';
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirMultiplosLogins?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bloqueioAutomatico?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(TENTATIVAS_LOGIN_MIN) @Max(TENTATIVAS_LOGIN_MAX) tentativasLogin?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enviarCredenciaisPorEmail?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notificarBloqueios?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notificarAlteracoesPermissoes?: boolean;
}
