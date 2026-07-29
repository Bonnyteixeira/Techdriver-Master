import { IsString, IsOptional, IsIn, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTenantPaymentProviderDto {
  @ApiProperty()
  @IsString()
  nome: string;

  @ApiProperty()
  @IsString()
  fornecedor: string;

  @ApiPropertyOptional({ enum: ['Sandbox', 'Produção'] })
  @IsOptional()
  @IsIn(['Sandbox', 'Produção'])
  ambiente?: 'Sandbox' | 'Produção';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  publicKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secretKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accessToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  webhookSecret?: string;

  @ApiPropertyOptional({ description: 'Certificado mTLS em base64 (.p12/.pem) — só a Efí exige' })
  @IsOptional()
  @IsString()
  certificado?: string;

  @ApiPropertyOptional({ description: 'Chave Pix registrada na conta — só a Efí exige' })
  @IsOptional()
  @IsString()
  chavePix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  urlCallback?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descricao?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  servicos?: string[];
}
