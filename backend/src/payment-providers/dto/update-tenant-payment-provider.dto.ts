import { PartialType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateTenantPaymentProviderDto } from './create-tenant-payment-provider.dto';

export class UpdateTenantPaymentProviderDto extends PartialType(CreateTenantPaymentProviderDto) {
  @ApiPropertyOptional({ enum: ['ATIVO', 'INATIVO', 'ERRO'] })
  @IsOptional()
  @IsIn(['ATIVO', 'INATIVO', 'ERRO'])
  status?: 'ATIVO' | 'INATIVO' | 'ERRO';

  // P7 (hardening): editar um gateway já configurado ("troca de gateway") é
  // operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mfaCode?: string;
}
