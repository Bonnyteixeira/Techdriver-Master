import { IsString, IsOptional, IsIn, IsArray, IsInt, IsNumber, Min, Max } from 'class-validator';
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

  // P0-07 / CAP-14 — validade do Pix (minutos) gerado por este gateway. Null/
  // ausente = padrão do servidor (15 min). CHECK 5–1440 também no banco.
  @ApiPropertyOptional({ description: 'Validade do Pix em minutos (5 a 1440). Vazio = 15 min.' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  pixExpiracaoMinutos?: number | null;

  // MEN-08 — tarifa do boleto neste gateway (R$), repassada à parcela da
  // mensalidade quando o plano tem `boletoRepasseCustos`. Ausente = sem custo.
  @ApiPropertyOptional({ description: 'Custo do boleto no gateway (R$, 0 a 100). Vazio = sem custo.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  custoBoleto?: number | null;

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
