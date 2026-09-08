import { PartialType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateTenantPaymentProviderDto } from './create-tenant-payment-provider.dto';

export class UpdateTenantPaymentProviderDto extends PartialType(CreateTenantPaymentProviderDto) {
  @ApiPropertyOptional({ enum: ['ATIVO', 'INATIVO', 'ERRO'] })
  @IsOptional()
  @IsIn(['ATIVO', 'INATIVO', 'ERRO'])
  status?: 'ATIVO' | 'INATIVO' | 'ERRO';
}
